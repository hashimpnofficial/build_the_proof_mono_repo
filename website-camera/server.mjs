// POST /picture {"url": "https://…"}
//   200 {url, title, allowsFraming, width, height, page, card}  url: where it ended up; page: the whole page; card: its top; both base64 JPEG
//   422 the site answered with an error, is not a web page or cannot be reached
//   503 busy with another site; 500 or 504 it failed this time or took too long
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { allowsFraming } from './framing.mjs';

const PROXY = process.env.PROXY_URL ?? 'http://website-proxy:3128';
const SCREEN = { width: 1280, height: 800 };
const MAX_HEIGHT = 8000; // Pixels. A page that never ends is cut here.
const LOAD_MS = 25_000;
const TIME_LIMIT_MS = Number(process.env.TIME_LIMIT_MS ?? 60_000);

class Failure extends Error {
  constructor(status, reason) { super(reason); this.status = status; }
}
const pause = ms => new Promise(done => setTimeout(done, ms));

async function take(browser, url) {
  const context = await browser.newContext({ viewport: SCREEN, reducedMotion: 'reduce', acceptDownloads: false, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('dialog', dialog => dialog.dismiss().catch(() => {}));
  const answer = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: LOAD_MS }).catch(error => {
    throw new Failure(error.name === 'TimeoutError' ? 504 : 422, error.name === 'TimeoutError' ? 'TOO_SLOW' : 'UNREACHABLE');
  });
  if (!answer?.ok() || !/html/i.test(answer.headers()['content-type'] ?? '')) throw new Failure(422, 'NOT_A_PAGE');
  // Some sites never finish loading; what is there by then is enough.
  await page.waitForLoadState('load', { timeout: LOAD_MS }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  const tall = () => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0));
  // Down the page and back, so that pictures which wait to be seen are loaded.
  for (let y = 0; y < Math.min(await tall(), MAX_HEIGHT); y += SCREEN.height) { await page.evaluate(top => window.scrollTo(0, top), y); await pause(150); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause(500);
  const card = await page.screenshot({ type: 'jpeg', quality: 80 });
  const height = Math.max(SCREEN.height, Math.min(await tall(), MAX_HEIGHT));
  const whole = await page.screenshot({ type: 'jpeg', quality: 75, fullPage: true, clip: { x: 0, y: 0, width: SCREEN.width, height } });
  // The headers as sent: one site can send the same header twice.
  return { url: page.url(), title: (await page.title()).trim().slice(0, 200), allowsFraming: allowsFraming(await answer.headersArray()), width: SCREEN.width, height, page: whole.toString('base64'), card: card.toString('base64') };
}

/** A new browser for every site, so nothing of one is left for the next. */
async function picture(url) {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    proxy: { server: PROXY, bypass: '<-loopback>' },
    // The container is the sandbox: Chromium's own needs rights that the container does not get.
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
  });
  let timer;
  try {
    return await Promise.race([take(browser, url), new Promise((_, reject) => { timer = setTimeout(() => reject(new Failure(504, 'TOO_SLOW')), TIME_LIMIT_MS); })]);
  } finally {
    clearTimeout(timer);
    await browser.close().catch(() => {});
  }
}

async function readUrl(request) {
  let text = '';
  for await (const chunk of request) { text += chunk; if (text.length > 5_000) throw new Failure(413, 'TOO_LARGE'); }
  try {
    const url = new URL(JSON.parse(text).url);
    if (/^https?:$/.test(url.protocol)) return url.href;
  } catch { /* Answered below. */ }
  throw new Failure(400, 'BAD_ADDRESS');
}

let busy = false;
const server = createServer(async (request, response) => {
  const send = (status, body) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  if (request.method === 'GET' && request.url === '/health') return send(200, { status: 'ok' });
  if (request.method !== 'POST' || request.url !== '/picture') return send(404, { error: 'NOT_FOUND' });
  if (busy) return send(503, { error: 'BUSY' });
  busy = true;
  const started = Date.now();
  let answer;
  try {
    const result = await picture(await readUrl(request));
    console.log(JSON.stringify({ height: result.height, bytes: result.page.length, ms: Date.now() - started }));
    answer = [200, result];
  } catch (error) {
    console.error(JSON.stringify({ error: String(error.message).slice(0, 300), ms: Date.now() - started }));
    answer = [error.status ?? 500, { error: error.status ? error.message : 'FAILED' }];
  } finally {
    busy = false;
  }
  send(...answer);
});
server.listen(8080);
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
