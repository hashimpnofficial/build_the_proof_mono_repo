const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/proof-readiness.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {proofAttachIssues} = mod.exports;

const complete = () => ({
  title: 'A real project', summary: 'Built a thing that worked', description: 'd'.repeat(60),
  skillCategory: {id: 'c'}, skills: [{id: 's'}], files: [{id: 'f'}], contentBlocks: [],
});

test('a complete proof has nothing missing', () => {
  assert.deepEqual(proofAttachIssues(complete()), []);
});
test('a bare draft lists everything it still needs', () => {
  const issues = proofAttachIssues({title: '', summary: '', description: '', skillCategory: null, skills: [], files: [], contentBlocks: []});
  assert.equal(issues.length, 6);
});
test('a short description is flagged, matching the server threshold of 50 characters', () => {
  assert.deepEqual(proofAttachIssues({...complete(), description: 'x'.repeat(49)}), ['describe the work (50+ characters)']);
  assert.deepEqual(proofAttachIssues({...complete(), description: 'x'.repeat(50)}), []);
});
test('written content counts as evidence when there are no files', () => {
  assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{type: 'text', value: 'My story'}]}), []);
  assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{type: 'text', value: '   '}]}), ['add at least one piece of evidence']);
});
test('an uploaded video block counts as evidence, like an image block', () => {
  assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{type: 'video', objectId: 'o1'}]}), []);
  assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ'}]}), []);
  assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{type: 'video'}]}), ['add at least one piece of evidence']);
});
