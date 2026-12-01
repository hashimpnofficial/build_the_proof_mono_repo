const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/navigation.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
// Icons are irrelevant here; any lucide import resolves to a named stub.
const icons = new Proxy({}, {get: (_, name) => ({icon: String(name)})});
new Function('exports', 'module', 'require', code)(mod.exports, mod, id => { if (id === 'lucide-react') return icons; throw new Error('unexpected import ' + id); });
const {portalConfig} = mod.exports;

test('the rail lists the everyday destinations, Home first, Explore after Challenges', () => {
  assert.deepEqual(portalConfig.nav.map(n => n[0]), ['Home', 'My proofs', 'Challenges', 'Explore', 'Opportunities', 'Applications', 'Bookmarks', 'Messages', 'Profile']);
});
test('creating a proof is the Create button, not a nav item', () => {
  assert.equal(portalConfig.nav.some(n => n[1] === 'proofs/new'), false);
  assert.equal(portalConfig.create.path, 'proofs/new');
  assert.equal(portalConfig.create.label, 'Create proof');
});
test('Settings sits at the bottom, and routes are unchanged', () => {
  assert.deepEqual(portalConfig.footerNav.map(n => n[1]), ['settings']);
  assert.equal(portalConfig.nav[0][1], 'dashboard');
  assert.equal(portalConfig.base, '/user');
});
test('active link rules: detail pages light their section; the new-proof page lights Create, not My proofs', () => {
  const {isNavActive} = mod.exports;
  assert.equal(isNavActive('/user/dashboard', 'dashboard'), true);
  assert.equal(isNavActive('/user', 'dashboard'), true);
  assert.equal(isNavActive('/user/proofs/abc', 'proofs'), true);
  assert.equal(isNavActive('/user/proofs/new', 'proofs'), false);
  assert.equal(isNavActive('/user/proofs/new', 'proofs/new'), true);
  assert.equal(isNavActive('/user/challenges/xyz', 'challenges'), true);
  assert.equal(isNavActive('/user/challenges', 'opportunities'), false);
});
test('Explore lights for the feed, a proof in it and other builder profiles; Profile lights for your own', () => {
  const {isNavActive} = mod.exports;
  assert.equal(isNavActive('/user/explore', 'explore'), true);
  assert.equal(isNavActive('/user/explore/some-proof', 'explore'), true);
  assert.equal(isNavActive('/user/builders/aisha', 'explore'), true);
  assert.equal(isNavActive('/user/builders/aisha', 'profile'), false);
  assert.equal(isNavActive('/user/profile', 'profile'), true);
  assert.equal(isNavActive('/user/profile', 'explore'), false);
});
