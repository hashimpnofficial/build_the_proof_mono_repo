#!/usr/bin/env bash
# Injected into EC2 user data by generate-template.py. No runtime secrets here.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || exit 1
export DEBIAN_FRONTEND=noninteractive
signal_result() {
  code=$?
  trap - EXIT
  status=FAILURE
  [[ $code -ne 0 ]] || status=SUCCESS
  curl --fail --silent --show-error --retry 5 -X PUT -H 'Content-Type:' \
    --data "{\"Status\":\"$status\",\"Reason\":\"Inspect cloud-init-output.log for bootstrap result\",\"UniqueId\":\"bootstrap\",\"Data\":\"$status\"}" "$WAIT_HANDLE" || true
  exit "$code"
}
trap signal_result EXIT
apt-get update
apt-get install -y ca-certificates curl gnupg unzip jq age python3 nvme-cli iptables util-linux snapd
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
# shellcheck disable=SC1091
codename=$(. /etc/os-release && echo "$VERSION_CODENAME")
architecture=$(dpkg --print-architecture)
cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $codename
Components: stable
Architectures: $architecture
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
temporary=$(mktemp -d)
curl -fsSL https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o "$temporary/aws.zip"
unzip -q "$temporary/aws.zip" -d "$temporary"
"$temporary/aws/install" --update
curl -fsSL "https://amazoncloudwatch-agent.s3.$AWS_REGION.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb" -o "$temporary/cloudwatch.deb"
dpkg -i "$temporary/cloudwatch.deb"
rm -rf "$temporary"
if ! snap list amazon-ssm-agent >/dev/null 2>&1; then snap install amazon-ssm-agent --classic; fi
snap start amazon-ssm-agent
systemctl enable --now docker
install -d -m 0700 /etc/buildtheproof /opt/buildtheproof /opt/buildtheproof/releases
token=$(curl -fsS --retry 5 -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 300' http://169.254.169.254/latest/api/token)
instance=$(curl -fsS -H "X-aws-ec2-metadata-token: $token" http://169.254.169.254/latest/meta-data/instance-id)
jq -n --arg region "$AWS_REGION" --arg instance "$instance" --arg uploads "$UPLOADS_BUCKET" \
  --arg operations "$OPERATIONS_BUCKET" --arg registry "$ECR_REGISTRY" --arg recipient "$AGE_RECIPIENT" \
  --arg topic "$ALERT_TOPIC" --arg volume "$DATA_VOLUME_ID" \
  '{region:$region,instance_id:$instance,uploads_bucket:$uploads,operations_bucket:$operations,registry:$registry,age_recipient:$recipient,alert_topic:$topic,data_volume_id:$volume}' \
  > /etc/buildtheproof/host.json
# Match the EBS serial, never an assumed /dev/nvme device position.
serial=${DATA_VOLUME_ID//-/}
device=''
for _attempt in $(seq 1 180); do
  device=$(lsblk -dn -o PATH,SERIAL | awk -v serial="$serial" '$2 == serial {print $1; exit}')
  [[ -z $device ]] || break
  sleep 5
done
[[ -n $device && -b $device ]] || { echo 'Expected EBS data volume did not attach.' >&2; exit 1; }
filesystem=$(blkid -s TYPE -o value "$device" || true)
if [[ -z $filesystem ]]; then
  # Any partition/signature means this is not a blank new volume.
  [[ $(lsblk -nr "$device" | wc -l) -eq 1 ]] || { echo 'Refusing to format a partitioned volume.' >&2; exit 1; }
  [[ -z $(wipefs --no-act --noheadings "$device") ]] || { echo 'Refusing to format a volume with existing signatures.' >&2; exit 1; }
  mkfs.ext4 -L buildtheproof-data "$device"
elif [[ $filesystem != ext4 ]]; then
  echo 'Expected ext4 on retained data volume; refusing to format.' >&2
  exit 1
fi
uuid=$(blkid -s UUID -o value "$device")
install -d -m 0755 /srv/buildtheproof
if ! grep -q "^UUID=$uuid " /etc/fstab; then
  printf 'UUID=%s /srv/buildtheproof ext4 defaults 0 2\n' "$uuid" >> /etc/fstab
fi
systemctl daemon-reload
mountpoint -q /srv/buildtheproof || mount /srv/buildtheproof
install -d -m 0700 /srv/buildtheproof/postgres /srv/buildtheproof/backups
install -d -m 0755 /srv/buildtheproof/caddy-data /srv/buildtheproof/caddy-config
cat > /etc/docker/daemon.json <<'EOF'
{"log-driver":"local","log-opts":{"max-size":"10m","max-file":"3"},"live-restore":true}
EOF
systemctl restart docker
cat > /opt/buildtheproof/metadata-firewall.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
# Host SSM/AWS CLI remain unaffected. Only the backend's fixed web IP may
# reach IMDS. IPv6 IMDS is disabled in the launch configuration.
iptables -N DOCKER-USER 2>/dev/null || true
iptables -C DOCKER-USER -s 172.30.0.10/32 -d 169.254.169.254/32 -j ACCEPT 2>/dev/null || iptables -I DOCKER-USER 1 -s 172.30.0.10/32 -d 169.254.169.254/32 -j ACCEPT
iptables -C DOCKER-USER -d 169.254.169.254/32 -j REJECT 2>/dev/null || iptables -I DOCKER-USER 2 -d 169.254.169.254/32 -j REJECT
EOF
chmod 700 /opt/buildtheproof/metadata-firewall.sh
install -d -m 0755 /etc/systemd/system/docker.service.d
cat > /etc/systemd/system/docker.service.d/buildtheproof.conf <<'EOF'
[Unit]
RequiresMountsFor=/srv/buildtheproof
[Service]
ExecStartPre=/bin/bash /opt/buildtheproof/metadata-firewall.sh
EOF
cat > /etc/systemd/system/buildtheproof-firewall.service <<'EOF'
[Unit]
Description=Restrict container access to EC2 role credentials
After=docker.service
Requires=docker.service
PartOf=docker.service
Before=buildtheproof.service
[Service]
Type=oneshot
ExecStart=/bin/bash /opt/buildtheproof/metadata-firewall.sh
RemainAfterExit=yes
[Install]
WantedBy=docker.service
EOF
cat > /opt/buildtheproof/start.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
mountpoint -q /srv/buildtheproof
test ! -e /etc/buildtheproof/maintenance
target=$(readlink -f /opt/buildtheproof/current)
[[ $target =~ ^/opt/buildtheproof/releases/[0-9a-f]{40}$ ]]
docker compose --project-name buildtheproof-prod --env-file "$target/release.env" -f "$target/compose.production.yml" up -d --wait --wait-timeout 300 postgres backend public builder company proxy
EOF
cat > /etc/systemd/system/buildtheproof.service <<'EOF'
[Unit]
Description=BuildTheProof production application
Requires=docker.service buildtheproof-firewall.service
After=docker.service buildtheproof-firewall.service
RequiresMountsFor=/srv/buildtheproof
ConditionPathExists=/opt/buildtheproof/current/manifest.json
[Service]
Type=oneshot
ExecStart=/bin/bash /opt/buildtheproof/start.sh
RemainAfterExit=yes
[Install]
WantedBy=multi-user.target
EOF
for task in backup monitor; do
  cat > "/etc/systemd/system/buildtheproof-$task.service" <<EOF
[Unit]
Description=BuildTheProof $task
RequiresMountsFor=/srv/buildtheproof
After=docker.service
ConditionPathExists=/opt/buildtheproof/current/manifest.json
[Service]
Type=oneshot
ExecStart=/bin/bash /opt/buildtheproof/current/scripts/$task.sh
EOF
done
cat > /etc/systemd/system/buildtheproof-backup.timer <<'EOF'
[Unit]
Description=Daily encrypted off-host database backup
[Timer]
OnCalendar=*-*-* 02:00:00 UTC
Persistent=true
RandomizedDelaySec=300
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/buildtheproof-monitor.timer <<'EOF'
[Unit]
Description=Production readiness, backup and outbox metrics
[Timer]
OnBootSec=120
OnUnitActiveSec=60
[Install]
WantedBy=timers.target
EOF
cat > /opt/aws/amazon-cloudwatch-agent/etc/buildtheproof.json <<'EOF'
{"agent":{"metrics_collection_interval":60},"metrics":{"namespace":"BuildTheProof","append_dimensions":{"InstanceId":"${aws:InstanceId}"},"aggregation_dimensions":[["InstanceId"]],"metrics_collected":{"mem":{"measurement":["mem_used_percent"]},"disk":{"measurement":["used_percent"],"resources":["/","/srv/buildtheproof"],"drop_device":true}}}}
EOF
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -c file:/opt/aws/amazon-cloudwatch-agent/etc/buildtheproof.json -s
systemctl daemon-reload
systemctl enable --now buildtheproof-firewall.service
systemctl enable buildtheproof.service
touch /etc/buildtheproof/bootstrap.complete
echo 'Bootstrap complete. Configure SSM production secrets and run the first release.'
