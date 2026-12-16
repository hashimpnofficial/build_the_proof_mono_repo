const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/proof-checklist.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {proofChecklist, CHECKLIST_PLACE, MAX_PROOF_SKILLS, skillsForCategory} = mod.exports;

const complete = () => ({
  title: 'A real project', summary: 'Built a thing that worked', skillCategoryId: 'cat', skillIds: ['s1'], hasEvidence: true,
});

test('a finished proof completes all 5 items and can be published', () => {
  const result = proofChecklist(complete());
  assert.equal(result.total, 5);
  assert.equal(result.completedCount, 5);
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
    title: {title: 'abc'}, summary: {summary: 'short'}, category: {skillCategoryId: null},
    skills: {skillIds: []}, evidence: {hasEvidence: false},
  };
  for (const [id, patch] of Object.entries(breakers)) {
    const result = proofChecklist({...complete(), ...patch});
    assert.equal(result.items.find(i => i.id === id).done, false, id);
    assert.equal(result.canPublish, false, `${id} must block publishing`);
  }
});

test('no description, contribution or outcomes are needed to publish', () => {
  const ids = proofChecklist(complete()).items.map(i => i.id);
  for (const gone of ['contribution', 'story', 'outcomes']) assert.equal(ids.includes(gone), false, gone);
  assert.equal(proofChecklist({...complete(), description: '', contribution: '', keyOutcomes: ''}).canPublish, true);
});

test('a category offers its own skills; a typed category with none offers every skill', () => {
  const skills = [{id: 's1', categoryId: 'programming'}, {id: 's2', categoryId: 'marketing'}];
  assert.deepEqual(skillsForCategory(skills, 'programming').map(s => s.id), ['s1']);
  assert.deepEqual(skillsForCategory(skills, 'data-science').map(s => s.id), ['s1', 's2']);
  assert.deepEqual(skillsForCategory(skills, null).map(s => s.id), ['s1', 's2']);
});

test('every item points at the place it is filled in, and the skill cap is 10', () => {
  for (const item of proofChecklist(complete()).items) assert.ok(['canvas', 'publish'].includes(CHECKLIST_PLACE[item.id]), item.id);
  assert.equal(MAX_PROOF_SKILLS, 10);
});
