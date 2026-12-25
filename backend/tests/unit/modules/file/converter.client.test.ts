import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConverterUnavailableError, createConverter, UnreadableFileError } from '@/modules/file/converter.client.js';

/** The start of a JPEG: enough to read its size. */
const jpeg = (width: number, height: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]).toString('base64');
let server: Server, url: string, healthy = true, status = 200, answer: unknown, received = '';
beforeAll(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/health') { res.writeHead(healthy ? 200 : 500).end(); return; }
    let body = ''; for await (const chunk of req) body += chunk;
    received = `${req.method} ${req.url} ${body}`; res.writeHead(status).end(Buffer.isBuffer(answer) ? answer : JSON.stringify(answer));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise(done => server.close(done)));
beforeEach(() => { healthy = true; status = 200; answer = { pageCount: 2, pages: [jpeg(1800, 1013), jpeg(1273, 1800)] }; });

describe('converter client', () => {
  it('sends the file and reads the size of every page', async () => {
    const result = await createConverter(url).convert('pptx', Buffer.from('the file'));
    expect(received).toBe('POST /convert?type=pptx the file');
    expect(result.pageCount).toBe(2); expect(result.pages.map(p => [p.width, p.height])).toEqual([[1800, 1013], [1273, 1800]]);
  });
  it('keeps 30 pages at most', async () => {
    answer = { pageCount: 90, pages: Array.from({ length: 40 }, () => jpeg(10, 10)) };
    expect((await createConverter(url).convert('pdf', Buffer.from('x'))).pages).toHaveLength(30);
  });
  it('tells an unreadable file from a converter that is not there', async () => {
    status = 422; await expect(createConverter(url).convert('pdf', Buffer.from('x'))).rejects.toBeInstanceOf(UnreadableFileError);
    status = 503; await expect(createConverter(url).convert('pdf', Buffer.from('x'))).rejects.toBeInstanceOf(ConverterUnavailableError);
    healthy = false; await expect(createConverter(url).convert('pdf', Buffer.from('x'))).rejects.toBeInstanceOf(ConverterUnavailableError);
    await expect(createConverter('http://127.0.0.1:9').convert('pdf', Buffer.from('x'))).rejects.toBeInstanceOf(ConverterUnavailableError);
  });
  it('gets a card picture, and waits for a converter that cannot make one yet', async () => {
    const webp = Buffer.concat([Buffer.from('RIFF\x16\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0', 'latin1'), Buffer.from([0xaf, 4, 0, 0x57, 2, 0])]);
    answer = webp;
    expect(await createConverter(url).card('mov', Buffer.from('the video'))).toEqual(webp); expect(received).toBe('POST /card?type=mov the video');
    answer = Buffer.from(jpeg(9, 9), 'base64'); await expect(createConverter(url).card('png', Buffer.from('x'))).rejects.toThrow('not a card picture');
    status = 404; await expect(createConverter(url).card('png', Buffer.from('x'))).rejects.toBeInstanceOf(ConverterUnavailableError);
  });
  it('does not accept an answer that is not made of pages', async () => {
    for (const bad of [{}, { pageCount: 1, pages: [] }, { pageCount: 'x', pages: [jpeg(1, 1)] }, { pageCount: 1, pages: [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>').toString('base64')] }]) {
      answer = bad; await expect(createConverter(url).convert('pdf', Buffer.from('x'))).rejects.toThrow();
    }
  });
});
