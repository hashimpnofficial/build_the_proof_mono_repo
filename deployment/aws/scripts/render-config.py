#!/usr/bin/env python3
"""Render raw Compose env files. Reads decrypted SSM JSON on stdin, never logs it."""
import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import quote

REQUIRED = ("POSTGRES_PASSWORD", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "SMTP_HOST", "SMTP_FROM", "CONTACT_EMAIL")
ALLOWED = set(REQUIRED) | {"SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "LOG_LEVEL", "SENTRY_DSN"}


def render(host, parameters):
    values = json.loads(parameters)
    if not isinstance(values, dict) or set(values) - ALLOWED:
        raise ValueError("Unsupported production configuration keys")
    for key, value in values.items():
        if not isinstance(value, str) or any(c in value for c in "\r\n\x00"):
            raise ValueError(f"Invalid single-line configuration for {key}")
        if "REPLACE_" in value or "your-provider.example" in value:
            raise ValueError(f"Replace the example value for {key}")
    for key in REQUIRED:
        if not values.get(key):
            raise ValueError(f"Missing configuration: {key}")
    if min(len(values[k]) for k in ("JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET")) < 32:
        raise ValueError("JWT secrets must contain at least 32 characters")
    if values["JWT_ACCESS_SECRET"] == values["JWT_REFRESH_SECRET"]:
        raise ValueError("JWT secrets must differ")
    if values.get("SMTP_SECURE", "false") not in ("true", "false"):
        raise ValueError("SMTP_SECURE must be true or false")
    if not re.fullmatch(r"[0-9]{1,5}", values.get("SMTP_PORT", "587")) or not 1 <= int(values.get("SMTP_PORT", "587")) <= 65535:
        raise ValueError("Invalid SMTP_PORT")
    backend = {k: v for k, v in values.items() if k != "POSTGRES_PASSWORD" and v}
    backend.update({
        "DATABASE_URL": f"postgresql://build_proof:{quote(values['POSTGRES_PASSWORD'], safe='')}@postgres:5432/build_proof",
        "NODE_ENV": "production", "PORT": "4000", "TRUST_PROXY": "uniquelocal",
        "COOKIE_DOMAIN": ".buildtheproof.in", "WORKSPACE_ENABLED": "true",
        "CORS_ORIGINS": "https://buildtheproof.in,https://company.buildtheproof.in,https://proof-builder.buildtheproof.in",
        "BUILDER_APP_URL": "https://proof-builder.buildtheproof.in",
        "COMPANY_APP_URL": "https://company.buildtheproof.in",
        "GOOGLE_CALLBACK_URL": "https://api.buildtheproof.in/api/v1/auth/google/callback",
        "STORAGE_DRIVER": "s3", "S3_REGION": host["region"], "S3_BUCKET": host["uploads_bucket"],
        "S3_ENDPOINT": f"https://s3.{host['region']}.amazonaws.com", "S3_FORCE_PATH_STYLE": "false",
        "SMTP_PORT": values.get("SMTP_PORT", "587"), "SMTP_SECURE": values.get("SMTP_SECURE", "false"),
    })
    return backend, {"POSTGRES_DB": "build_proof", "POSTGRES_USER": "build_proof", "POSTGRES_PASSWORD": values["POSTGRES_PASSWORD"]}


def write_env(path, values):
    # env_file.format=raw preserves $, quotes and backslashes literally.
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
        stream.write("".join(f"{key}={value}\n" for key, value in values.items()))


def main():
    host = json.loads(Path("/etc/buildtheproof/host.json").read_text())
    response = json.load(sys.stdin)
    if "Parameter" not in response:
        raise ValueError("SSM production parameter is unavailable")
    backend, postgres = render(host, response["Parameter"]["Value"])
    target = Path(sys.argv[1])
    write_env(target / "backend.env", backend)
    write_env(target / "postgres.env", postgres)


if __name__ == "__main__":
    try:
        main()
    except (KeyError, ValueError, OSError):
        # SDK responses and values may contain secrets: do not echo exceptions.
        print("Production configuration could not be rendered; verify the documented SSM keys and values.", file=sys.stderr)
        sys.exit(1)
