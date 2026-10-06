#!/usr/bin/env bash
set -Eeuo pipefail
[[ $# -eq 2 || $# -eq 3 ]] || { echo 'Usage: restore-check.sh <archive.dump.age> <age-identity> [postgres-image-digest]' >&2; exit 1; }
archive=$(realpath "$1")
identity=$(realpath "$2")
[[ -f $archive && -f $identity ]] || exit 1
directory=$(dirname "$archive")
name=$(basename "$archive")
(cd "$directory" && sha256sum --check "$name.sha256")
if [[ $# -eq 3 ]]; then
  image=$3
else
  target=$(readlink -f /opt/buildtheproof/current)
  image=$(jq -r .images.postgres "$target/manifest.json")
fi
[[ $image =~ ^[0-9]{12}\.dkr\.ecr\.ap-south-1\.amazonaws\.com/buildtheproof/postgres@sha256:[0-9a-f]{64}$ ]] || { echo 'Expected the digest-pinned PostgreSQL ECR image from the release manifest.' >&2; exit 1; }
container="buildtheproof-restore-$(date +%s)-$RANDOM"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$container" --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$image" >/dev/null
ready=false
for _attempt in $(seq 1 60); do
  if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
"$ready" || { echo 'Disposable restore database did not become ready.' >&2; exit 1; }
age --decrypt --identity "$identity" "$archive" |
  docker exec -i "$container" pg_restore -U postgres -d postgres --no-owner --no-acl --exit-on-error
docker exec "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  'SELECT count(*) AS users FROM users; SELECT count(*) AS proofs FROM proofs; SELECT count(*) AS sessions FROM auth_sessions; SELECT count(*) AS completed_migrations FROM _prisma_migrations WHERE finished_at IS NOT NULL;'
echo 'Backup restored successfully into a disposable container; production was untouched.'
