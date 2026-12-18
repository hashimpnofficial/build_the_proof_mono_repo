const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {proofAttachIssues} = load('lib/proof-readiness.ts');

const complete = () => ({
  title: 'A real project', summary: 'Built a thing that worked', description: 'd'.repeat(60),
  skillCategory: {id: 'c'}, skills: [{id: 's'}], files: [{id: 'f'}], contentBlocks: [],
});

test('a complete proof has nothing missing', () => {
  assert.deepEqual(proofAttachIssues(complete()), []);
});
test('a bare draft lists everything it still needs', () => {
  const issues = proofAttachIssues({title: '', summary: '', description: '', skillCategory: null, skills: [], files: [], contentBlocks: []});
  assert.deepEqual(issues, ['add at least one skill', 'add at least one piece of evidence']);
});
test('a title, summary and category are not required, matching the server', () => {
  assert.deepEqual(proofAttachIssues({...complete(), title: '', summary: '', skillCategory: null}), []);
});
test('a description is not required, matching the server', () => {
  assert.deepEqual(proofAttachIssues({...complete(), description: ''}), []);
  assert.deepEqual(proofAttachIssues({...complete(), description: null}), []);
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

test('canvas blocks count as evidence: a grid, a file, a link or a heading', () => {
  for (const block of [{type: 'grid', items: [{objectId: 'a'}, {objectId: 'b'}]}, {type: 'file', objectId: 'a'}, {type: 'link', url: 'https://example.com'}, {type: 'text', value: '', heading: 'Why'}]) {
    assert.deepEqual(proofAttachIssues({...complete(), files: [], contentBlocks: [{id: 'c-1', ...block}]}), [], block.type);
  }
  assert.equal(proofAttachIssues({...complete(), files: [], contentBlocks: [{id: 'c-1', type: 'text', value: ' '}]}).length, 1);
});
