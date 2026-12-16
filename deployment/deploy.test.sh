#!/usr/bin/env bash
# Checks which commits deploy.sh agrees to put live, using a throwaway repository and stand-ins for
# docker, curl and flock. Nothing real is built or deployed.
#   bash deployment/deploy.test.sh
set -euo pipefail

script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/bin"
cat > "$work/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$DEPLOY_TEST_DIR/docker.log"
[[ "$*" != *" build "* || ! -e "$DEPLOY_TEST_DIR/break-build" ]]
EOF
printf '#!/usr/bin/env bash\nexit 0\n' | tee "$work/bin/curl" > "$work/bin/flock"
chmod +x "$work"/bin/*
export PATH="$work/bin:$PATH" APP_ENV_FILE="$work/app.env" DEPLOY_TEST_DIR="$work"
printf 'API_HOST=api.test\nPUBLIC_HOST=www.test\n' > "$APP_ENV_FILE"

export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.test GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.test
git init -q -b main "$work/origin"
mkdir "$work/origin/deployment"
cp "$script" "$work/origin/deployment/deploy.sh"
commit() { git -C "$work/origin" add -A; git -C "$work/origin" commit -q --allow-empty -m "$1"; git -C "$work/origin" rev-parse HEAD; }
first="$(commit first)"; second="$(commit second)"; third="$(commit third)"
git clone -q "$work/origin" "$work/server"

failures=0
# Runs a deploy the way GitHub does (the commit arrives over SSH) or by hand (an argument).
from_github() { : > "$work/docker.log"; SSH_ORIGINAL_COMMAND="$1" bash "$work/server/deployment/deploy.sh" > "$work/out.log" 2>&1; }
by_hand() { : > "$work/docker.log"; bash "$work/server/deployment/deploy.sh" "$1" > "$work/out.log" 2>&1; }
expect() { # name, "live" or "skipped", commit that should be checked out
  local got=skipped
  grep -q ' up -d' "$work/docker.log" && got=live
  if [[ "$got" == "$2" && "$(git -C "$work/server" rev-parse HEAD)" == "$3" ]]; then
    echo "ok    $1"
  else
    echo "FAIL  $1 (wanted $2, got $got)"; cat "$work/out.log"; failures=$((failures + 1))
  fi
}

from_github "$second"; expect "the first deploy goes live" live "$second"
from_github "$first";  expect "an older commit that finishes late is skipped" skipped "$second"
grep -q '::warning::' "$work/out.log" || { echo "FAIL  the skip is not shown in GitHub"; failures=$((failures + 1)); }
from_github "$second"; expect "re-running the live commit deploys it again" live "$second"

touch "$work/break-build"; from_github "$third" || true; rm "$work/break-build"
from_github "$second"; expect "a newer commit that failed to build does not block the live one" live "$second"
from_github "$third";  expect "a newer commit goes live" live "$third"
by_hand "$first";      expect "rolling back by hand still works" live "$first"
from_github "$second"; expect "deploys move forward again after a rollback" live "$second"

if (( failures )); then echo "$failures failed"; exit 1; fi
echo "all passed"
