import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createLocalDriver } from '@/lib/storage/local.driver.js';
import { createLocalStorageRoutes } from '@/lib/storage/local-storage.routes.js';
import type { StorageService } from '@/lib/storage/storage.service.js';

const SECRET = 'a'.repeat(32);
let rootDir: string;
let app: express.Express;
let driver: StorageService;
let baseUrl: string;

beforeAll(async () => {
  rootDir = await mkdtemp(path.join(tmpdir(), 'storage-test-'));

  app = express();
  app.use('/__local-storage', createLocalStorageRoutes({ rootDir, secret: SECRET }));

  // Resolve driver-issued URLs against this in-process app instead of a real
  // listening port: replace the origin with supertest's base and dispatch directly.
  baseUrl = 'http://local-storage.test';
  driver = createLocalDriver({ rootDir, baseUrl, secret: SECRET });
});

afterAll(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

afterEach(async () => {
  // Nothing to reset between tests: each test uses a fresh random key.
});

function stripOrigin(url: string): string {
  return url.replace(baseUrl, '');
}

describe('createLocalDriver + createLocalStorageRoutes — same client flow as S3', () => {
  it('a client can PUT to the presigned URL and the bytes land on disk', async () => {
    const key = `test/${randomUUID()}.txt`;
    const presigned = await driver.createPresignedUpload({
      objectId: 'obj-1',
      key,
      mimeType: 'text/plain',
      maxBytes: 1000,
    });

    const res = await request(app)
      .put(stripOrigin(presigned.uploadUrl))
      .set('Content-Type', 'text/plain')
      .send('hello from local storage');
    expect(res.status).toBe(200);

    const head = await driver.head(key);
    expect(head).not.toBeNull();
    expect(head?.contentLength).toBe(Buffer.from('hello from local storage').length);
    expect(head?.contentType).toBe('text/plain');
  });

  it('head() returns null for a key that was never uploaded', async () => {
    expect(await driver.head(`test/${randomUUID()}-never.txt`)).toBeNull();
  });

  it('readRange() returns exactly the first N bytes', async () => {
    const key = `test/${randomUUID()}.bin`;
    const presigned = await driver.createPresignedUpload({
      objectId: 'obj-2',
      key,
      mimeType: 'application/octet-stream',
      maxBytes: 1000,
    });
    await request(app)
      .put(stripOrigin(presigned.uploadUrl))
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('0123456789abcdef'));

    const range = await driver.readRange(key, 5);
    expect(range.toString()).toBe('01234');
  });

  it('a signed read URL serves the uploaded bytes with the stored content type', async () => {
    const key = `test/${randomUUID()}.txt`;
    const presigned = await driver.createPresignedUpload({
      objectId: 'obj-3',
      key,
      mimeType: 'text/plain',
      maxBytes: 1000,
    });
    await request(app).put(stripOrigin(presigned.uploadUrl)).set('Content-Type', 'text/plain').send('readable');

    const readUrl = await driver.createSignedReadUrl(key);
    const res = await request(app).get(stripOrigin(readUrl));
    expect(res.status).toBe(200);
    expect(res.text).toBe('readable');
    expect(res.headers['content-type']).toContain('text/plain');
  });

  it('rejects a PUT with an invalid signature', async () => {
    const res = await request(app)
      .put('/__local-storage/test/hacked.txt?exp=9999999999&sig=not-a-real-signature')
      .set('Content-Type', 'text/plain')
      .send('should not be written');
    expect(res.status).toBe(403);
  });

  it('rejects a GET with an expired signature', async () => {
    const key = `test/${randomUUID()}.txt`;
    const presigned = await driver.createPresignedUpload({
      objectId: 'obj-4',
      key,
      mimeType: 'text/plain',
      maxBytes: 1000,
      expiresInSeconds: -10, // already expired
    });
    const res = await request(app).get(stripOrigin(presigned.uploadUrl));
    expect(res.status).toBe(403);
  });

  it('delete() removes the file', async () => {
    const key = `test/${randomUUID()}.txt`;
    const presigned = await driver.createPresignedUpload({
      objectId: 'obj-5',
      key,
      mimeType: 'text/plain',
      maxBytes: 1000,
    });
    await request(app).put(stripOrigin(presigned.uploadUrl)).set('Content-Type', 'text/plain').send('bye');
    expect(await driver.head(key)).not.toBeNull();

    await driver.delete(key);
    expect(await driver.head(key)).toBeNull();
  });

  it('write() stores a file with its type, and read() gives it back', async () => {
    const key = `test/${randomUUID()}.pdf.pages/1.jpg`;
    await driver.write(key, Buffer.from('page'), 'image/jpeg');
    expect((await driver.read(key)).toString()).toBe('page');
    const res = await request(app).get(stripOrigin(await driver.createSignedReadUrl(key)));
    expect(res.headers['content-type']).toContain('image/jpeg');
  });

  it('deletePrefix() removes every file under the prefix and nothing else', async () => {
    const prefix = `test/prefix-${randomUUID()}/`;
    const keyA = `${prefix}a.txt`;
    const unrelatedKey = `test/${randomUUID()}-unrelated.txt`;

    for (const key of [keyA, unrelatedKey]) {
      const presigned = await driver.createPresignedUpload({
        objectId: key,
        key,
        mimeType: 'text/plain',
        maxBytes: 1000,
      });
      await request(app).put(stripOrigin(presigned.uploadUrl)).set('Content-Type', 'text/plain').send('x');
    }

    await driver.deletePrefix(prefix);

    expect(await driver.head(keyA)).toBeNull();
    expect(await driver.head(unrelatedKey)).not.toBeNull();
  });
});
