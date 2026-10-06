#!/usr/bin/env bash
set -euo pipefail
: "${RESTORE_ARCHIVE:?Set the encrypted backup archive}"
: "${AGE_IDENTITY:?Set the age private identity file}"
test -f "$RESTORE_ARCHIVE"
test -f "$AGE_IDENTITY"
archive_dir="$(cd "$(dirname "$RESTORE_ARCHIVE")" && pwd)"
archive_name="$(basename "$RESTORE_ARCHIVE")"
(cd "$archive_dir" && sha256sum --check "$archive_name.sha256")
container="build-proof-restore-$(date +%s)-$RANDOM"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$container" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine >/dev/null
ready=false
for attempt in $(seq 1 60); do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
"$ready" || { echo 'Restore database did not become ready' >&2; exit 1; }
age --decrypt --identity "$AGE_IDENTITY" "$archive_dir/$archive_name" |
  docker exec -i "$container" pg_restore -U postgres -d postgres --no-owner --no-acl --exit-on-error
docker exec "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  'SELECT count(*) AS users FROM users; SELECT count(*) AS proofs FROM proofs; SELECT count(*) AS sessions FROM auth_sessions; SELECT count(*) AS completed_migrations FROM _prisma_migrations WHERE finished_at IS NOT NULL;'
printf 'Restore drill completed in disposable container %s\n' "$container"
