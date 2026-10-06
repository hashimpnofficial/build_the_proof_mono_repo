#!/usr/bin/env python3
"""Validate production Compose with synthetic credentials; requires Docker CLI."""
import json
import os
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path

DEPLOYMENT = Path(__file__).resolve().parents[2]


def main():
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        shutil.copyfile(DEPLOYMENT / 'compose.production.yml', root / 'compose.production.yml')
        shutil.copyfile(DEPLOYMENT / 'Caddyfile', root / 'Caddyfile')
        password = 'synthetic$"\\#@:/%'
        (root / 'postgres.env').write_text('POSTGRES_PASSWORD=' + password + '\nPOSTGRES_DB=build_proof\nPOSTGRES_USER=build_proof\n')
        (root / 'backend.env').write_text('NODE_ENV=production\nDATABASE_URL=postgresql://synthetic@postgres/build_proof\n')
        keys = ['BACKEND', 'MIGRATE', 'PUBLIC', 'BUILDER', 'COMPANY', 'POSTGRES', 'CADDY']
        values = {key + '_IMAGE': '123456789012.dkr.ecr.ap-south-1.amazonaws.com/buildtheproof/' + key.lower() + '@sha256:' + 'a' * 64 for key in keys}
        values['AWS_REGION'] = 'ap-south-1'
        (root / 'release.env').write_text(''.join(f'{k}={v}\n' for k, v in values.items()))
        result = subprocess.check_output(['docker', 'compose', '--env-file', str(root / 'release.env'), '-f', str(root / 'compose.production.yml'), 'config', '--format', 'json'], env={k: v for k, v in os.environ.items() if k not in values})
        doc = json.loads(result)
        services = doc['services']
        # Canonical config deliberately escapes dollars for re-interpolation;
        # check the actual container environment separately below.
        assert services['postgres']['environment']['POSTGRES_PASSWORD'] == password.replace('$', '$$'), 'Unexpected canonical secret serialization'
        assert set(services) == {'postgres', 'migrate', 'backend', 'public', 'builder', 'company', 'proxy'}
        assert all('build' not in service for service in services.values())
        assert all('ports' not in service for name, service in services.items() if name != 'proxy')
        assert services['backend']['networks']['web']['ipv4_address'] == '172.30.0.10'
        assert doc['networks']['database']['internal'] is True
        assert len(services['proxy']['ports']) == 3
        (root / 'raw.yml').write_text('services:\n  check:\n    image: postgres:16-alpine\n    env_file:\n      - path: postgres.env\n        format: raw\n')
        command = ['docker', 'compose', '--project-name', 'buildtheproof-validate-' + uuid.uuid4().hex[:8], '-f', str(root / 'raw.yml')]
        try:
            actual = subprocess.check_output([*command, 'run', '--rm', '--no-deps', '--entrypoint', 'printenv', 'check', 'POSTGRES_PASSWORD'])
            assert actual.decode().strip() == password, 'Raw password changed inside the container'
        finally:
            subprocess.run([*command, 'down', '--remove-orphans'], check=True, stdout=subprocess.DEVNULL)
        print('Production Compose validated: raw credentials, seven digest-pinned services, private database and proxy-only ports.')


if __name__ == '__main__':
    main()
