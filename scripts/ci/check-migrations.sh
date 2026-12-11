#!/usr/bin/env bash
# Database changes must only ever ADD new migration files.
# Editing or deleting one that already ran would make databases drift apart,
# so this fails if an existing file in supabase/migrations was changed.
# Usage: check-migrations.sh <base-commit>
set -euo pipefail
base="${1:-}"
if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  echo "No earlier commit to compare with; skipping the migration check."; exit 0
fi
bad=$(git diff --name-status "$base" HEAD -- supabase/migrations | awk '$1 !~ /^A/ {print}')
if [ -n "$bad" ]; then
  echo "::error::Existing migrations were changed. Add a new file instead (for example supabase/migrations/0002_<what>.sql):"
  echo "$bad"; exit 1
fi
for f in $(git diff --name-only --diff-filter=A "$base" HEAD -- supabase/migrations); do
  if ! [[ "$(basename "$f")" =~ ^[0-9]{4,14}_[a-z0-9_]+\.sql$ ]]; then
    echo "::error file=$f::Name migrations like 0002_add_labels.sql (number, underscore, lowercase words)."; exit 1
  fi
done
echo "Migrations look safe: only new files were added."
