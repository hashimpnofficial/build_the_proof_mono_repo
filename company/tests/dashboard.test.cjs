const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/dashboard.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {changeText, companyShortcuts} = mod.exports;
const keys = list => list.map(s => s.key);

test('month-over-month line reads naturally in all three cases', () => {
  assert.equal(changeText({thisMonth: 3, lastMonth: 3}), '3 this month · same as last month');
  assert.equal(changeText({thisMonth: 3, lastMonth: 1}), '3 this month · +2 vs last month');
  assert.equal(changeText({thisMonth: 1, lastMonth: 3}), '1 this month · −2 vs last month');
});
test('a company that cannot recruit only gets browsing shortcuts', () => {
  assert.deepEqual(keys(companyShortcuts({challenges: true, savedTalent: false, messages: true}, false)), ['talent', 'applications', 'profile']);
});
test('a recruiter with every capability gets every shortcut, posting first', () => {
  const s = companyShortcuts({challenges: true, savedTalent: true, messages: true}, true);
  assert.deepEqual(keys(s), ['job', 'talent', 'applications', 'saved', 'messages', 'profile']);
  assert.equal(s[0].href, '/company/opportunities/new');
});
test('creating a challenge is not a home shortcut, and Messages needs the capability', () => {
  const s = companyShortcuts({challenges: true, savedTalent: true, messages: false}, true);
  assert.equal(s.some(x => x.href.includes('challenges')), false);
  assert.equal(keys(s).includes('messages'), false);
});
