#!/usr/bin/env bash
# T-019b: build the prod-backed SPA, prove the artifact is prod-only, deploy the
# production branch, and verify the deployed headers. This is the one-way door:
# the owner approves it in the task/PR before this script runs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT="${CLOUDFLARE_PAGES_PROJECT:-meta-pedigree}"
PRODUCTION_BRANCH="master"
PROD_REF="uuujfqygazlmtmiyxnkc"
PROD_URL="https://${PROJECT}.pages.dev"

usage() {
  echo "usage: $0 [--check-config]" >&2
  exit 2
}

read_env() {
  local key="$1" file="${2:-$ROOT/.env}"
  [ -f "$file" ] || return 0
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$file"
}

CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-$(read_env CLOUDFLARE_API_TOKEN)}"
CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-$(read_env CLOUDFLARE_ACCOUNT_ID)}"

: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is not set in the environment or local .env}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID is not set in the environment or local .env}"

ENV_FILE="${PROD_ENV_FILE:-$ROOT/web/.env.prod.local}"
[ -f "$ENV_FILE" ] || {
  echo "web/.env.prod.local is missing (the production build must use the prod project)" >&2
  exit 2
}
grep -q "^VITE_SUPABASE_URL=https://${PROD_REF}\.supabase\.co$" "$ENV_FILE" || {
  echo "web/.env.prod.local must point at the prod Supabase project (${PROD_REF})" >&2
  exit 2
}
grep -q '^VITE_SUPABASE_ANON_KEY=..*$' "$ENV_FILE" || {
  echo "web/.env.prod.local must contain VITE_SUPABASE_ANON_KEY" >&2
  exit 2
}

if [ "${1:-}" = "--check-config" ]; then
  echo "prod deploy config ok: project=${PROJECT}, branch=${PRODUCTION_BRANCH}, supabase=${PROD_REF}"
  exit 0
fi
[ $# -eq 0 ] || usage

cd "$ROOT"
HEADERS_ENV=prod npm --prefix web run build:prod
make -s headers-dist-check ENV=prod
node web/scripts/check-dist-env.mjs prod

PROD_STATUS_BEFORE="$(curl -sS -o /dev/null -w '%{http_code}' "$PROD_URL")" || {
  echo "could not determine $PROD_URL status; refusing to deploy" >&2
  exit 2
}
case "$PROD_STATUS_BEFORE" in
  [0-9][0-9][0-9]) ;;
  *) echo "unexpected $PROD_URL status: $PROD_STATUS_BEFORE" >&2; exit 2 ;;
esac

echo "deploying prod-backed build to Pages project '$PROJECT' branch '$PRODUCTION_BRANCH'"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
npx --yes wrangler@4.171.0 pages deploy web/dist \
  --project-name "$PROJECT" \
  --branch "$PRODUCTION_BRANCH" \
  --commit-dirty=true

PROD_STATUS_AFTER="$(curl -sS -o /dev/null -w '%{http_code}' "$PROD_URL")" || {
  echo "could not determine $PROD_URL status after deploy" >&2
  exit 2
}
case "$PROD_STATUS_AFTER" in
  [0-9][0-9][0-9]) ;;
  *) echo "unexpected $PROD_URL status after deploy: $PROD_STATUS_AFTER" >&2; exit 2 ;;
esac
if [ "$PROD_STATUS_AFTER" != "200" ]; then
  echo "$PROD_URL did not become 200 after the production deploy (status $PROD_STATUS_AFTER)" >&2
  exit 2
fi

for _ in $(seq 1 10); do
  if node web/scripts/verify-deployed-headers.mjs "$PROD_URL" prod; then
    echo "production: $PROD_URL"
    echo "production alias status: ${PROD_STATUS_BEFORE} -> ${PROD_STATUS_AFTER}"
    exit 0
  fi
  sleep 3
done

echo "production deployed but header verification did not converge: $PROD_URL" >&2
exit 1
