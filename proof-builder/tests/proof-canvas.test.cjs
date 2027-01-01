const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const canvas = load('lib/proof-canvas.ts');
const { isCanvasLayout } = load('lib/proof-blocks.ts');
const { blocksForFiles, blockForLink, checkFiles, draftFrom, moveBlock, patchUpload, pendingUploads, placedImages, setGap, splitGrid, toSavedBlocks, withCurrentGap } = canvas;

const MB = 1024 * 1024;
const file = (name, type = 'image/png', size = 1000) => ({ name, type, size });
const images = n => Array.from({ length: n }, (_, i) => file(`shot-${i + 1}.png`));
const drop = files => blocksForFiles(files, f => 'blob:' + f.name);
const shape = blocks => blocks.map(b => (b.type === 'grid' ? `grid(${b.items.length})` : b.type));
/** Marks uploads done in order, giving each an id. */
const finish = (blocks, ids) => pendingUploads(blocks).slice(0, ids.length).reduce((all, { key }, i) => patchUpload(all, key, { objectId: ids[i], upload: undefined }), blocks);

test('one image is an image; several become grids of up to 10; other files stand alone', () => {
  assert.deepEqual(shape(drop(images(1))), ['image']);
  assert.deepEqual(shape(drop(images(3))), ['grid(3)']);
  assert.deepEqual(shape(drop(images(11))), ['grid(10)', 'image']);
  assert.deepEqual(shape(drop([...images(2), file('demo.mov', ''), file('report.pdf', 'application/pdf')])), ['grid(2)', 'video', 'file']);
});

test('new blocks carry the canvas mark, and so do an older proof\'s once it is opened', () => {
  assert.equal(isCanvasLayout(drop(images(3))), true);
  const older = draftFrom([{ id: 'a1', type: 'heading', value: 'Process' }, { id: 'c-keep', type: 'text', value: 'Hi' }]);
  assert.equal(isCanvasLayout(older), true);
  assert.equal(older[1].id, 'c-keep');
});

test('only finished uploads are saved, without anything that is just for display', () => {
  const blocks = finish(drop([...images(1), file('report.pdf', 'application/pdf')]), ['one']);
  const saved = toSavedBlocks(blocks);
  assert.equal(saved.length, 1);
  assert.deepEqual({ ...saved[0], id: 'x' }, { id: 'x', type: 'image', objectId: 'one' });
});

test('a grid saves the images that finished; with one, it is saved as an image', () => {
  const blocks = drop(images(3));
  assert.deepEqual(toSavedBlocks(blocks), []);
  assert.deepEqual(shape(toSavedBlocks(finish(blocks, ['one']))), ['image']);
  const two = toSavedBlocks(finish(blocks, ['one', 'two']));
  assert.deepEqual(two[0].items, [{ objectId: 'one' }, { objectId: 'two' }]);
});

test('blank text is not saved; a heading alone is; captions and links are trimmed to what the server takes', () => {
  const saved = toSavedBlocks([
    { id: 'c-1', type: 'text', value: '  ' }, { id: 'c-2', type: 'text', value: '', heading: ' Why ' },
    { id: 'c-3', type: 'image', objectId: 'one', caption: 'x'.repeat(600) }, { id: 'c-4', type: 'link', url: 'https://example.com', title: '', note: 'Try it' },
  ]);
  assert.deepEqual(saved.map(b => b.id), ['c-2', 'c-3', 'c-4']);
  assert.equal(saved[0].heading, 'Why');
  assert.equal(saved[1].caption.length, 500);
  assert.deepEqual(saved[2], { id: 'c-4', type: 'link', url: 'https://example.com', note: 'Try it' });
});

test('a failed upload keeps its file for another try and does not hold back the rest', () => {
  let blocks = drop(images(2));
  const [first, second] = pendingUploads(blocks);
  blocks = patchUpload(blocks, first.key, { upload: { file: first.file, status: 'failed', error: 'Offline' } });
  blocks = patchUpload(blocks, second.key, { objectId: 'two', upload: undefined });
  assert.equal(blocks[0].items[0].upload.error, 'Offline');
  assert.deepEqual(pendingUploads(blocks), [], 'a failed file waits for the builder, not the queue');
  assert.deepEqual(toSavedBlocks(blocks)[0].objectId, 'two');
});

