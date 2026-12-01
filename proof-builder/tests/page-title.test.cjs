const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/page-title.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {portalTitle} = mod.exports;

test('every top-level section has its own title and no two share one', () => {
  const sections = require('node:fs').readFileSync(path.join(__dirname, '../lib/page-title.ts'), 'utf8').match(/^  "?([a-z-]+)"?: "/gm).map(l => l.trim().replace(/^"?([a-z-]+)"?: ".*/, '$1'));
  const titles = sections.map(s => portalTitle([s]));
  assert.equal(new Set(titles).size, titles.length, titles.join(', '));
  assert.ok(titles.every(t => t !== 'Workspace'));
});
test('no segments means the dashboard, and an unknown section still gets a sensible title', () => {
  assert.equal(portalTitle([]), 'Dashboard');
  assert.equal(portalTitle(['something-new']), 'Workspace');
});
test('detail and create pages are distinguished from their list', () => {
  assert.notEqual(portalTitle(['opportunities']), portalTitle(['opportunities', 'new']));
  assert.notEqual(portalTitle(['opportunities']), portalTitle(['opportunities', 'abc']));
});
test('explore, profile and builder pages have their own titles', () => {
  assert.equal(portalTitle(['explore']), 'Explore proofs');
  assert.equal(portalTitle(['explore', 'slug']), 'Proof');
  assert.equal(portalTitle(['profile']), 'My profile');
  assert.equal(portalTitle(['builders', 'aisha']), 'Builder profile');
});
