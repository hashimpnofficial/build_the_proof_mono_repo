import importlib.util
import json
import re
import tempfile
import unittest
from pathlib import Path

AWS = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


config = load('render_config', AWS / 'scripts/render-config.py')
release = load('release', AWS / 'scripts/release.py')
template = load('template', AWS / 'generate-template.py')


class ConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.host = {'region': 'ap-south-1', 'uploads_bucket': 'uploads-test'}
        self.values = {'POSTGRES_PASSWORD': 'secret$"\\#@:/%', 'JWT_ACCESS_SECRET': 'a' * 64,
                       'JWT_REFRESH_SECRET': 'b' * 64, 'SMTP_HOST': 'smtp.provider.test',
                       'SMTP_FROM': 'BuildTheProof <no-reply@buildtheproof.in>', 'CONTACT_EMAIL': 'contact@buildtheproof.in',
                       'SMTP_PASSWORD': 'password$"\\#'}

    def test_raw_secret_values_and_database_url_encoding(self):
        backend, postgres = config.render(self.host, json.dumps(self.values))
        self.assertEqual(backend['SMTP_PASSWORD'], self.values['SMTP_PASSWORD'])
        self.assertEqual(postgres['POSTGRES_PASSWORD'], self.values['POSTGRES_PASSWORD'])
        self.assertIn('secret%24%22%5C%23%40%3A%2F%25@postgres', backend['DATABASE_URL'])
        self.assertNotIn('S3_ACCESS_KEY_ID', backend)
        self.assertEqual(backend['COOKIE_DOMAIN'], '.buildtheproof.in')

    def test_multiline_secrets_cannot_inject_environment_variables(self):
        self.values['SMTP_PASSWORD'] = 'secret\nNODE_ENV=development'
        with self.assertRaises(ValueError):
            config.render(self.host, json.dumps(self.values))

    def test_example_values_and_equal_jwt_keys_are_rejected(self):
        self.values['JWT_REFRESH_SECRET'] = self.values['JWT_ACCESS_SECRET']
        with self.assertRaises(ValueError):
            config.render(self.host, json.dumps(self.values))
        self.values['JWT_REFRESH_SECRET'] = 'REPLACE_WITH_A_DIFFERENT_64_HEX_SECRET'
        with self.assertRaises(ValueError):
            config.render(self.host, json.dumps(self.values))

    def test_missing_secrets_unknown_keys_and_invalid_smtp_port(self):
        for replacement in [{'POSTGRES_PASSWORD': ''}, {'UNEXPECTED': 'value'}, {'SMTP_PORT': '70000'}]:
            with self.subTest(replacement=replacement):
                with self.assertRaises(ValueError):
                    config.render(self.host, json.dumps({**self.values, **replacement}))


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.sha = 'a' * 40
        self.registry = '123456789012.dkr.ecr.ap-south-1.amazonaws.com'
        import hashlib
        hashes = {}
        for name in release.FILES:
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('fixture ' + name)
            hashes[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        self.manifest = {'version': 1, 'release': self.sha, 'schema_hash': 'c' * 64, 'checksums': hashes,
                         'images': {key: f'{self.registry}/buildtheproof/{key}@sha256:' + 'b' * 64 for key in release.IMAGES}}

    def test_valid_immutable_release(self):
        release.validate(self.manifest, self.root, self.registry, self.sha)

    def test_untrusted_registry_mutable_tag_and_wrong_service(self):
        for image in ['attacker.invalid/backend@sha256:' + 'b' * 64,
                      self.registry + '/buildtheproof/backend:latest',
                      self.registry + '/buildtheproof/company@sha256:' + 'b' * 64]:
            with self.subTest(image=image):
                self.manifest['images']['backend'] = image
                with self.assertRaises(ValueError):
                    release.validate(self.manifest, self.root, self.registry, self.sha)

    def test_changed_file_wrong_commit_and_unexpected_path(self):
        (self.root / 'Caddyfile').write_text('tampered')
        with self.assertRaises(ValueError):
            release.validate(self.manifest, self.root, self.registry, self.sha)
        with self.assertRaises(ValueError):
            release.validate(self.manifest, self.root, self.registry, 'd' * 40)
        self.manifest['checksums']['../../etc/passwd'] = 'b' * 64
        with self.assertRaises(ValueError):
            release.validate(self.manifest, self.root, self.registry, self.sha)


class InfrastructureTests(unittest.TestCase):
    def test_references_are_known_and_resources_have_no_dependency_cycles(self):
        doc = template.build()
        resources = doc['Resources']
        known = set(resources) | set(doc['Parameters'])
        graph = {}

        def collect(value):
            found = set()
            if isinstance(value, dict):
                for key, child in value.items():
                    if key == 'Ref' and not child.startswith('AWS::'):
                        self.assertIn(child, known)
                        if child in resources:
                            found.add(child)
                    elif key == 'Fn::GetAtt':
                        self.assertIn(child[0], resources)
                        found.add(child[0])
                    elif key == 'Fn::Sub' and isinstance(child, str):
                        import re
                        for name in re.findall(r'\$\{([^!][^}]*)\}', child):
                            root = name.split('.')[0]
                            if not root.startswith('AWS::'):
                                self.assertIn(root, known)
                                if root in resources:
                                    found.add(root)
                    else:
                        found |= collect(child)
            elif isinstance(value, list):
                for child in value:
                    found |= collect(child)
            return found

        for name, value in resources.items():
            edges = collect(value)
            explicit = value.get('DependsOn', [])
            edges.update([explicit] if isinstance(explicit, str) else explicit)
            graph[name] = edges
        visited, active = set(), set()

        def visit(name):
            self.assertNotIn(name, active, 'CloudFormation dependency cycle')
            if name in visited:
                return
            active.add(name)
            for edge in graph[name]:
                visit(edge)
            active.remove(name)
            visited.add(name)

        for name in graph:
            visit(name)

    def test_persistent_storage_and_private_bucket_defaults(self):
        resources = template.build()['Resources']
        self.assertEqual(resources['DataVolume']['DeletionPolicy'], 'Retain')
        self.assertEqual(resources['DataVolume']['Properties']['Size'], 80)
        for name in ['UploadsBucket', 'OperationsBucket']:
            self.assertTrue(all(resources[name]['Properties']['PublicAccessBlockConfiguration'].values()))
            self.assertEqual(resources[name]['DeletionPolicy'], 'Retain')
        self.assertEqual(resources['Instance']['Properties']['MetadataOptions']['HttpTokens'], 'required')


class CaddyHeaderTests(unittest.TestCase):
    """The browser-facing apps must send security headers (BTP-QA-001); the API relies on Helmet."""
    REQUIRED = ['Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy',
                'Permissions-Policy', 'Content-Security-Policy', '-X-Powered-By']

    @staticmethod
    def site_blocks(text):
        return dict(re.findall(r'^\{\$(\w+)\} \{\n(.*?)^\}', text, re.S | re.M))

    def test_frontend_hosts_import_the_security_headers(self):
        for name in ['Caddyfile', 'Caddyfile.vps']:
            text = (AWS.parent / name).read_text(encoding='utf-8')
            snippet = re.search(r'^\(secure_headers\) \{.*?^\}', text, re.S | re.M)
            self.assertIsNotNone(snippet, name)
            for header in self.REQUIRED:
                self.assertIn(header, snippet.group(0), f'{name} is missing {header}')
            blocks = self.site_blocks(text)
            for host in ['PUBLIC_HOST', 'BUILDER_HOST', 'COMPANY_HOST']:
                self.assertIn('import secure_headers', blocks[host], f'{name}:{host}')
            self.assertNotIn('import secure_headers', blocks['API_HOST'], f'{name}: the API sets its own headers')


if __name__ == '__main__':
    unittest.main()
