#!/usr/bin/env bash
set -euo pipefail
: "${AGE_RECIPIENT:?Set the age public recipient}"
: "${BACKUP_DIR:?Set a protected backup directory}"
: "${BACKUP_DESTINATION:?Set an off-host SSH destination directory}"
cd "$(dirname "$0")/.."
umask 077
mkdir -p -- "$BACKUP_DIR"
archive="$BACKUP_DIR/build-proof-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
partial="$archive.partial"
trap 'rm -f -- "$partial"' EXIT
docker compose exec -T postgres pg_dump -U build_proof -d build_proof --format=custom --no-owner --no-acl |
  age --recipient "$AGE_RECIPIENT" --output "$partial"
mv -- "$partial" "$archive"
(cd "$BACKUP_DIR" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
scp -- "$archive" "$archive.sha256" "$BACKUP_DESTINATION"
printf 'Backup encrypted and transferred: %s\n' "$(basename "$archive")"
