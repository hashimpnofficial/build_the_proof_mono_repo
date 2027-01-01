#!/usr/bin/env bash
# Builds the website camera and its proxy, starts them with the limits they have in production and checks both.
#   bash website-camera/test.sh
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows would rewrite the paths inside the container.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && { pwd -W 2>/dev/null || pwd; })"
name="camera-test-$$"
cleanup() { docker rm -f "$name" "$name-live" "$name-pages" "$name-proxy" >/dev/null 2>&1 || true; docker network rm "$name" "$name-out" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker build -q -t build-proof/website-camera "$here" >/dev/null
docker build -q -t build-proof/website-proxy "$here/../website-proxy" >/dev/null
docker network create --internal "$name" >/dev/null
docker network create "$name-out" >/dev/null
safe=(--read-only --cap-drop ALL --security-opt no-new-privileges)
docker run -d --name "$name-proxy" --network "$name-out" "${safe[@]}" --init --memory 128m --pids-limit 64 build-proof/website-proxy >/dev/null
docker network connect "$name" "$name-proxy"
docker run -d --name "$name-pages" --network "$name" -v "$here:/camera:ro" build-proof/website-camera node /camera/fixtures.mjs >/dev/null
camera() {
  docker run -d --name "$1" --network "$name" "${safe[@]}" --init --tmpfs /tmp:size=256m,mode=1777 --memory 1200m --memory-swap 1200m --cpus 1 --pids-limit 256 \
    -e HOME=/tmp -e "PROXY_URL=http://$2:3128" build-proof/website-camera >/dev/null
}
camera "$name" "$name-pages"
camera "$name-live" "$name-proxy"
docker run --rm --network "$name" -v "$here:/camera:ro" build-proof/website-camera node /camera/test.mjs "http://$name:8080" "http://$name-live:8080" "http://$name-proxy:3128" \
  || { for one in "$name" "$name-live" "$name-proxy"; do echo "--- $one"; docker logs "$one" 2>&1 | tail -15; done; exit 1; }
if docker exec "$name-live" node -e "fetch('https://example.com',{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(0),()=>process.exit(1))"; then
  echo "FAIL  the camera can reach the internet without the proxy"; exit 1
fi
echo "ok    the camera cannot reach the internet without the proxy"
