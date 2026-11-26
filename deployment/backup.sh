#!/usr/bin/env bash
# Nightly database backup: pg_dump (custom format) streamed straight to the private backups bucket.
# Uses the EC2 instance role (no keys). The bucket's lifecycle rule expires old dumps.
#   bash /srv/buildtheproof/deployment/backup.sh
# Cron (crontab -e as ubuntu):
#   15 2 * * * bash /srv/buildtheproof/deployment/backup.sh >> /var/log/buildtheproof-backup.log 2>&1
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="${APP_ENV_FILE:-/etc/buildtheproof/app.env}"
export APP_ENV_FILE="$env_file"

value() { grep -E "^$1=" "$env_file" | tail -n 1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]\$//"; }
bucket="$(value BACKUP_BUCKET)"
region="$(value S3_REGION)"
if [[ -z "$bucket" ]]; then
  echo "backup.sh: set BACKUP_BUCKET in $env_file" >&2
  exit 1
fi

key="db/build-proof-$(date -u +%Y-%m-%dT%H%M%SZ).dump"
echo "$(date -u +%FT%TZ) backing up to s3://${bucket}/${key}"

docker compose --env-file "$env_file" -f "$repo/deployment/compose.yml" exec -T postgres \
    pg_dump -U build_proof -d build_proof --format=custom --no-owner --no-acl \
  | docker run --rm -i amazon/aws-cli s3 cp - "s3://${bucket}/${key}" --region "$region" --only-show-errors

echo "$(date -u +%FT%TZ) done"
