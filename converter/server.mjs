// POST /convert?type=pdf|docx|pptx|xlsx with the file as the body.
//   200 {pageCount, pages: [base64 JPEG]}  the first MAX_PAGES pages; pageCount counts them all
//   422 the file is damaged, locked with a password or empty: trying again will not help
// POST /card?type=png|jpg|webp|mp4|webm|mov with the file as the body.
//   200 one small WebP picture for a card: the image itself, or a frame of the video
// Both: 503 busy with another file; 500 or 504 it failed this time or took too long
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const IMAGES = ['png', 'jpg', 'webp'], VIDEOS = ['mp4', 'webm', 'mov'];
const TYPES = { '/convert': ['pdf', 'docx', 'pptx', 'xlsx'], '/card': [...IMAGES, ...VIDEOS] };
const MAX_PAGES = 30;
const MAX_BYTES = 26 * 1024 * 1024; // The API accepts 25 MB files.
const LONG_SIDE = 1800; // Pixels. Limiting the long side keeps a very tall page from filling the memory.
const CARD_SIZE = '1200x4000>'; // Pixels, only ever smaller. The height keeps a very long screenshot in bounds.
const FRAMES_AT = [10, 30, 50, 70, 90]; // Percent of the video.
const TIME_LIMIT_MS = Number(process.env.TIME_LIMIT_MS ?? 120_000);

class Failure extends Error {
  constructor(status, reason) { super(reason); this.status = status; }
}

/** Runs one program. At the deadline it stops the program and everything the program started. */
function run(command, args, deadline, dir) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: dir, detached: true, env: { PATH: process.env.PATH, HOME: dir, LANG: 'C.UTF-8', VIPS_BLOCK_UNTRUSTED: '1' }, stdio: ['ignore', 'pipe', 'ignore'] });
    let output = '', late = false;
    const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* Already gone. */ } };
    const timer = setTimeout(() => { late = true; stop(); }, Math.max(0, deadline - Date.now()));
    child.stdout.on('data', chunk => { if (output.length < 100_000) output += chunk; });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      stop();
      if (late) reject(new Failure(504, 'TOO_SLOW'));
      else resolve({ ok: code === 0, output });
    });
  });
}

async function convert(type, body, dir) {
  const deadline = Date.now() + TIME_LIMIT_MS, source = join(dir, `document.${type}`), pdf = join(dir, 'document.pdf');
  await writeFile(source, body);
  if (type !== 'pdf') await run('soffice', [`-env:UserInstallation=file://${dir}/profile`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, source], deadline, dir);
  const info = await run('pdfinfo', [pdf], deadline, dir);
  const pageCount = Number(info.output.match(/^Pages:\s+(\d+)/m)?.[1] ?? 0);
  if (!pageCount) throw new Failure(422, 'UNREADABLE');
  await run('pdftoppm', ['-jpeg', '-jpegopt', 'quality=82', '-scale-to', String(LONG_SIDE), '-l', String(MAX_PAGES), pdf, join(dir, 'page')], deadline, dir);
  const number = name => Number(name.match(/^page-(\d+)\.jpg$/)?.[1]);
  const names = (await readdir(dir)).filter(name => number(name)).sort((a, b) => number(a) - number(b));
  if (!names.length) throw new Failure(422, 'UNREADABLE');
  return { pageCount, pages: await Promise.all(names.map(name => readFile(join(dir, name), 'base64'))) };
}

/** Turned upright, in ordinary screen colours, without the camera details. Null when the picture cannot be read. */
async function small(source, target, deadline, dir) {
  await run('vipsthumbnail', [source, '--size', CARD_SIZE, '--export-profile', 'srgb', '-o', `${target}[Q=75,strip]`], deadline, dir);
  return readFile(target).catch(() => null);
}

async function card(type, body, dir) {
  const deadline = Date.now() + TIME_LIMIT_MS, source = join(dir, `file.${type}`);
  await writeFile(source, body);
  if (IMAGES.includes(type)) {
    const picture = await small(source, join(dir, 'card.webp'), deadline, dir);
    if (!picture) throw new Failure(422, 'UNREADABLE');
    return picture;
  }
  // Many videos start or end in black. An empty frame packs into very few bytes, so the largest one shows the most.
  let best = null;
  for (const at of FRAMES_AT) {
    const frame = join(dir, `${at}.png`);
    await run('ffmpegthumbnailer', ['-i', source, '-o', frame, '-s', '0', '-c', 'png', '-t', `${at}%`], deadline, dir);
    const picture = await small(frame, join(dir, `${at}.webp`), deadline, dir);
    if (picture && (!best || picture.length > best.length)) best = picture;
  }
  if (!best) throw new Failure(422, 'UNREADABLE');
  return best;
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Failure(413, 'TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

let busy = false;
const server = createServer(async (request, response) => {
  const send = (status, body) => Buffer.isBuffer(body)
    ? response.writeHead(status, { 'Content-Type': 'image/webp' }).end(body)
    : response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const url = new URL(request.url, 'http://converter');
  if (request.method === 'GET' && url.pathname === '/health') return send(200, { status: 'ok' });
  const type = url.searchParams.get('type');
  if (request.method !== 'POST' || !TYPES[url.pathname]?.includes(type)) return send(404, { error: 'NOT_FOUND' });
  if (busy) return send(503, { error: 'BUSY' });
  busy = true;
  const started = Date.now();
  let dir, answer;
  try {
    const body = await readBody(request);
    dir = await mkdtemp(join(tmpdir(), 'document-'));
    const result = await (url.pathname === '/card' ? card : convert)(type, body, dir);
    console.log(JSON.stringify({ type, bytes: body.length, ...(Buffer.isBuffer(result) ? { card: result.length } : { pageCount: result.pageCount }), ms: Date.now() - started }));
    answer = [200, result];
  } catch (error) {
    console.error(JSON.stringify({ type, error: error.message, ms: Date.now() - started }));
    answer = [error.status ?? 500, { error: error.status ? error.message : 'FAILED' }];
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
    busy = false;
  }
  // Only now, so whoever gets this answer can send the next file straight away.
  send(...answer);
});
server.listen(8080);
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
