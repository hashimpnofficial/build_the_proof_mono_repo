const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function load(file) {
  const source = fs.readFileSync(path.join(__dirname, '../lib', file), 'utf8');
  const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports: {}};
  new Function('exports', 'module', code)(mod.exports, mod);
  return mod.exports;
}
const {jobStatusLabel, jobActions, jobListQuery, jobLook, suggestSkills} = load('jobs.ts');
const {addressChange, countryOptions} = load('office.ts');

test('published jobs read as Active, the rest as their own name', () => {
  assert.deepEqual(['PUBLISHED', 'DRAFT', 'CLOSED', 'ARCHIVED'].map(jobStatusLabel), ['Active', 'Draft', 'Closed', 'Archived']);
});
test('job menu follows the status and the rights of the person', () => {
  const all = {manage: true, recruit: true};
  assert.deepEqual(jobActions('DRAFT', all), ['edit', 'publish', 'duplicate']);
  assert.deepEqual(jobActions('PUBLISHED', all), ['close', 'duplicate']);
  assert.deepEqual(jobActions('CLOSED', all), ['archive', 'duplicate']);
  assert.deepEqual(jobActions('ARCHIVED', all), ['restore', 'duplicate']);
  assert.deepEqual(jobActions('DRAFT', {manage: true, recruit: false}), ['edit', 'publish']);
  assert.deepEqual(jobActions('PUBLISHED', {manage: false, recruit: false}), []);
});
test('all statuses asks for archived jobs too, and one letter is not a search', () => {
  const all = new URLSearchParams(jobListQuery({q: 'a', status: '', sort: 'createdAt'}));
  assert.deepEqual(all.getAll('status').sort(), ['ARCHIVED', 'CLOSED', 'DRAFT', 'PUBLISHED']);
  assert.equal(all.has('q'), false);
  const one = new URLSearchParams(jobListQuery({q: ' ai ', status: 'DRAFT', sort: 'title'}));
  assert.deepEqual([one.getAll('status'), one.get('q'), one.get('sort')], [['DRAFT'], 'ai', 'title']);
});
test('cards get an icon that fits the work', () => {
  assert.equal(jobLook('Marketing Intern').icon, 'megaphone');
  assert.equal(jobLook('UI/UX Designer').icon, 'pen');
  assert.equal(jobLook('Graphic Designer').icon, 'image');
  assert.equal(jobLook('Product Designer').icon, 'cube');
  assert.equal(jobLook('Content Creator').icon, 'video');
  assert.equal(jobLook('Data Analyst').icon, 'chart');
  assert.equal(jobLook('AI Specialist').icon, 'code');
  assert.equal(jobLook('Chief of staff').icon, 'briefcase');
});
const skills = [{id: '1', name: 'React', categoryId: 'a'}, {id: '2', name: 'Preact', categoryId: 'a'}, {id: '3', name: 'SEO', categoryId: 'b'}];
test('skill suggestions: category first, then matches from any category, never ones already chosen', () => {
  assert.deepEqual(suggestSkills(skills, [], '', 'a').map(s => s.id), ['1', '2']);
  assert.deepEqual(suggestSkills(skills, [], '', 'none').length, 3);
  assert.deepEqual(suggestSkills(skills, [], 'REACT', 'b').map(s => s.name), ['React', 'Preact']);
  assert.deepEqual(suggestSkills(skills, ['1'], 'react', 'a').map(s => s.id), ['2']);
  assert.equal(suggestSkills([...skills, ...skills], [], '', 'zz').length, 3);
  assert.equal(suggestSkills(skills, [], '', 'zz', 2).length, 2);
});
const hq = {addressLine1: '1 MG Road', city: 'Kochi', country: 'IN'}, blank = {addressLine1: ' ', city: '', country: 'IN'};
test('office address: creates, updates, or explains; leaves an untouched one alone', () => {
  assert.equal(addressChange(null, blank).kind, 'none');
  assert.equal(addressChange(hq, {...hq, city: 'Kochi '}).kind, 'none');
  assert.deepEqual(addressChange(null, hq), {kind: 'create', address: hq});
  assert.equal(addressChange(hq, {...hq, city: 'Delhi'}).kind, 'update');
  assert.equal(addressChange(hq, blank).kind, 'error');
  assert.equal(addressChange(null, {...blank, city: 'Kochi'}).kind, 'error');
});
test('a saved country that is not on the list stays selectable', () => {
  assert.deepEqual(countryOptions('JP').at(-1), ['JP', 'JP']);
  assert.equal(countryOptions('IN').filter(([c]) => c === 'IN').length, 1);
});
