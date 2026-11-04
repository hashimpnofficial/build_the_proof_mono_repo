import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { MinioContainer, type StartedMinioContainer } from '@testcontainers/minio';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createS3Driver } from '@/lib/storage/s3.driver.js';
import type { StorageService } from '@/lib/storage/storage.service.js';

let container: StartedMinioContainer;
let driver: StorageService;
const BUCKET = 'test-bucket';

beforeAll(async () => {
  container = await new MinioContainer().start();
  const endpoint = `http://${container.getHost()}:${container.getPort()}`;

  const setupClient = new S3Client({
    endpoint,
    region: 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: container.getUsername(), secretAccessKey: container.getPassword() },
  });
  await setupClient.send(new CreateBucketCommand({ Bucket: BUCKET }));

  driver = createS3Driver({
    endpoint,
    region: 'us-east-1',
    bucket: BUCKET,
    accessKeyId: container.getUsername(),
    secretAccessKey: container.getPassword(),
    forcePathStyle: true,
  });
}, 120_000);

afterAll(async () => {
  await container.stop();
});

async function putDirectly(key: string, body: Buffer, contentType: string): Promise<void> {
  const presigned = await driver.createPresignedUpload({
    objectId: 'irrelevant-for-this-helper',
    key,
    mimeType: contentType,
    maxBytes: body.length + 1,
  });
  const res = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: presigned.requiredHeaders,
    body,
  });
  if (!res.ok) throw new Error(`PUT failed: ${res.status} ${await res.text()}`);
}

describe('createS3Driver — the real S3 path via MinIO, not a mock', () => {
  it('createPresignedUpload returns a URL a client can actually PUT bytes to', async () => {
    const key = `test/${crypto.randomUUID()}.txt`;
    const body = Buffer.from('hello from the presigned upload test');

    await putDirectly(key, body, 'text/plain');

    const head = await driver.head(key);
    expect(head).not.toBeNull();
    expect(head?.contentLength).toBe(body.length);
  });

  it('a declared size is signed into the URL: that exact size uploads, any other size is refused (BTP-QA-048)', async () => {
    const declared = Buffer.from('exactly twenty bytes');
    const ok = await driver.createPresignedUpload({
      objectId: 'size-ok', key: `test/${crypto.randomUUID()}.txt`, mimeType: 'text/plain', maxBytes: 1000, sizeBytes: declared.length,
    });
    const accepted = await fetch(ok.uploadUrl, { method: 'PUT', headers: ok.requiredHeaders, body: declared });
    expect(accepted.ok).toBe(true);

    const tooBig = await driver.createPresignedUpload({
      objectId: 'size-big', key: `test/${crypto.randomUUID()}.txt`, mimeType: 'text/plain', maxBytes: 1000, sizeBytes: declared.length,
    });
    const refused = await fetch(tooBig.uploadUrl, { method: 'PUT', headers: tooBig.requiredHeaders, body: Buffer.alloc(declared.length * 50, 1) });
    expect(refused.ok).toBe(false);
    expect(await driver.head(tooBig.key)).toBeNull();
  });

  it('head() returns null for an object that was never uploaded', async () => {
    const head = await driver.head(`test/${crypto.randomUUID()}-never-uploaded.txt`);
    expect(head).toBeNull();
  });

  it('readRange() returns exactly the first N bytes', async () => {
    const key = `test/${crypto.randomUUID()}.bin`;
    const body = Buffer.from('0123456789abcdefghij');
    await putDirectly(key, body, 'application/octet-stream');

    const range = await driver.readRange(key, 5);
    expect(range.toString()).toBe('01234');
  });

  it('createSignedReadUrl produces a URL that actually serves the uploaded bytes', async () => {
    const key = `test/${crypto.randomUUID()}.txt`;
    const body = Buffer.from('readable via signed url');
    await putDirectly(key, body, 'text/plain');

    const readUrl = await driver.createSignedReadUrl(key);
    const res = await fetch(readUrl);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('readable via signed url');
  });

  it('delete() removes the object', async () => {
    const key = `test/${crypto.randomUUID()}.txt`;
    await putDirectly(key, Buffer.from('to be deleted'), 'text/plain');
    expect(await driver.head(key)).not.toBeNull();

    await driver.delete(key);
    expect(await driver.head(key)).toBeNull();
  });

  it('deletePrefix() removes every object under the prefix and nothing else', async () => {
    const prefix = `test/prefix-${crypto.randomUUID()}/`;
    const keyA = `${prefix}a.txt`;
    const keyB = `${prefix}sub/b.txt`;
    const unrelatedKey = `test/${crypto.randomUUID()}-unrelated.txt`;

    await putDirectly(keyA, Buffer.from('a'), 'text/plain');
    await putDirectly(keyB, Buffer.from('b'), 'text/plain');
    await putDirectly(unrelatedKey, Buffer.from('u'), 'text/plain');

    await driver.deletePrefix(prefix);

    expect(await driver.head(keyA)).toBeNull();
    expect(await driver.head(keyB)).toBeNull();
    expect(await driver.head(unrelatedKey)).not.toBeNull();
  });

  it('requiredHeaders echoes the declared mimeType for the client to send on the PUT', async () => {
    const presigned = await driver.createPresignedUpload({
      objectId: 'x',
      key: `test/${crypto.randomUUID()}.txt`,
      mimeType: 'text/plain',
      maxBytes: 1000,
    });
    expect(presigned.requiredHeaders).toEqual({ 'Content-Type': 'text/plain' });
  });
});

describe('key isolation (supports AC-6 at the storage layer)', () => {
  beforeEach(() => {
    // no-op: each test below uses fresh random keys, so no cleanup is required.
  });

  it('two distinct keys never collide, even with identical content', async () => {
    const keyA = `test/${crypto.randomUUID()}-report.pdf`;
    const keyB = `test/${crypto.randomUUID()}-report.pdf`;
    const body = Buffer.from('%PDF-1.4 fake pdf content');

    await putDirectly(keyA, body, 'application/pdf');
    await putDirectly(keyB, body, 'application/pdf');

    const headA = await driver.head(keyA);
    const headB = await driver.head(keyB);
    expect(headA).not.toBeNull();
    expect(headB).not.toBeNull();

    await driver.delete(keyA);
    expect(await driver.head(keyA)).toBeNull();
    expect(await driver.head(keyB)).not.toBeNull(); // deleting one never touches the other
  });
});
