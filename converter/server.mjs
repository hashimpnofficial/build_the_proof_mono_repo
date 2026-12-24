// POST /convert?type=pdf|docx|pptx|xlsx with the file as the body.
//   200 {pageCount, pages: [base64 JPEG]}  the first MAX_PAGES pages; pageCount counts them all
//   422 the file is damaged, locked with a password or empty: trying again will not help
//   503 busy with another file; 500 or 504 it failed this time or took too long
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TYPES = ['pdf', 'docx', 'pptx', 'xlsx'];
const MAX_PAGES = 30;
const MAX_BYTES = 26 * 1024 * 1024; // The API accepts 25 MB files.
const LONG_SIDE = 1800; // Pixels. Limiting the long side keeps a very tall page from filling the memory.
const TIME_LIMIT_MS = Number(process.env.TIME_LIMIT_MS ?? 120_000);

class Failure extends Error {
  constructor(status, reason) { super(reason); this.status = status; }
}

/** Runs one program. At the deadline it stops the program and everything the program started. */
function run(command, args, deadline, dir) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: dir, detached: true, env: { PATH: process.env.PATH, HOME: dir, LANG: 'C.UTF-8' }, stdio: ['ignore', 'pipe', 'ignore'] });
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
  const send = (status, body) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const url = new URL(request.url, 'http://converter');
  if (request.method === 'GET' && url.pathname === '/health') return send(200, { status: 'ok' });
  const type = url.searchParams.get('type');
  if (request.method !== 'POST' || url.pathname !== '/convert' || !TYPES.includes(type)) return send(404, { error: 'NOT_FOUND' });
  if (busy) return send(503, { error: 'BUSY' });
  busy = true;
  const started = Date.now();
  let dir, answer;
  try {
    const body = await readBody(request);
    dir = await mkdtemp(join(tmpdir(), 'document-'));
    const result = await convert(type, body, dir);
    console.log(JSON.stringify({ type, bytes: body.length, pageCount: result.pageCount, ms: Date.now() - started }));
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
