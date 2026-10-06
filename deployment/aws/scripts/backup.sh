#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Run backup as root.' >&2; exit 1; }
if [[ ${BUILD_PROOF_DEPLOY_LOCK_HELD:-0} != 1 ]]; then
  exec 9>/run/buildtheproof-deploy.lock
  flock -w 1800 9
fi
mountpoint -q /srv/buildtheproof
target=$(readlink -f "${1:-/opt/buildtheproof/current}")
[[ $target =~ ^/opt/buildtheproof/releases/[0-9a-f]{40}$ ]] || { echo 'Invalid release directory.' >&2; exit 1; }
host=/etc/buildtheproof/host.json
export AWS_DEFAULT_REGION
AWS_DEFAULT_REGION=$(jq -r .region "$host")
bucket=$(jq -r .operations_bucket "$host")
recipient=$(jq -r .age_recipient "$host")
topic=$(jq -r .alert_topic "$host")
directory=/srv/buildtheproof/backups
mkdir -p "$directory"
archive="$directory/buildtheproof-$(date -u +%Y%m%dT%H%M%S)-$RANDOM.dump.age"
cleanup() {
  status=$?
  rm -f "$archive.partial"
  if (( status != 0 )); then
    aws sns publish --topic-arn "$topic" --subject 'BuildTheProof backup failed' --message 'Encrypted backup did not complete. Inspect the backup systemd unit.' >/dev/null || true
  fi
  exit "$status"
}
trap cleanup EXIT
docker compose --project-name buildtheproof-prod --env-file "$target/release.env" -f "$target/compose.production.yml" exec -T postgres \
  pg_dump -U build_proof -d build_proof --format=custom --no-owner --no-acl |
  age --recipient "$recipient" --output "$archive.partial"
mv "$archive.partial" "$archive"
(cd "$directory" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
aws s3 cp "$archive" "s3://$bucket/backups/$(basename "$archive")" --only-show-errors
aws s3 cp "$archive.sha256" "s3://$bucket/backups/$(basename "$archive").sha256" --only-show-errors
# A marker is updated only after BOTH remote uploads complete.
date -u +%s > /srv/buildtheproof/last-backup-success
# Local copies are staging only; remote object retention is configured in S3.
find "$directory" -maxdepth 1 -type f -name 'buildtheproof-*.dump.age*' -mtime +3 -delete
echo "Encrypted backup uploaded: $(basename "$archive")"
