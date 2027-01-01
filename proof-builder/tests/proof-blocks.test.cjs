const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { composeBlocks, isCanvasLayout, hasWork, hasGap, gridRows, fileSize, documentPages, documentDetail } = load('lib/proof-blocks.ts');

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

test('items have a gap only when the builder chose one', () => {
  const page = gap => composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'grid', items: [{ objectId: 'one' }, { objectId: 'two' }], gap }, { id: 'c-2', type: 'image', objectId: 'three', gap }] });
  assert.equal(hasGap(page(undefined)), false);
  assert.equal(hasGap(page('yes')), false);
  assert.equal(hasGap(page(true)), true);
  assert.equal(hasGap([]), false);
  assert.equal(hasGap(composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'text', value: 'Hi', gap: true }] })), true);
});

test('an image keeps its shape when one was saved, and a broken one is ignored', () => {
  const [grid, image] = composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'grid', items: [{ objectId: 'one', ratio: 0.8 }, { objectId: 'two', ratio: -3 }, { objectId: 'three', ratio: 'wide' }] }, { id: 'c-2', type: 'image', objectId: 'four', ratio: 1.5 }] });
  assert.deepEqual(grid.items.map(i => i.ratio), [0.8, undefined, undefined]);
  assert.equal(image.ratio, 1.5);
});

test('grid rows suit the images: posters sit side by side, wide ones are not squeezed, order is kept', () => {
  const rows = (ratio, count, width) => gridRows(Array(count).fill(ratio), width).join();
  assert.deepEqual([2, 3, 4, 5, 6, 7, 10].map(n => rows(0.8, n, 'wide')), ['2', '3', '2,2', '3,2', '3,3', '3,2,2', '3,3,2,2'], 'posters');
  assert.deepEqual([2, 3, 4].map(n => rows(16 / 9, n, 'wide')), ['2', '2,1', '2,2'], 'landscape');
  assert.equal(rows(0.46, 4, 'wide'), '4', 'phone screenshots');
  assert.deepEqual([2, 3, 4].map(n => rows(0.8, n, 'narrow')), ['2', '2,1', '2,2'], 'posters on a phone');
  assert.equal(rows(16 / 9, 3, 'narrow'), '1,1,1', 'landscape on a phone');
  assert.deepEqual(gridRows([], 'wide'), []);
  for (const width of ['wide', 'narrow']) for (let n = 1; n <= 10; n++) assert.equal(gridRows(Array.from({ length: n }, (_, i) => 0.4 + i / 4), width).reduce((a, b) => a + b, 0), n);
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

test('a document carries its pages, in order and named for the reader', () => {
  const preview = { status: 'READY', pageCount: 35, pages: [{ url: 'https://files.test/1.jpg', width: 1800, height: 900 }, { url: 'https://files.test/2.jpg', width: 900, height: 1800 }] };
  const [deck] = composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'file', objectId: 'deck' }], files: [file('deck', 'application/pdf', { filename: 'Deck.pdf', preview })] });
  assert.deepEqual(documentPages(deck).map(p => [p.objectId, p.page, p.src, p.ratio, p.caption]), [['deck', 1, 'https://files.test/1.jpg', 2, 'Deck.pdf, page 1 of 35'], ['deck', 2, 'https://files.test/2.jpg', 0.5, 'Deck.pdf, page 2 of 35']]);
  assert.equal(documentDetail(deck), 'PDF, 35 pages');
});

test('a document without pages stays a file with its size', () => {
  for (const preview of [undefined, null, { status: 'PENDING', pageCount: null, pages: [] }, { status: 'FAILED', pageCount: null, pages: [] }]) {
    const [zip] = composeBlocks({ files: [file('work', 'application/zip', { filename: 'work.zip', preview })] });
    assert.deepEqual(documentPages(zip), []);
    assert.equal(documentDetail(zip), 'ZIP, 2 KB');
  }
  assert.equal(documentDetail({ name: 'One.docx', preview: { status: 'READY', pageCount: 1, pages: [] } }), 'DOCX, 1 page');
});

test('a link shows its website unless there is none or the builder keeps the link', () => {
  const { composeBlocks, shownSite } = load('lib/proof-blocks.ts');
  const site = { status: 'READY', title: 'Me', canEmbed: false, picture: { url: 'https://signed.test/1', width: 1280, height: 3000 } };
  const shown = more => shownSite(composeBlocks({ contentBlocks: [{ id: 'c-1', type: 'link', url: 'https://me.test', ...more }] })[0]);
  assert.equal(shown({ site }), site);
  assert.equal(shown({ site: { ...site, canEmbed: true, picture: null } }).canEmbed, true);
  for (const more of [{}, { site: null }, { site: { ...site, picture: null } }, { site, display: 'link' }]) assert.equal(shown(more), null);
});
