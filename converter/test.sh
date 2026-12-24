#!/usr/bin/env bash
# Builds the converter, starts it with the limits it has in production and sends it real files.
#   bash converter/test.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows would rewrite the paths inside the container.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && { pwd -W 2>/dev/null || pwd; })"
name="converter-test-$$"
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; docker network rm "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker build -q -t build-proof/converter "$here" >/dev/null
docker network create --internal "$name" >/dev/null
docker run -d --name "$name" --network "$name" --init --read-only --tmpfs /tmp:size=512m,mode=1777 \
  --memory 1200m --memory-swap 1200m --cpus 1 --pids-limit 256 --cap-drop ALL --security-opt no-new-privileges \
  build-proof/converter >/dev/null
docker run --rm --network "$name" -v "$here:/converter:ro" build-proof/converter node /converter/test.mjs "http://$name:8080" \
  || { docker logs "$name" 2>&1 | tail -20; exit 1; }
if docker exec "$name" node -e "fetch('https://example.com',{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(0),()=>process.exit(1))"; then
  echo "FAIL  the converter can reach the internet"; exit 1
fi
echo "ok    the converter cannot reach the internet"
[[ -z "$(docker exec "$name" ls /tmp)" ]] || { echo "FAIL  files are left behind"; exit 1; }
echo "ok    no document is left behind"
