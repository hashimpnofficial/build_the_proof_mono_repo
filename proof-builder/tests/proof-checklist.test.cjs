const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/proof-checklist.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {proofChecklist, CHECKLIST_STEP, MAX_PROOF_SKILLS, skillsForCategory} = mod.exports;

const complete = () => ({
  title: 'A real project', summary: 'Built a thing that worked', description: 'd'.repeat(60), contribution: 'I built all of the API layer',
  skillCategoryId: 'cat', skillIds: ['s1'], keyOutcomes: 'Cut latency by 40%', outcome: '', hasEvidence: true,
});

test('a finished proof completes all 8 items and can be published', () => {
  const result = proofChecklist(complete());
  assert.equal(result.total, 8);
  assert.equal(result.completedCount, 8);
  assert.equal(result.canPublish, true);
});

test('a bare draft has nothing done and cannot be published', () => {
  const result = proofChecklist({hasEvidence: false});
  assert.equal(result.completedCount, 0);
  assert.equal(result.canPublish, false);
});

test('there is no pre-selected category: without one the checklist item is not done', () => {
  const result = proofChecklist({...complete(), skillCategoryId: null});
  assert.equal(result.items.find(i => i.id === 'category').done, false);
  assert.equal(result.canPublish, false);
});

test('the publish gate and the checklist cannot disagree: every missing item blocks publishing', () => {
  const breakers = {
    title: {title: 'abc'}, summary: {summary: 'short'}, contribution: {contribution: ''}, category: {skillCategoryId: null},
    skills: {skillIds: []}, story: {description: 'x'.repeat(49)}, outcomes: {keyOutcomes: '  ', outcome: ''}, evidence: {hasEvidence: false},
  };
  for (const [id, patch] of Object.entries(breakers)) {
    const result = proofChecklist({...complete(), ...patch});
    assert.equal(result.items.find(i => i.id === id).done, false, id);
    assert.equal(result.canPublish, false, `${id} must block publishing`);
  }
});

test('either outcome field satisfies "measurable outcomes"', () => {
  assert.equal(proofChecklist({...complete(), keyOutcomes: '', outcome: 'Shipped'}).canPublish, true);
});

test('a category offers its own skills; a typed category with none offers every skill', () => {
  const skills = [{id: 's1', categoryId: 'programming'}, {id: 's2', categoryId: 'marketing'}];
  assert.deepEqual(skillsForCategory(skills, 'programming').map(s => s.id), ['s1']);
  assert.deepEqual(skillsForCategory(skills, 'data-science').map(s => s.id), ['s1', 's2']);
  assert.deepEqual(skillsForCategory(skills, null).map(s => s.id), ['s1', 's2']);
});

test('every item points at an editor step, and the skill cap is 10', () => {
  for (const item of proofChecklist(complete()).items) assert.ok([1, 2, 3, 4].includes(CHECKLIST_STEP[item.id]), item.id);
  assert.equal(MAX_PROOF_SKILLS, 10);
});
