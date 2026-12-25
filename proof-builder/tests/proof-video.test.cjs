const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/video.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {toEmbedUrl, isVideo, videoBox, embedRatio} = mod.exports;

const YT = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

test('YouTube watch, short, share and embed links become a privacy-enhanced player', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
    'https://youtube.com/shorts/dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
  ]) assert.equal(toEmbedUrl(url), YT, url);
});

test('Vimeo and Loom links become their players', () => {
  assert.equal(toEmbedUrl('https://vimeo.com/76979871'), 'https://player.vimeo.com/video/76979871');
  assert.equal(toEmbedUrl('https://loom.com/share/0123456789abcdef0123456789abcdef'), 'https://www.loom.com/embed/0123456789abcdef0123456789abcdef');
  assert.equal(toEmbedUrl('https://www.loom.com/share/0123456789abcdef0123456789abcdef?sid=1'), 'https://www.loom.com/embed/0123456789abcdef0123456789abcdef');
});

test('anything else stays a plain link', () => {
  for (const url of [
    '', null, undefined, 'not a url',
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ', // not https
    'https://drive.google.com/file/d/abc/view',
    'https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ"><script>', // id must match exactly
    'https://vimeo.com/channels/staffpicks',
    'https://www.loom.com/looms/videos',
  ]) assert.equal(toEmbedUrl(url), null, String(url));
});

test('isVideo trusts the stored type, then the label, then the file extension', () => {
  assert.equal(isVideo({mimeType: 'video/mp4'}), true);
  assert.equal(isVideo({mimeType: 'image/png', url: 'https://x.test/a.mp4'}), false);
  assert.equal(isVideo({presentation: 'VIDEO', objectId: 'o1'}), true);
  assert.equal(isVideo({presentation: 'VIDEO', url: 'https://youtu.be/x'}), false); // a link, not a file
  assert.equal(isVideo({url: 'https://bucket.test/proofs/p/evidence/o.mov?X-Amz-Signature=1'}), true);
  assert.equal(isVideo({url: 'https://bucket.test/a.pdf'}), false);
});

test('a video gets a box of its own shape: wide ones fill the column, upright ones fit the screen', () => {
  assert.deepEqual(videoBox(16 / 9), {aspectRatio: 16 / 9, width: '100%'});
  assert.deepEqual(videoBox(1), {aspectRatio: 1, width: '100%'});
  assert.deepEqual(videoBox(0.5625), {aspectRatio: 0.5625, width: 'min(100%, 47.81svh)'});
  for (const unknown of [undefined, null, 0, NaN]) assert.equal(videoBox(unknown), undefined);
  assert.equal(embedRatio('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 9 / 16);
  assert.equal(embedRatio('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 16 / 9);
});

test('builder, public and company ship the same video code', () => {
  const read = (app, file) => fs.readFileSync(path.join(__dirname, '../..', app, file), 'utf8');
  for (const app of ['public', 'company']) {
    assert.equal(read(app, 'lib/video.ts'), source, app + '/lib/video.ts');
    // Only the API client differs: the public site calls the API without a session.
    const player = read(app, 'components/proof-video.tsx').replace('import { publicApiClient as apiClient }', 'import { apiClient }');
    assert.equal(player, read('proof-builder', 'components/proof-video.tsx'), app + '/components/proof-video.tsx');
  }
});
