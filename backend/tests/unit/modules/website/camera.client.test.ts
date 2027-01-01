import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { ConverterUnavailableError, UnreadableFileError } from '@/modules/file/converter.client.js';
import { createCamera } from '@/modules/website/camera.client.js';

/** The start of a JPEG: enough to read its size. */
const jpeg = (width: number, height: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]).toString('base64');
const site = { url: 'https://site.test/', title: 'Site', allowsFraming: true, page: jpeg(1280, 3000), card: jpeg(1280, 800) };
let server: Server, base: string, healthy = true, status = 200, answer: unknown, received = '';
beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/health') { res.writeHead(healthy ? 200 : 500).end(); return; }
    let body = ''; for await (const chunk of req) body += chunk;
    received = `${req.method} ${req.url} ${body}`; res.writeHead(status).end(JSON.stringify(answer));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise(done => server.close(done)));
beforeEach(() => { healthy = true; status = 200; answer = site; });
const take = () => createCamera(base)('https://site.test/');

it('sends the address and reads the size from the picture itself', async () => {
  expect(await take()).toMatchObject({ url: 'https://site.test/', title: 'Site', allowsFraming: true, width: 1280, height: 3000 });
  expect(received).toBe('POST /picture {"url":"https://site.test/"}');
});
it('tells a site without a page from a camera that is not there', async () => {
  status = 422; await expect(take()).rejects.toBeInstanceOf(UnreadableFileError);
  status = 503; await expect(take()).rejects.toBeInstanceOf(ConverterUnavailableError);
  healthy = false; await expect(take()).rejects.toBeInstanceOf(ConverterUnavailableError);
});
it('refuses an answer that is not two pictures', async () => {
  for (const wrong of [{ ...site, page: Buffer.from('<svg>').toString('base64') }, { ...site, card: undefined }, { ...site, allowsFraming: 'yes' }, null]) { answer = wrong; await expect(take()).rejects.toThrow(); }
});
