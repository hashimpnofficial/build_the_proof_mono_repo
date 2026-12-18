const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { composeBlocks, isCanvasLayout, hasWork, hasGap, gridSpan, fileSize } = load('lib/proof-blocks.ts');

const file = (objectId, mimeType, extra = {}) => ({ id: 'f-' + objectId, kind: 'FILE', objectId, url: 'https://files.test/' + objectId, mimeType, filename: objectId + '.x', label: null, sizeBytes: 2048, ...extra });
const link = (url, label) => ({ id: 'l-' + url, kind: 'LINK', objectId: null, url, label });
const brief = blocks => blocks.map(b => b.type + ':' + (b.objectId ?? b.url ?? b.value ?? b.items?.map(i => i.objectId).join('+')));

test('an older proof shows its blocks, then every file and link not already in one, each once', () => {
  const proof = {
    contentBlocks: [{ id: 'a', type: 'heading', value: 'Process' }, { id: 'b', type: 'image', objectId: 'one', caption: 'Kept' }, { id: 'v', type: 'video', url: 'https://youtu.be/abcdefghijk' }],
    files: [file('one', 'image/png'), file('two', 'video/mp4'), file('three', 'application/pdf', { label: 'Report' }), link('https://example.com/demo', 'Demo'), link('https://youtu.be/abcdefghijk', 'Same video')],
  };
  const blocks = composeBlocks(proof);
  assert.deepEqual(brief(blocks), ['heading:Process', 'image:one', 'video:https://youtu.be/abcdefghijk', 'video:two', 'file:three', 'link:https://example.com/demo']);
  assert.equal(blocks[1].caption, 'Kept');
  assert.equal(blocks[4].name, 'Report');
  assert.equal(blocks[5].title, 'Demo');
});

test('a label that only repeats the address is not used as a title or caption', () => {
  const blocks = composeBlocks({ files: [link('https://example.com/a', 'https://example.com/a'), file('one', 'image/png', { label: 'one.x' })] });
  assert.equal(blocks[0].title, undefined);
  assert.equal(blocks[1].caption, undefined);
});

test('an older description is kept beside the label', () => {
  const [image, doc] = composeBlocks({ files: [file('one', 'image/png', { label: 'Final', description: 'After testing' }), file('two', 'application/pdf', { description: 'Method and data' })] });
  assert.equal(image.caption, 'Final · After testing');
  assert.equal(doc.caption, 'Method and data');
});

test('an older link that can play in the page becomes a video', () => {
  assert.deepEqual(brief(composeBlocks({ files: [link('https://vimeo.com/123456789', 'Walkthrough')] })), ['video:https://vimeo.com/123456789']);
});

test('a canvas proof is exactly its blocks: an unplaced upload never shows', () => {
  const proof = { contentBlocks: [{ id: 'c-1', type: 'image', objectId: 'one' }], files: [file('one', 'image/png'), file('stray', 'image/png')] };
  assert.deepEqual(brief(composeBlocks(proof)), ['image:one']);
  assert.equal(isCanvasLayout([{ id: 'c-1' }, { id: 'x' }]), false);
  assert.equal(isCanvasLayout([]), false);
});

test('blocks take their address, name and size from the file, and keep their own address without one', () => {
  const [grid, doc, lone] = composeBlocks({
    contentBlocks: [{ id: 'c-1', type: 'grid', items: [{ objectId: 'one', caption: 'First' }, { objectId: 'two' }] }, { id: 'c-2', type: 'file', objectId: 'three' }, { id: 'c-3', type: 'image', objectId: 'gone', url: 'https://files.test/signed' }],
    files: [file('one', 'image/png'), file('two', 'image/png'), file('three', 'application/pdf')],
  });
  assert.deepEqual(grid.items.map(i => i.src), ['https://files.test/one', 'https://files.test/two']);
  assert.equal(grid.items[0].caption, 'First');
  assert.equal(doc.sizeBytes, 2048);
  assert.equal(doc.name, 'three.x');
  assert.equal(lone.src, 'https://files.test/signed');
});

test('an older "paragraph" reads as text, and an unknown or broken block is skipped', () => {
  assert.deepEqual(brief(composeBlocks({ contentBlocks: [{ id: 'p', type: 'paragraph', value: 'Hi' }, { id: 'z', type: 'hologram' }, null, 'text', { id: 'g', type: 'grid' }] })), ['text:Hi']);
  assert.deepEqual(composeBlocks({ contentBlocks: null, files: undefined }), []);
});

test('images have a gap only when the builder chose one', () => {
  const page = gap => composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'grid', items: [{ objectId: 'one' }, { objectId: 'two' }], gap }, { id: 'c-2', type: 'image', objectId: 'three', gap }] });
  assert.equal(hasGap(page(undefined)), false);
  assert.equal(hasGap(page('yes')), false);
  assert.equal(hasGap(page(true)), true);
  assert.equal(hasGap([]), false);
});

test('every row of a grid fills the full width, whatever the number of images', () => {
  const rows = count => {
    const spans = Array.from({ length: count }, (_, i) => gridSpan(i, count)), out = [];
    while (spans.length) { let sum = 0, n = 0; while (sum < 6 && spans.length) { sum += spans.shift(); n += 1; } assert.equal(sum, 6, count + ' images'); out.push(n); }
    return out.join();
  };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(rows), ['1', '2', '3', '2,2', '3,2', '3,3', '3,2,2', '3,3,2', '3,3,3', '3,3,2,2']);
});

test('hasWork: words, a link or a file, but not blank text', () => {
  const block = patch => composeBlocks({ contentBlocks: [{ id: 'c-1', ...patch }] })[0];
  assert.equal(hasWork(block({ type: 'text', value: '  ' })), false);
  assert.equal(hasWork(block({ type: 'text', value: '', heading: 'Why' })), true);
  assert.equal(hasWork(block({ type: 'link', url: 'https://example.com' })), true);
  assert.equal(hasWork(block({ type: 'image', objectId: 'one' })), true);
});

test('file sizes read naturally', () => {
  assert.equal(fileSize(2048), '2 KB');
  assert.equal(fileSize(2.4 * 1024 * 1024), '2.4 MB');
  assert.equal(fileSize(null), '');
});
