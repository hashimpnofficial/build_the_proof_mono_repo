// Checks a running converter with real files:  node converter/test.mjs http://127.0.0.1:8080
// converter/test.sh starts one the way production does and runs this against it.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base = process.argv[2] ?? 'http://127.0.0.1:8080';
const fixture = name => readFile(new URL(`fixtures/${name}`, import.meta.url));
const convert = async (type, body) => {
  const response = await fetch(`${base}/convert?type=${type}`, { method: 'POST', body });
  return { status: response.status, ...(await response.json()) };
};
const card = async (type, body) => {
  const response = await fetch(`${base}/card?type=${type}`, { method: 'POST', body });
  return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()) };
};
/** Width, height and see-through areas from a WebP's first chunk. */
function webp(bytes) {
  assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 12), 'RIFFWEBP', 'is a WebP');
  if (bytes.toString('latin1', 12, 16) === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1, clear: Boolean(bytes[20] & 0x10) };
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff, clear: false };
}
/** Width and height from a JPEG's frame header. */
function shape(base64) {
  const bytes = Buffer.from(base64, 'base64');
  assert.equal(bytes.readUInt16BE(0), 0xffd8, 'is a JPEG');
  for (let at = 2; at < bytes.length; at += 2 + bytes.readUInt16BE(at + 2)) if ([0xc0, 0xc1, 0xc2].includes(bytes[at + 1])) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
  throw new Error('no size in the JPEG');
}
const check = async (name, task) => { const from = Date.now(); await task(); console.log(`ok    ${name} (${Date.now() - from} ms)`); };

for (let n = 0; n < 60; n++) { if (await fetch(`${base}/health`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 500)); }

await check('a PowerPoint file gives one wide picture for each slide', async () => {
  const result = await convert('pptx', await fixture('slides.pptx'));
  assert.equal(result.status, 200); assert.equal(result.pageCount, 3); assert.equal(result.pages.length, 3);
  const { width, height } = shape(result.pages[0]); assert.equal(width, 1800); assert.ok(height < width);
});
await check('a Word file gives tall pages', async () => {
  const result = await convert('docx', await fixture('report.docx'));
  assert.equal(result.status, 200); assert.equal(result.pageCount, 1);
  const { width, height } = shape(result.pages[0]); assert.equal(height, 1800); assert.ok(width < height);
});
await check('an Excel file gives a page', async () => {
  const result = await convert('xlsx', await fixture('sheet.xlsx'));
  assert.equal(result.status, 200); assert.equal(result.pages.length, 1);
});
await check('a long PDF gives its first 30 pages and the full count', async () => {
  const result = await convert('pdf', await fixture('pages-35.pdf'));
  assert.equal(result.status, 200); assert.equal(result.pageCount, 35); assert.equal(result.pages.length, 30);
});
await check('a second file has to wait for the first', async () => {
  const file = await fixture('slides.pptx');
  const statuses = (await Promise.all([convert('pptx', file), convert('pptx', file)])).map(r => r.status).sort();
  assert.deepEqual(statuses, [200, 503]);
});
await check('damaged files are refused and the next file still works', async () => {
  assert.equal((await convert('pdf', Buffer.from('%PDF-1.4 not really a pdf'))).status, 422);
  assert.equal((await convert('pptx', (await fixture('slides.pptx')).subarray(0, 3000))).status, 422);
  assert.equal((await convert('pdf', await fixture('pages-35.pdf'))).status, 200);
});
await check('a large picture becomes a small one that keeps its see-through areas', async () => {
  const file = await fixture('see-through.png'), result = await card('png', file);
  assert.equal(result.status, 200); assert.deepEqual(webp(result.bytes), { width: 1200, height: 600, clear: true });
});
await check('a phone photo taken sideways is turned upright', async () => {
  const { width, height } = webp((await card('jpg', await fixture('sideways.jpg'))).bytes); // Stored as 600x300.
  assert.deepEqual([width, height], [300, 600]);
});
await check('a video that starts black gives a frame that shows something', async () => {
  const result = await card('mp4', await fixture('black-start.mp4'));
  assert.equal(result.status, 200); assert.equal(webp(result.bytes).width, 320);
  assert.ok(result.bytes.length > 1000, `only ${result.bytes.length} bytes, so the frame is empty`);
});
await check('damaged pictures and videos are refused', async () => {
  assert.equal((await card('png', Buffer.from('not a picture'))).status, 422);
  assert.equal((await card('mp4', (await fixture('black-start.mp4')).subarray(0, 500))).status, 422);
  assert.equal((await card('pdf', await fixture('pages-35.pdf'))).status, 404);
});
await check('unknown types and oversized files are refused', async () => {
  assert.equal((await convert('zip', Buffer.from('x'))).status, 404);
  assert.equal((await convert('pdf', Buffer.alloc(27 * 1024 * 1024))).status, 413);
});
console.log('all passed');
