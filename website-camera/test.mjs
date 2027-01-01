// node test.mjs <camera with test pages> <camera with the real proxy> <proxy>: run by test.sh.
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { allowsFraming } from '/app/framing.mjs';

const [camera, liveCamera, proxy] = process.argv.slice(2);
const check = async (name, work) => { await work(); console.log('ok   ', name); };
const ask = async (base, url) => { const answer = await fetch(base + '/picture', { method: 'POST', body: JSON.stringify({ url }) }); return { status: answer.status, ...(await answer.json()) }; };
const isJpeg = text => Buffer.from(text, 'base64').subarray(0, 3).toString('hex') === 'ffd8ff';
for (const url of [camera, liveCamera, proxy]) for (let n = 0; n < 60 && !(await fetch(url + '/health').then(r => r.ok, () => false)); n++) await new Promise(done => setTimeout(done, 500));

await check('reads the framing headers', () => {
  const framing = (...pairs) => allowsFraming(pairs.map(([name, value]) => ({ name, value })));
  const csp = value => ['Content-Security-Policy', value];
  assert.equal(framing(), true);
  assert.equal(framing(['x-frame-options', 'SAMEORIGIN']), false);
  assert.equal(framing(csp("default-src 'self'")), true);
  assert.equal(framing(csp("default-src 'self'; frame-ancestors 'none'")), false);
  assert.equal(framing(csp('frame-ancestors https://partner.example')), false);
  assert.equal(framing(csp('frame-ancestors *')), true);
  assert.equal(framing(csp('frame-ancestors *'), csp("frame-ancestors 'self'")), false);
});
await check('takes the whole page and its top', async () => {
  const site = await ask(camera, 'http://plain.test/');
  assert.equal(site.status, 200); assert.equal(site.title, 'A test site'); assert.equal(site.allowsFraming, true);
  assert.equal(site.width, 1280); assert.ok(site.height > 3000 && site.height < 3200, String(site.height));
  assert.ok(isJpeg(site.page) && isJpeg(site.card));
});
await check('cuts a page that is too tall', async () => assert.equal((await ask(camera, 'http://endless.test/')).height, 8000));
await check('says when a site refuses to be framed', async () => assert.equal((await ask(camera, 'http://deny.test/')).allowsFraming, false));
await check('is not stopped by an alert', async () => assert.equal((await ask(camera, 'http://alert.test/')).title, 'Alert'));
await check('refuses an error page, a file and an unknown site', async () => {
  for (const host of ['missing.test', 'file.test', 'unknown.test']) assert.equal((await ask(camera, `http://${host}/`)).status, 422, host);
  assert.equal((await ask(camera, 'file:///etc/passwd')).status, 400);
});
await check('gives up on a site that never answers, then works again', async () => {
  assert.equal((await ask(camera, 'http://slow.test/')).status, 504);
  assert.equal((await ask(camera, 'http://plain.test/')).status, 200);
});

const { hostname, port } = new URL(proxy);
const through = target => new Promise((resolve, reject) => request({ host: hostname, port, method: 'CONNECT', path: target }).on('connect', (answer, socket) => { socket.destroy(); resolve(answer.statusCode); }).on('error', reject).end());
await check('the proxy refuses everything that is not public', async () => {
  // The camera's own name stands for any name that points to a private address.
  const own = new URL(camera).hostname;
  for (const target of ['169.254.169.254:443', '169.254.169.254:80', '127.0.0.1:443', '2130706433:443', '0x7f.1:443', 'localhost:443', '10.0.0.5:443', '172.17.0.1:443', '192.168.1.1:443', '100.64.0.1:443', `${own}:443`, '[::1]:443', 'example.com:22', 'example.com:5432'])
    assert.equal(await through(target), 403, target);
  const plain = await new Promise((resolve, reject) => request({ host: hostname, port, path: 'http://169.254.169.254/latest/meta-data/' }, answer => { answer.resume(); resolve(answer.statusCode); }).on('error', reject).end());
  assert.equal(plain, 403);
});
await check('a page cannot send the camera to a private address', async () => {
  for (const url of ['http://169.254.169.254/latest/meta-data/', 'http://localhost:8080/health', `${camera}/health`]) assert.equal((await ask(liveCamera, url)).status, 422, url);
});
await check('a real site works through the real proxy', async () => {
  const site = await ask(liveCamera, 'https://example.com/');
  assert.equal(site.status, 200); assert.equal(site.title, 'Example Domain'); assert.equal(site.allowsFraming, true);
});
