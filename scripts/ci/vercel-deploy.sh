#!/usr/bin/env bash
# Builds and uploads LCX Helm to Vercel without touching the live site.
#   vercel-deploy.sh staging     -> a preview deployment (Vercel "Preview" settings)
#   vercel-deploy.sh production  -> a staged production deployment: built with the
#                                   production settings but NOT on the live domain yet
# Prints the new deployment URL on the last line.
# Needs VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID in the environment.
#
# Optional: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Vercel doesn't give values marked
# "Sensitive" to builds made with its command-line tool, so the build would get no Supabase
# address. These two are public (every visitor's browser has them), so when they're set
# here they're used for the build instead.
set -euo pipefail
target="${1:?staging or production}"
: "${VERCEL_TOKEN:?missing VERCEL_TOKEN}" "${VERCEL_ORG_ID:?missing VERCEL_ORG_ID}" "${VERCEL_PROJECT_ID:?missing VERCEL_PROJECT_ID}"
v() { npx --yes vercel@latest "$@" --token="$VERCEL_TOKEN"; }

# put KEY=VALUE into the settings file Vercel pulled, replacing what was there
set_build_value() {
  local file="$1" key="$2" value="$3"
  [ -n "$value" ] || return 0
  touch "$file"
  grep -v "^${key}=" "$file" > "$file.tmp" || true
  printf '%s="%s"\n' "$key" "$value" >> "$file.tmp"
  mv "$file.tmp" "$file"
  export "$key=$value"
  echo "Using $key from the pipeline settings" >&2
}
use_public_supabase_settings() {
  local file=".vercel/.env.$1.local"
  set_build_value "$file" VITE_SUPABASE_URL "${SUPABASE_URL:-}"
  set_build_value "$file" VITE_SUPABASE_ANON_KEY "${SUPABASE_PUBLISHABLE_KEY:-}"
  if ! grep -Eq '^VITE_SUPABASE_URL="?https?://' "$file"; then
    echo "::error::The build has no Supabase address (VITE_SUPABASE_URL). Set the SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY repository variables (see DEPLOYMENT.md)." >&2
    exit 1
  fi
}

if [ "$target" = production ]; then
  v pull --yes --environment=production >&2
  use_public_supabase_settings production
  v build --prod >&2
  url=$(v deploy --prebuilt --prod --skip-domain)
else
  v pull --yes --environment=preview >&2
  use_public_supabase_settings preview
  v build >&2
  url=$(v deploy --prebuilt)
fi
echo "$url" | tail -n 1
