#!/usr/bin/env bash
set -Eeuo pipefail
target=$(readlink -f /opt/buildtheproof/current)
[[ $target =~ ^/opt/buildtheproof/releases/[0-9a-f]{40}$ ]] || exit 1
host=/etc/buildtheproof/host.json
export AWS_DEFAULT_REGION
AWS_DEFAULT_REGION=$(jq -r .region "$host")
instance=$(jq -r .instance_id "$host")
compose() { docker compose --project-name buildtheproof-prod --env-file "$target/release.env" -f "$target/compose.production.yml" "$@"; }
ready=0
if ! curl --fail --silent --connect-timeout 5 --max-time 10 https://api.buildtheproof.in/health/ready >/dev/null; then ready=1; fi
age=999999
if [[ -f /srv/buildtheproof/last-backup-success ]]; then age=$(( $(date +%s) - $(cat /srv/buildtheproof/last-backup-success) )); fi
exhausted=0
pending=0
# Only aggregate counts/ages leave the database, never email bodies or tokens.
if result=$(compose exec -T postgres psql -U build_proof -d build_proof -At -F ',' -c 'SELECT count(*) FILTER (WHERE attempts >= 10), coalesce(extract(epoch FROM (now() - min("createdAt") FILTER (WHERE attempts < 10))),0)::bigint FROM email_outbox WHERE "sentAt" IS NULL;' 2>/dev/null); then
  IFS=, read -r exhausted pending <<< "$result"
else
  ready=1
fi
restarts=0
while read -r id; do
  [[ -n $id ]] || continue
  count=$(docker inspect --format '{{.RestartCount}}' "$id")
  restarts=$((restarts + count))
done < <(compose ps -q)
aws cloudwatch put-metric-data --namespace BuildTheProof --metric-data \
  "MetricName=ReadinessFailure,Dimensions=[{Name=InstanceId,Value=$instance}],Value=$ready,Unit=Count" \
  "MetricName=BackupAgeSeconds,Dimensions=[{Name=InstanceId,Value=$instance}],Value=$age,Unit=Seconds" \
  "MetricName=ExhaustedEmail,Dimensions=[{Name=InstanceId,Value=$instance}],Value=$exhausted,Unit=Count" \
  "MetricName=PendingEmailAgeSeconds,Dimensions=[{Name=InstanceId,Value=$instance}],Value=$pending,Unit=Seconds" \
  "MetricName=ContainerRestartCount,Dimensions=[{Name=InstanceId,Value=$instance}],Value=$restarts,Unit=Count"
