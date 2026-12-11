#!/usr/bin/env bash
# Builds and uploads LCX Helm to Vercel without touching the live site.
#   vercel-deploy.sh staging     -> a preview deployment (Vercel "Preview" settings)
#   vercel-deploy.sh production  -> a staged production deployment: built with the
#                                   production settings but NOT on the live domain yet
# Prints the new deployment URL on the last line.
# Needs VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID in the environment.
set -euo pipefail
target="${1:?staging or production}"
: "${VERCEL_TOKEN:?missing VERCEL_TOKEN}" "${VERCEL_ORG_ID:?missing VERCEL_ORG_ID}" "${VERCEL_PROJECT_ID:?missing VERCEL_PROJECT_ID}"
v() { npx --yes vercel@latest "$@" --token="$VERCEL_TOKEN"; }
if [ "$target" = production ]; then
  v pull --yes --environment=production >&2
  v build --prod >&2
  url=$(v deploy --prebuilt --prod --skip-domain)
else
  v pull --yes --environment=preview >&2
  v build >&2
  url=$(v deploy --prebuilt)
fi
echo "$url" | tail -n 1