test('links: a video plays, anything else is a card, and only https is taken', () => {
  assert.equal(blockForLink('https://www.youtube.com/watch?v=abcdefghijk').type, 'video');
  assert.equal(blockForLink(' https://github.com/me/app ').url, 'https://github.com/me/app');
  assert.equal(blockForLink('workgrad.in').url, 'https://workgrad.in');
  assert.equal(blockForLink('www.me.com/work?a=1').url, 'https://www.me.com/work?a=1');
  for (const bad of ['http://example.com', 'hello', 'me@example.com', 'my site.com', 'javascript:alert(1)', '']) assert.equal(blockForLink(bad), null, bad);
});

test('limits are explained before anything uploads', () => {
  const none = { count: 0, bytes: 0 };
  assert.equal(checkFiles(images(20), none), null);
  assert.match(checkFiles(images(1), { count: 20, bytes: 0 }), /up to 20 files/);
  assert.match(checkFiles([file('big.mov', 'video/quicktime', 26 * MB)], none), /big\.mov is over 25 MB.*YouTube/);
  assert.match(checkFiles([file('big.pdf', 'application/pdf', 26 * MB)], none), /big\.pdf is over 25 MB/);
  assert.match(checkFiles([file('a.png', 'image/png', 20 * MB)], { count: 4, bytes: 90 * MB }), /100 MB/);
  assert.match(checkFiles([file('song.mp3', 'audio/mpeg')], none), /song\.mp3/);
  assert.match(checkFiles([file('anim.gif', 'image/gif')], none), /anim\.gif/);
  assert.match(checkFiles([file('empty.png', 'image/png', 0)], none), /empty\.png is empty/);
});

test('blocks move within bounds, and a grid splits in place', () => {
  const blocks = ['a', 'b', 'c'].map(id => ({ id, type: 'heading', value: id }));
  assert.deepEqual(moveBlock(blocks, 0, 2).map(b => b.id), ['b', 'c', 'a']);
  assert.equal(moveBlock(blocks, 0, -1), blocks);
  assert.equal(moveBlock(blocks, 2, 3), blocks);
  const grid = finish(drop(images(2)), ['one', 'two']);
  const split = splitGrid([blocks[0], ...grid, blocks[1]], grid[0].id);
  assert.deepEqual(split.map(b => b.type), ['heading', 'image', 'image', 'heading']);
  assert.deepEqual(split.slice(1, 3).map(b => b.objectId), ['one', 'two']);
});

test('items are saved without a gap until the builder asks for one', () => {
  const blocks = [...finish(drop(images(2)), ['one', 'two']), { id: 'c-i', type: 'image', objectId: 'three' }, { id: 'c-t', type: 'text', value: 'Hi' }];
  assert.ok(toSavedBlocks(blocks).every(block => !('gap' in block)));
  const spaced = setGap(blocks, true);
  assert.deepEqual(toSavedBlocks(spaced).map(block => block.gap), [true, true, true]);
  assert.deepEqual(toSavedBlocks(setGap(spaced, false)), toSavedBlocks(blocks));
});

test('the gap choice stays with a split grid and with a grid saved as one image', () => {
  const [grid] = setGap(drop(images(2)), true);
  assert.deepEqual(toSavedBlocks(finish([grid], ['one'])).map(b => [b.type, b.gap]), [['image', true]]);
  assert.deepEqual(splitGrid(finish([grid], ['one', 'two']), grid.id).map(b => b.gap), [true, true]);
});

