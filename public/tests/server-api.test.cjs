const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(fetchImpl) {
  const source = fs.readFileSync(path.join(__dirname, '../lib/server-api.ts'), 'utf8');
  const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports: {}};
  const env = {NEXT_PUBLIC_API_URL: 'https://api.example.test/api/v1', NODE_ENV: 'test'};
  new Function('exports', 'module', 'process', 'fetch', 'AbortSignal', code)(mod.exports, mod, {env}, fetchImpl, AbortSignal);
  return mod.exports;
}
const json = (status, body) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});

test('a record that exists comes back with its data', async () => {
  const api = load(async (url) => { assert.equal(url, 'https://api.example.test/api/v1/public/proofs/x'); return json(200, {data: {title: 'T'}}); });
  assert.deepEqual(await api.lookupPublic('/public/proofs/x'), {status: 'ok', data: {title: 'T'}});
});
test('only a real 404 means not-found', async () => {
  const api = load(async () => json(404, {error: {code: 'PROOF_NOT_FOUND'}}));
  assert.deepEqual(await api.lookupPublic('/public/proofs/x'), {status: 'not-found'});
});
test('a server error or a network failure is unavailable, never not-found, so a hiccup cannot 404 a real page', async () => {
  assert.deepEqual(await load(async () => json(500, {})).lookupPublic('/p'), {status: 'unavailable'});
  assert.deepEqual(await load(async () => { throw new Error('offline'); }).lookupPublic('/p'), {status: 'unavailable'});
});

test('excerpt collapses whitespace and leaves short text alone', () => {
  const {excerpt} = load(async () => json(200, {data: null}));
  assert.equal(excerpt('  Built   a\n\nthing  '), 'Built a thing');
  assert.equal(excerpt(''), undefined);
  assert.equal(excerpt(null), undefined);
});
test('excerpt cuts long text at a word boundary and stays within the limit', () => {
  const {excerpt} = load(async () => json(200, {data: null}));
  const out = excerpt('word '.repeat(100), 160);
  assert.ok(out.length <= 160, String(out.length));
  assert.ok(out.endsWith('…'));
  assert.ok(!/\s…$/.test(out));
});

test('lookupList follows the cursor across pages and asks for the API maximum of 50', async () => {
  const urls = [];
  const api = load(async (url) => {
    urls.push(url);
    return url.includes('cursor=c1')
      ? json(200, {data: [{id: 3}], meta: {hasMore: false, nextCursor: null}})
      : json(200, {data: [{id: 1}, {id: 2}], meta: {hasMore: true, nextCursor: 'c1'}});
  });
  assert.deepEqual(await api.lookupList('/public/proofs'), [{id: 1}, {id: 2}, {id: 3}]);
  assert.ok(urls[0].endsWith('/public/proofs?limit=50'), urls[0]);
  assert.ok(urls[1].endsWith('/public/proofs?limit=50&cursor=c1'), urls[1]);
});
test('lookupList is null when the first page fails, and stops at the page cap', async () => {
  assert.equal(await load(async () => json(422, {})).lookupList('/p'), null);
  let calls = 0;
  const endless = load(async () => { calls++; return json(200, {data: [{}], meta: {hasMore: true, nextCursor: 'next'}}); });
  assert.equal((await endless.lookupList('/p', 3)).length, 3);
  assert.equal(calls, 3);
});
