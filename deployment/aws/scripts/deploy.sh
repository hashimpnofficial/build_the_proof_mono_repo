#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Run deployment as root.' >&2; exit 1; }
[[ $# -eq 1 && $1 =~ ^[0-9a-f]{40}$ ]] || { echo 'Usage: deploy.sh <40-character commit SHA>' >&2; exit 1; }
exec 9>/run/buildtheproof-deploy.lock
flock -w 1800 9
export BUILD_PROOF_DEPLOY_LOCK_HELD=1
release=$1
root=/opt/buildtheproof
target="$root/releases/$release"
if [[ -L "$root/current" && $(readlink -f "$root/current") == "$target" ]]; then
  echo 'This release is already active; use a new commit for configuration changes.'
  exit 0
fi
host=/etc/buildtheproof/host.json
region=$(jq -r .region "$host")
bucket=$(jq -r .operations_bucket "$host")
registry=$(jq -r .registry "$host")
topic=$(jq -r .alert_topic "$host")
export AWS_DEFAULT_REGION="$region"
mountpoint -q /srv/buildtheproof || { echo 'Persistent data disk is not mounted.' >&2; exit 1; }
[[ ! -e /etc/buildtheproof/maintenance ]] || { echo 'A previous release needs recovery; inspect maintenance state before deploying.' >&2; exit 1; }
mkdir -p "$target"
aws s3 sync "s3://$bucket/releases/$release/" "$target/" --only-show-errors
python3 "$target/scripts/release.py" validate "$target" "$registry" "$release"
aws ssm get-parameter --name /buildtheproof/prod/config --with-decryption --output json |
  python3 "$target/scripts/render-config.py" "$target"
chmod 600 "$target"/*.env
previous=''
if [[ -L "$root/current" ]]; then
  previous=$(readlink -f "$root/current")
  [[ $previous != "$target" ]] || { echo 'This release is already active; use a new commit for configuration changes.' >&2; exit 1; }
  # POSTGRES_PASSWORD only initializes a fresh database; changing its env does
  # not rotate an existing role password. Refuse inconsistent credentials.
  cmp -s "$previous/postgres.env" "$target/postgres.env" || { echo 'Database password changed; rotate PostgreSQL separately before deployment.' >&2; exit 1; }
fi
python3 - "$target" <<'PY'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
manifest = json.loads((path / 'manifest.json').read_text())
values = dict(line.split('=', 1) for line in (path / 'backend.env').read_text().splitlines())
expected = (path / 'google-client-id.txt').read_text().strip()
if values.get('GOOGLE_CLIENT_ID', '') != expected:
    raise SystemExit('Google client ID differs between frontend build and backend configuration.')
PY
compose() { docker compose --project-name buildtheproof-prod --env-file "$target/release.env" -f "$target/compose.production.yml" "$@"; }
compose config --quiet
aws ecr get-login-password --region "$region" | docker login --username AWS --password-stdin "$registry"
compose pull
compose up -d --wait --wait-timeout 180 postgres
if [[ -z $previous ]]; then
  exists=$(compose exec -T postgres psql -U build_proof -d build_proof -Atc "SELECT to_regclass('public._prisma_migrations') IS NOT NULL;")
  [[ $exists == f ]] || { echo 'Existing database without a release manifest; follow the recovery guide.' >&2; exit 1; }
fi
schema=$(jq -r .schema_hash "$target/manifest.json")
compatible=false
if [[ -n $previous && $(jq -r .schema_hash "$previous/manifest.json") == "$schema" ]]; then compatible=true; fi
in_maintenance=false
completed=false
recover() {
  status=$?
  trap - EXIT
  if [[ $completed == false && $in_maintenance == true ]]; then
    compose stop proxy backend public builder company >/dev/null 2>&1 || true
    if [[ -n $previous && $compatible == true ]]; then
      if docker compose --project-name buildtheproof-prod --env-file "$previous/release.env" -f "$previous/compose.production.yml" up -d --wait --wait-timeout 180 postgres backend public builder company proxy; then
        rm -f /etc/buildtheproof/maintenance
        echo 'Previous schema-compatible release restored.' >&2
      fi
    fi
    aws sns publish --topic-arn "$topic" --subject 'BuildTheProof deployment failed' \
      --message "Release $release failed. Inspect SSM command output and maintenance state; no automatic schema rollback was attempted." >/dev/null || true
  fi
  exit "$status"
}
trap recover EXIT
touch /etc/buildtheproof/maintenance
in_maintenance=true
if [[ -n $previous ]]; then
  docker compose --project-name buildtheproof-prod --env-file "$previous/release.env" -f "$previous/compose.production.yml" stop proxy backend public builder company
  bash "$target/scripts/backup.sh" "$target"
fi
# A one-off container guarantees migrate deploy runs on every release, including
# retries. --no-deps avoids accidentally starting applications before migration.
compose run --rm --no-deps migrate
compose up -d --wait --wait-timeout 300 postgres backend public builder company proxy
for host_name in api.buildtheproof.in buildtheproof.in company.buildtheproof.in proof-builder.buildtheproof.in; do
  path=/
  [[ $host_name != api.buildtheproof.in ]] || path=/health/ready
  curl --fail --silent --show-error --retry 12 --retry-delay 5 --retry-all-errors --connect-timeout 5 --max-time 15 "https://$host_name$path" >/dev/null
done
bash "$target/scripts/backup.sh" "$target"
if [[ -n $previous ]]; then ln -sfn "$previous" "$root/previous"; fi
ln -sfn "$target" "$root/current"
rm -f /etc/buildtheproof/maintenance
completed=true
systemctl start buildtheproof.service
systemctl enable --now buildtheproof-backup.timer buildtheproof-monitor.timer
aws sns publish --topic-arn "$topic" --subject 'BuildTheProof deployment succeeded' --message "Release $release is healthy on all four HTTPS hosts." >/dev/null || true
echo "Release $release is live."
