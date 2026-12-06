#!/usr/bin/env bash
# T-019b / CR-023: manual logical backup for the Free-plan prod project.
# Free has no automatic daily backups; this script is the operator-run backup
# and the runbook in README.md owns the schedule and restore procedure.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
OUT_DIR="${BACKUP_DIR:-$ROOT/backups}"
PROD_REF="uuujfqygazlmtmiyxnkc"
IMAGE="${PG_DUMP_IMAGE:-postgres:17}"

read_env() {
  local key="$1"
  [ -f "$ENV_FILE" ] || return 0
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$ENV_FILE"
}

URL="${SUPABASE_PROD_DB_URL:-$(read_env SUPABASE_PROD_DB_URL)}"
[ -n "$URL" ] || {
  echo "SUPABASE_PROD_DB_URL is not set (local .env only)" >&2
  exit 2
}
printf '%s' "$URL" | grep -q "postgres\.${PROD_REF}" || {
  echo "SUPABASE_PROD_DB_URL does not name the prod project (${PROD_REF})" >&2
  exit 2
}
command -v docker >/dev/null || {
  echo "docker is required for the manual pg_dump route" >&2
  exit 2
}

if [ "${1:-}" = "--check-config" ]; then
  echo "prod backup config ok: ref=${PROD_REF}, image=${IMAGE}, output=${OUT_DIR}"
  exit 0
fi
[ $# -eq 0 ] || {
  echo "usage: $0 [--check-config]" >&2
  exit 2
}

umask 077
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP="$OUT_DIR/.prod-${STAMP}.dump.tmp"
OUT="$OUT_DIR/meta-pedigree-prod-${STAMP}.dump"

cleanup() {
  rm -f "$TMP"
}
trap cleanup EXIT

# Keep the credential out of argv. Docker receives the env var by name; the
# dump is written to a local, git-ignored directory.
export PGURL="$URL"
export PGSSLMODE="${PGSSLMODE:-require}"
docker run --rm \
  -e PGURL -e PGSSLMODE \
  "$IMAGE" \
  sh -c 'pg_dump --format=custom --no-password "$PGURL"' >"$TMP"

[ -s "$TMP" ] || {
  echo "pg_dump produced an empty backup" >&2
  exit 1
}
docker run --rm -i "$IMAGE" pg_restore --list <"$TMP" >/dev/null
mv "$TMP" "$OUT"
chmod 600 "$OUT"
echo "backup: ${OUT} ($(wc -c <"$OUT") bytes, ref=${PROD_REF})"
echo "restore: docker run --rm -i ${IMAGE} pg_restore --dbname <target> --no-owner --no-privileges <${OUT}"
