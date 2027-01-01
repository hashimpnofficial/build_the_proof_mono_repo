#!/usr/bin/env bash
# Build and start one commit of Build The Proof on this instance.
#   bash /srv/buildtheproof/deployment/deploy.sh            # latest origin/main
#   bash /srv/buildtheproof/deployment/deploy.sh <sha>      # one exact commit (also how you roll back)
# GitHub Actions calls it through a forced-command SSH key and passes the commit in SSH_ORIGINAL_COMMAND.
# Two merges close together can finish their checks in either order, so a commit from GitHub that is older
# than the live one is skipped. The live commit is recorded in the git ref refs/deployed/live.
#
# Images are built while the old containers keep serving; only `up -d` swaps them.
# Everything is inside main() so bash has parsed the whole script before `git checkout` replaces it.
set -euo pipefail

main() {
  local repo env_file ref
  repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  env_file="${APP_ENV_FILE:-/etc/buildtheproof/app.env}"
  ref="${1:-${SSH_ORIGINAL_COMMAND:-}}"

  if [[ -n "$ref" && ! "$ref" =~ ^[0-9a-f]{7,40}$ ]]; then
    echo "deploy.sh: refusing '$ref' (expected a commit sha)" >&2
    exit 2
  fi

  exec 9>/tmp/buildtheproof-deploy.lock
  if ! flock -n 9; then
    echo "deploy.sh: another deploy is running" >&2
    exit 1
  fi

  if [[ ! -r "$env_file" ]]; then
    echo "deploy.sh: $env_file is missing. See DEPLOY-EC2.md, step 9." >&2
    exit 1
  fi
  export APP_ENV_FILE="$env_file"

  cd "$repo"
  echo "==> Fetching"
  git fetch --prune --quiet origin main
  # Only a commit from GitHub is held back; one given by hand may be a deliberate rollback.
  if [[ -z "${1:-}" && -n "$ref" ]] && is_older_than_live "$ref"; then
    echo "::warning::Skipped ${ref:0:7}: the live site already runs $(git rev-parse --short refs/deployed/live), which is newer and includes it. To roll back, run deploy.sh <sha> on the server."
    return 0
  fi
  git checkout --quiet --detach "${ref:-origin/main}"
  echo "    at $(git log -1 --format='%h %s')"

  local dc=(docker compose --env-file "$env_file" -f deployment/compose.yml)
  "${dc[@]}" config --quiet

  # One image at a time: three parallel Next.js builds can exhaust 8 GiB.
  local service
  for service in migrate backend converter website-proxy website-camera public builder company; do
    echo "==> Building $service"
    "${dc[@]}" build "$service"
  done

  echo "==> Starting (postgres, then migrations, then the API, the apps and Caddy)"
  "${dc[@]}" up -d --remove-orphans

  local api_host public_host
  api_host="$(env_value API_HOST "$env_file")"
  public_host="$(env_value PUBLIC_HOST "$env_file")"
  wait_for "https://${api_host}/health/ready" "$api_host"
  wait_for "https://${public_host}/" "$public_host"
  git update-ref refs/deployed/live HEAD

  docker image prune -f >/dev/null
  # By size, not age: several deploys in one week once left 20 GB of it on this 40 GB disk, next to the database.
  docker builder prune -f --max-used-space 8GB >/dev/null
  echo "==> Deployed $(git rev-parse --short HEAD)"
}

# True when the live commit already contains this one. Before the first recorded deploy, nothing is older.
is_older_than_live() {
  local wanted live
  live="$(git rev-parse --quiet --verify 'refs/deployed/live^{commit}')" || return 1
  wanted="$(git rev-parse --quiet --verify "$1^{commit}")" || return 1
  [[ "$wanted" != "$live" ]] && git merge-base --is-ancestor "$wanted" "$live"
}

# Reads one value without sourcing the file (values such as SMTP_FROM contain spaces and <>).
env_value() {
  grep -E "^$1=" "$2" | tail -n 1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]\$//"
}

# Polls through Caddy on this machine, so it checks TLS and routing without depending on outside DNS.
wait_for() {
  local url="$1" host="$2"
  echo "==> Waiting for $url"
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null --max-time 10 --resolve "${host}:443:127.0.0.1" "$url"; then
      echo "    ok"
      return 0
    fi
    sleep 5
  done
  echo "deploy.sh: $url did not answer within 5 minutes. Try: docker compose --env-file $APP_ENV_FILE -f deployment/compose.yml logs --tail 80 migrate backend proxy" >&2
  exit 1
}

main "$@"