test('items added or brought back follow the choice in force now', () => {
  const flush = drop(images(2)), spaced = setGap(drop(images(2)), true);
  assert.equal(withCurrentGap(flush, spaced)[0].gap, true);
  assert.equal(withCurrentGap(spaced, flush)[0].gap, undefined);
  assert.equal(withCurrentGap(spaced, [])[0].gap, true, 'with nothing else there, a block keeps its own choice');
});

test('the shape of an image is saved with it, in a grid, split up or alone', () => {
  const [first] = pendingUploads(drop(images(2))), blocks = drop(images(2)), keys = pendingUploads(blocks).map(p => p.key);
  assert.ok(first);
  const shaped = finish(keys.reduce((all, key, i) => patchUpload(all, key, { ratio: [0.8, 1.5][i] }), blocks), ['one', 'two']);
  assert.deepEqual(toSavedBlocks(shaped)[0].items, [{ objectId: 'one', ratio: 0.8 }, { objectId: 'two', ratio: 1.5 }]);
  assert.deepEqual(toSavedBlocks(splitGrid(shaped, shaped[0].id)).map(b => [b.type, b.ratio]), [['image', 0.8], ['image', 1.5]]);
});

test('a cover can only be an image that is in the proof', () => {
  const blocks = [...finish(drop(images(2)), ['one']), { id: 'c-9', type: 'image', objectId: 'nine', src: 's' }];
  assert.deepEqual(placedImages(blocks).map(i => i.objectId), ['one', 'nine']);
});

test('a document waits for its pages, and they are never saved with the proof', () => {
  assert.deepEqual(['a.pdf', 'b.DOCX', 'c.pptx', 'd.xlsx', 'e.zip'].map(canvas.isDocument), [true, true, true, true, false]);
  const preview = status => ({ status, pageCount: 1, pages: [{ url: 'https://signed.test/1', width: 1, height: 1 }] });
  const block = (id, status) => ({ id: 'c-' + id, type: 'file', objectId: id, name: id + '.pdf', preview: preview(status) });
  const blocks = [block('one', 'PENDING'), block('two', 'READY'), block('three', 'FAILED')];
  assert.deepEqual(canvas.pendingPreviews(blocks), [{ key: 'c-one', objectId: 'one' }]);
  assert.deepEqual(toSavedBlocks(blocks)[0], { id: 'c-one', type: 'file', objectId: 'one' });
});

test('a website waits for its picture, is asked about once per address, and only the choice is saved', () => {
  const site = (status, more = {}) => ({ status, title: null, canEmbed: false, picture: null, ...more });
  const link = (id, url, site, more = {}) => ({ id: 'c-' + id, type: 'link', url, ...(site === undefined ? {} : { site }), ...more });
  const blocks = [link('new', 'https://a.test'), link('again', 'https://a.test'), link('pending', 'https://b.test', site('PENDING')), link('ready', 'https://c.test', site('READY')), link('renewing', 'https://d.test', site('READY', { isWaiting: true })), link('off', 'https://e.test', null)];
  assert.deepEqual(canvas.pendingSites(blocks), ['https://a.test', 'https://b.test', 'https://d.test']);
  const answered = canvas.patchSite(blocks, 'https://a.test', site('FAILED'));
  assert.deepEqual(answered.map(block => block.site?.status), ['FAILED', 'FAILED', 'PENDING', 'READY', 'READY', undefined]);
  assert.deepEqual(toSavedBlocks([link('ready', 'https://c.test', site('READY'), { display: 'link' }), blocks[3]]), [{ id: 'c-ready', type: 'link', url: 'https://c.test', display: 'link' }, { id: 'c-ready', type: 'link', url: 'https://c.test' }]);
});

test('a video keeps its shape when it is saved, a file has none', () => {
  const [video, report] = drop([file('clip.mov', ''), file('report.pdf', 'application/pdf')]);
  const saved = toSavedBlocks([{ ...video, objectId: 'one', upload: undefined, ratio: 0.5625 }, { ...report, objectId: 'two', upload: undefined, ratio: 2 }]);
  assert.deepEqual(saved.map(b => [b.type, b.ratio]), [['video', 0.5625], ['file', undefined]]);
});
