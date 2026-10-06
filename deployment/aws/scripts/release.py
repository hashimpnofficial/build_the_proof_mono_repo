#!/usr/bin/env python3
"""Build or validate a versioned release manifest without executing its contents."""
import hashlib
import json
import re
import sys
from pathlib import Path

IMAGES = {"backend": "BACKEND_IMAGE", "migrate": "MIGRATE_IMAGE", "public": "PUBLIC_IMAGE", "builder": "BUILDER_IMAGE", "company": "COMPANY_IMAGE", "postgres": "POSTGRES_IMAGE", "caddy": "CADDY_IMAGE"}
FILES = ["compose.production.yml", "Caddyfile", "google-client-id.txt", "scripts/render-config.py", "scripts/release.py", "scripts/deploy.sh", "scripts/backup.sh", "scripts/monitor.sh", "scripts/restore-check.sh"]


def validate(manifest, directory, registry, release):
    if not re.fullmatch(r"[0-9a-f]{40}", release) or manifest.get("release") != release or manifest.get("version") != 1:
        raise ValueError("Invalid release identifier/version")
    if set(manifest.get("images", {})) != set(IMAGES):
        raise ValueError("Missing or unexpected images")
    for key, reference in manifest["images"].items():
        expected = registry + "/buildtheproof/" + key + "@sha256:"
        if not isinstance(reference, str) or not reference.startswith(expected) or not re.fullmatch(r"[0-9a-f]{64}", reference[len(expected):]):
            raise ValueError("Image must belong to the expected ECR repository and use a digest")
    if set(manifest.get("checksums", {})) != set(FILES):
        raise ValueError("Unexpected release files")
    for relative, expected in manifest["checksums"].items():
        if hashlib.sha256((directory / relative).read_bytes()).hexdigest() != expected:
            raise ValueError("Release checksum mismatch: " + relative)
    if not re.fullmatch(r"[0-9a-f]{64}", manifest.get("schema_hash", "")):
        raise ValueError("Invalid migration hash")


def main():
    command, directory, registry, release = sys.argv[1:]
    directory = Path(directory)
    if command == "create":
        images = json.loads((directory / "images.json").read_text())
        schema_hash = (directory / "schema.sha256").read_text().strip()
        manifest = {"version": 1, "release": release, "images": images, "schema_hash": schema_hash,
                    "checksums": {name: hashlib.sha256((directory / name).read_bytes()).hexdigest() for name in FILES}}
        validate(manifest, directory, registry, release)
        (directory / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    elif command == "validate":
        manifest = json.loads((directory / "manifest.json").read_text())
        validate(manifest, directory, registry, release)
        values = {IMAGES[key]: value for key, value in manifest["images"].items()}
        values["AWS_REGION"] = registry.split(".")[3]
        (directory / "release.env").write_text("".join(f"{k}={v}\n" for k, v in values.items()))
    else:
        raise ValueError("Unknown command")


if __name__ == "__main__":
    main()
