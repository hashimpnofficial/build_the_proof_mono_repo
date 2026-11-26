const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/navigation.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
const icons = new Proxy({}, {get: (_, name) => ({icon: String(name)})});
new Function('exports', 'module', 'require', code)(mod.exports, mod, id => { if (id === '@/lib/icons') return icons; throw new Error('unexpected import ' + id); });
const {companyNav} = mod.exports;
const labels = items => items.map(i => i.label);

test('a viewer without recruiting rights gets no Create button and no gated links', () => {
  const nav = companyNav({challenges: false, savedTalent: false, messages: true}, false);
  assert.equal(nav.create, null);
  for (const hidden of ['Challenges', 'Saved talent', 'Messages']) assert.equal(labels(nav.primary).includes(hidden), false, hidden);
  assert.deepEqual(labels(nav.primary), ['Home', 'Find talent', 'Opportunities', 'Applications', 'Company profile']);
});
test('a recruiter with every capability sees everything, with Post a job as Create', () => {
  const nav = companyNav({challenges: true, savedTalent: true, messages: true}, true);
  assert.deepEqual(labels(nav.primary), ['Home', 'Find talent', 'Opportunities', 'Challenges', 'Applications', 'Saved talent', 'Messages', 'Company profile']);
  assert.equal(nav.create.label, 'Post a job');
  assert.equal(nav.create.path, 'opportunities/new');
});
test('Messages needs both the capability and recruiting rights', () => {
  assert.equal(labels(companyNav({messages: false}, true).primary).includes('Messages'), false);
});
test('Settings is in the footer; posting and challenge creation are not nav items', () => {
  const nav = companyNav({challenges: true, savedTalent: true, messages: true}, true);
  assert.deepEqual(nav.footer.map(i => i.path), ['settings']);
  assert.equal(nav.primary.some(i => i.path === 'opportunities/new' || i.path === 'challenges/new'), false);
  assert.equal(nav.primary[0].path, 'dashboard');
});
test('active link rules: builders light Find talent; new job lights Create; new challenge lights Challenges', () => {
  const {isNavActive} = mod.exports;
  assert.equal(isNavActive('/company/builders/123', 'talent'), true);
  assert.equal(isNavActive('/company/opportunities/abc', 'opportunities'), true);
  assert.equal(isNavActive('/company/opportunities/new', 'opportunities'), false);
  assert.equal(isNavActive('/company/opportunities/new', 'opportunities/new'), true);
  assert.equal(isNavActive('/company/challenges/new', 'challenges'), true);
  assert.equal(isNavActive('/company/challenges/abc', 'challenges'), true);
  assert.equal(isNavActive('/company/dashboard', 'dashboard'), true);
  assert.equal(isNavActive('/company/settings', 'dashboard'), false);
});
