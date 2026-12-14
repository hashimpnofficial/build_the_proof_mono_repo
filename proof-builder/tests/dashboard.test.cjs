const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/dashboard.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {profileNudge, builderShortcuts} = mod.exports;
const keys = list => list.map(s => s.key);

test('the stat strip is gone from the home page', () => {
  assert.equal(mod.exports.numbers, undefined);
  assert.equal(mod.exports.showNumbers, undefined);
});
test('the profile nudge suggests at most three known steps, in sentence case', () => {
  const chips = profileNudge(['avatar', 'headline', 'bio_length', 'resume']);
  assert.equal(chips.length, 3);
  assert.deepEqual(chips[0], {label: 'Profile photo', href: '/user/settings'});
  assert.ok(chips.every(c => !c.label.startsWith('+')));
  assert.deepEqual(profileNudge(['unknown']), []);
  assert.deepEqual(profileNudge(['verified_proofs_min_1']), [{label: 'First proof', href: '/user/proofs/new'}]);
});
test('shortcuts run in the agreed order: Messages second last, My profile last', () => {
  assert.deepEqual(keys(builderShortcuts()), ['create', 'proofs', 'opportunities', 'bookmarks', 'applications', 'messages', 'myprofile']);
});
test('shortcuts leave out Take a challenge, Find companies and Complete profile', () => {
  const k = keys(builderShortcuts());
  for (const gone of ['challenge', 'companies', 'profile']) assert.equal(k.includes(gone), false, gone);
});
test('shortcuts reach the right pages', () => {
  const s = builderShortcuts();
  assert.equal(s.find(x => x.key === 'create').href, '/user/proofs/new');
  assert.equal(s.find(x => x.key === 'proofs').href, '/user/proofs');
  assert.equal(s.find(x => x.key === 'applications').href, '/user/applications');
  assert.equal(s.find(x => x.key === 'messages').href, '/user/messages');
  assert.equal(s.find(x => x.key === 'myprofile').href, '/user/profile');
});
