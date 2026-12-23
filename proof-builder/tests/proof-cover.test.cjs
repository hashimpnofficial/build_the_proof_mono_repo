const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { cropBox } = load('lib/crop-image.ts');
const { pageFiles } = load('lib/proof-cover.ts');
const { proofAttachIssues } = load('lib/proof-readiness.ts');

test('a wide picture loses its sides and a tall one loses its top and bottom', () => {
  assert.deepEqual(cropBox(3000, 1000, 1200, 800), { x: 750, y: 0, width: 1500, height: 1000, outWidth: 1200, outHeight: 800 });
  assert.deepEqual(cropBox(1200, 2000, 1200, 800), { x: 0, y: 600, width: 1200, height: 800, outWidth: 1200, outHeight: 800 });
});

test('a small picture is cropped but never blown up', () => {
  assert.deepEqual(cropBox(300, 300, 1200, 800), { x: 0, y: 50, width: 300, height: 200, outWidth: 300, outHeight: 200 });
  assert.deepEqual(cropBox(200, 300, 512, 512), { x: 0, y: 50, width: 200, height: 200, outWidth: 200, outHeight: 200 });
});

test('an uploaded cover is not one of the files on the page', () => {
  const files = [{ objectId: 'work' }, { objectId: 'cover' }, { objectId: null, url: 'https://example.com' }];
  assert.deepEqual(pageFiles({ files, coverObjectId: 'cover' }).map(f => f.objectId), ['work', null]);
  assert.equal(pageFiles({ files, coverObjectId: null }).length, 3);
});

test('a proof with only a cover is not ready to send', () => {
  const proof = { title: 'A', summary: '', skills: [{}], files: [{ objectId: 'cover' }], coverObjectId: 'cover', contentBlocks: [] };
  assert.deepEqual(proofAttachIssues(proof), ['add at least one piece of evidence']);
  assert.deepEqual(proofAttachIssues({ ...proof, coverObjectId: null }), []);
});
