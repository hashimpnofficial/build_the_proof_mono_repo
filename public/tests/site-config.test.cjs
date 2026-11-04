const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/site-config.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', 'process', code)(mod.exports, mod, {env: {}});
const {configuredSocials, telHref, whatsappHref, CONTACT_PHONE} = mod.exports;

test('nothing is shown when nothing is configured', () => {
  assert.equal(CONTACT_PHONE, '');
  assert.deepEqual(configuredSocials(), []);
});
test('only real https profile addresses become links, in a stable order', () => {
  const out = configuredSocials({
    x: 'https://x.com/buildtheproof',
    linkedin: 'https://www.linkedin.com/company/buildtheproof',
    instagram: 'http://instagram.com/insecure',
    youtube: 'https://youtube.com',
  });
  assert.deepEqual(out.map(o => o.network), ['linkedin', 'x']);
});
test('garbage and blank values are ignored', () => {
  assert.deepEqual(configuredSocials({linkedin: 'not a url', instagram: '   ', youtube: undefined}), []);
});
test('phone links are built from whatever formatting the number was written in', () => {
  assert.equal(telHref('+91 91234 56789'), 'tel:+919123456789');
  assert.equal(telHref('91234-56789 '), 'tel:+9123456789');
  assert.equal(whatsappHref('+91 91234 56789'), 'https://wa.me/919123456789');
});
test('an unusable number yields no link at all', () => {
  assert.equal(telHref(''), null);
  assert.equal(telHref('call us'), null);
  assert.equal(whatsappHref('12'), null);
});
