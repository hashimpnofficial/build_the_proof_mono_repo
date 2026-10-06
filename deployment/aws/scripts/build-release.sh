#!/usr/bin/env bash
set -Eeuo pipefail
[[ ${RELEASE_SHA:-} =~ ^[0-9a-f]{40}$ ]] || { echo 'RELEASE_SHA must be a commit SHA.' >&2; exit 1; }
publish=${PUBLISH:-false}
registry=${ECR_REGISTRY:-local.invalid}
export AWS_DEFAULT_REGION=ap-south-1
bundle=$(mktemp -d)
trap 'rm -rf "$bundle"' EXIT
mkdir -p "$bundle/scripts"
cp deployment/compose.production.yml "$bundle/"
cp deployment/Caddyfile "$bundle/"
for file in release.py render-config.py deploy.sh backup.sh monitor.sh restore-check.sh; do cp "deployment/aws/scripts/$file" "$bundle/scripts/$file"; done
printf '%s\n' "${GOOGLE_CLIENT_ID:-}" > "$bundle/google-client-id.txt"
python3 - "$bundle" <<'PY'
import hashlib, sys
from pathlib import Path
paths = [Path('backend/prisma/schema.prisma'), *sorted(Path('backend/prisma/migrations').rglob('*'))]
h = hashlib.sha256()
for path in paths:
    if path.is_file():
        h.update(path.as_posix().encode() + b'\0' + path.read_bytes() + b'\0')
(Path(sys.argv[1]) / 'schema.sha256').write_text(h.hexdigest())
PY
if [[ $publish == true ]]; then
  [[ $registry =~ ^[0-9]{12}\.dkr\.ecr\.ap-south-1\.amazonaws\.com$ ]] || { echo 'Invalid ECR_REGISTRY.' >&2; exit 1; }
  [[ ${OPERATIONS_BUCKET:-} =~ ^buildtheproof-operations-[0-9]{12}-ap-south-1$ ]] || { echo 'Invalid operations bucket.' >&2; exit 1; }
  aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
fi
echo '{}' > "$bundle/images.json"
for service in backend migrate public builder company postgres caddy; do
  repository="buildtheproof/$service"
  tag="$registry/$repository:$RELEASE_SHA"
  existing=''
  if [[ $publish == true ]]; then
    existing=$(aws ecr describe-images --repository-name "$repository" --image-ids "imageTag=$RELEASE_SHA" --query 'imageDetails[0].imageDigest' --output text 2>/dev/null || true)
  fi
  if [[ ! $existing =~ ^sha256:[0-9a-f]{64}$ ]]; then
    if [[ $service == postgres || $service == caddy ]]; then
      source_image=postgres:16-alpine
      [[ $service != caddy ]] || source_image=caddy:2-alpine
      docker pull --platform linux/amd64 "$source_image"
      docker tag "$source_image" "$tag"
      if [[ $publish == true ]]; then docker push "$tag"; fi
    else
      context=$service
      target=runtime
      [[ $service != migrate ]] || { context=backend; target=migrate; }
      [[ $service != builder ]] || context=proof-builder
      docker buildx build --platform linux/amd64 --target "$target" --load -t "$tag" \
        --build-arg NEXT_PUBLIC_API_URL=https://api.buildtheproof.in/api/v1 \
        --build-arg NEXT_PUBLIC_PUBLIC_APP_URL=https://buildtheproof.in \
        --build-arg NEXT_PUBLIC_PROOF_BUILDER_APP_URL=https://proof-builder.buildtheproof.in \
        --build-arg NEXT_PUBLIC_COMPANY_APP_URL=https://company.buildtheproof.in \
        --build-arg "NEXT_PUBLIC_GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID:-}" "$context"
      if [[ $publish == true ]]; then docker push "$tag"; fi
    fi
  fi
  if [[ $publish == true ]]; then
    digest=$(aws ecr describe-images --repository-name "$repository" --image-ids "imageTag=$RELEASE_SHA" --query 'imageDetails[0].imageDigest' --output text)
    python3 - "$bundle/images.json" "$service" "$registry/$repository@$digest" <<'PY'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
values = json.loads(path.read_text())
values[sys.argv[2]] = sys.argv[3]
path.write_text(json.dumps(values))
PY
  fi
done
if [[ $publish == true ]]; then
  python3 deployment/aws/scripts/release.py create "$bundle" "$registry" "$RELEASE_SHA"
  # Publish the manifest last: its presence means all referenced artifacts were
  # uploaded. Do not overwrite a successful release with different build inputs.
  if aws s3 cp "s3://$OPERATIONS_BUCKET/releases/$RELEASE_SHA/manifest.json" "$bundle/existing-manifest.json" --only-show-errors 2>/dev/null; then
    cmp -s "$bundle/manifest.json" "$bundle/existing-manifest.json" || { echo 'Immutable release already exists with different inputs. Create a new commit.' >&2; exit 1; }
  else
    aws s3 cp "$bundle/" "s3://$OPERATIONS_BUCKET/releases/$RELEASE_SHA/" --recursive --exclude manifest.json --exclude existing-manifest.json --only-show-errors
    aws s3 cp "$bundle/manifest.json" "s3://$OPERATIONS_BUCKET/releases/$RELEASE_SHA/manifest.json" --only-show-errors
  fi
fi
