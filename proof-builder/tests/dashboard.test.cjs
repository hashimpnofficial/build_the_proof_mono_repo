const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/dashboard.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {showNumbers, numbers, profileNudge, builderShortcuts} = mod.exports;
const keys = list => list.map(s => s.key);

test('no numbers strip when the stats failed to load or are all zero', () => {
  assert.equal(showNumbers(null), false);
  assert.equal(showNumbers({statusCounts: {}, applications: 0}), false);
  assert.equal(showNumbers({statusCounts: {DRAFT: 0, PUBLISHED: 0}, applications: 0}), false);
});
test('the strip shows as soon as there is any activity', () => {
  assert.equal(showNumbers({statusCounts: {DRAFT: 1}, applications: 0}), true);
  assert.equal(showNumbers({statusCounts: {}, applications: 2}), true);
});
test('published counts featured work too', () => {
  const n = numbers({statusCounts: {DRAFT: 2, PUBLISHED: 3, FEATURED: 1}, applications: 4});
  assert.deepEqual(n.map(x => x.label), ['Total proofs', 'Published', 'Applications', 'Drafts']);
  assert.deepEqual(n.map(x => x.value), [6, 4, 4, 2]);
});
test('the profile nudge suggests at most three known steps, in sentence case', () => {
  const chips = profileNudge(['avatar', 'headline', 'bio_length', 'resume']);
  assert.equal(chips.length, 3);
  assert.deepEqual(chips[0], {label: 'Profile photo', href: '/user/settings'});
  assert.ok(chips.every(c => !c.label.startsWith('+')));
  assert.deepEqual(profileNudge(['unknown']), []);
  assert.deepEqual(profileNudge(['verified_proofs_min_1']), [{label: 'First proof', href: '/user/proofs/new'}]);
});
test('shortcuts: no "Complete profile" when strength is unknown or complete', () => {
  assert.deepEqual(keys(builderShortcuts({live: false, strength: null})), ['create', 'challenge', 'opportunities', 'companies', 'bookmarks']);
  assert.equal(keys(builderShortcuts({live: false, strength: 100})).includes('profile'), false);
});
test('shortcuts: incomplete profile adds it last, and live challenges are flagged', () => {
  const s = builderShortcuts({live: true, strength: 40});
  assert.equal(s.at(-1).key, 'profile');
  assert.equal(s.find(x => x.key === 'challenge').live, true);
  assert.equal(s.find(x => x.key === 'companies').href, '/company-directory');
  assert.equal(s.find(x => x.key === 'create').href, '/user/proofs/new');
});
