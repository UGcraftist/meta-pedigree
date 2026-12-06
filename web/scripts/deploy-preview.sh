#!/usr/bin/env bash
# T-019a: build the dev-backed SPA, prove the artifact and headers are dev-only,
# deploy to the Pages preview branch, and verify the deployed response.
# The production branch is refused here; T-019b owns the one-way prod deploy.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT="${CLOUDFLARE_PAGES_PROJECT:-meta-pedigree}"
PRODUCTION_BRANCH="master"

usage() {
  echo "usage: $0 [--check-branch <branch>] [<preview-branch>]" >&2
  exit 2
}

read_env() {
  local key="$1"
  [ -f "$ROOT/.env" ] || return 0
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$ROOT/.env"
}

assert_preview_branch() {
  local branch="$1"
  if [ -z "$branch" ]; then
    echo "preview branch is empty" >&2
    exit 2
  fi
  if [ "$branch" = "$PRODUCTION_BRANCH" ]; then
    echo "refusing production branch '$PRODUCTION_BRANCH'; T-019b owns the prod deploy" >&2
    exit 2
  fi
}

case "${1:-}" in
  --check-branch)
    [ $# -eq 2 ] || usage
    assert_preview_branch "$2"
    echo "branch guard ok: $2"
    exit 0
    ;;
  -h|--help)
    usage
    ;;
esac

BRANCH="${1:-preview}"
[ $# -le 1 ] || usage
assert_preview_branch "$BRANCH"

CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-$(read_env CLOUDFLARE_API_TOKEN)}"
CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-$(read_env CLOUDFLARE_ACCOUNT_ID)}"

: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is not set in the environment or local .env}"
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID is not set in the environment or local .env}"

[ -f "$ROOT/web/.env.local" ] || {
  echo "web/.env.local is missing (the preview must build against the dev project)" >&2
  exit 2
}
grep -q '^VITE_SUPABASE_URL=https://gwjyptxnlhbzzzqbpwbg.supabase.co$' "$ROOT/web/.env.local" || {
  echo "web/.env.local must point at the dev Supabase project for a preview build" >&2
  exit 2
}

cd "$ROOT"
HEADERS_ENV=dev npm --prefix web run build
make -s headers-dist-check ENV=dev
node web/scripts/check-dist-env.mjs dev

PROD_URL="https://${PROJECT}.pages.dev"
PROD_STATUS_BEFORE="$(curl -sS -o /dev/null -w '%{http_code}' "$PROD_URL")" || {
  echo "could not determine $PROD_URL status; refusing to deploy" >&2
  exit 2
}
case "$PROD_STATUS_BEFORE" in
  [0-9][0-9][0-9]) ;;
  *) echo "unexpected $PROD_URL status: $PROD_STATUS_BEFORE" >&2; exit 2 ;;
esac
if [ "$PROD_STATUS_BEFORE" = "200" ]; then
  echo "$PROD_URL is already serving 200; refuse to touch it from the preview task" >&2
  exit 2
fi

echo "deploying dev-backed preview branch '$BRANCH' to Pages project '$PROJECT'"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
npx --yes wrangler@4.171.0 pages deploy web/dist \
  --project-name "$PROJECT" \
  --branch "$BRANCH" \
  --commit-dirty=true

PROD_STATUS_AFTER="$(curl -sS -o /dev/null -w '%{http_code}' "$PROD_URL")" || {
  echo "could not determine $PROD_URL status after deploy" >&2
  exit 2
}
case "$PROD_STATUS_AFTER" in
  [0-9][0-9][0-9]) ;;
  *) echo "unexpected $PROD_URL status after deploy: $PROD_STATUS_AFTER" >&2; exit 2 ;;
esac
if [ "$PROD_STATUS_AFTER" = "200" ]; then
  echo "$PROD_URL started serving 200 during the preview deploy; T-019b must own production" >&2
  exit 2
fi

PREVIEW_URL="https://${BRANCH}.${PROJECT}.pages.dev"
for _ in $(seq 1 10); do
  if node web/scripts/verify-deployed-headers.mjs "$PREVIEW_URL" dev; then
    echo "preview: $PREVIEW_URL"
    echo "production alias untouched: $PROD_URL (${PROD_STATUS_BEFORE} -> ${PROD_STATUS_AFTER})"
    exit 0
  fi
  sleep 3
done

echo "preview deployed but header verification did not converge: $PREVIEW_URL" >&2
exit 1
