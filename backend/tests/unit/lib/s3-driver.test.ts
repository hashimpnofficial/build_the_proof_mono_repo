import { describe, expect, it } from 'vitest';
import { createS3Driver } from '@/lib/storage/s3.driver.js';

// Signing is local (no network), so dummy credentials are enough.
const driver = createS3Driver({
  endpoint: 'https://s3.ap-southeast-2.amazonaws.com',
  region: 'ap-southeast-2',
  bucket: 'test-bucket',
  accessKeyId: 'AKIAEXAMPLEEXAMPLE00',
  secretAccessKey: 'secret',
  forcePathStyle: false,
});

describe('S3 driver presigned upload', () => {
  it('does not sign a checksum the browser cannot send', async () => {
    const upload = await driver.createPresignedUpload({
      objectId: 'obj',
      key: 'proofs/p/evidence/obj.png',
      mimeType: 'image/png',
      maxBytes: 1024 * 1024,
      sizeBytes: 1234,
    });
    const params = new URL(upload.uploadUrl).searchParams;
    const keys = [...params.keys()].map((k) => k.toLowerCase());

    // A default CRC32 of an empty body made S3 reject every real upload.
    expect(keys.filter((k) => k.startsWith('x-amz-checksum') || k === 'x-amz-sdk-checksum-algorithm')).toEqual([]);
    // The declared size stays signed, so the bucket refuses a file of any other size.
    expect(params.get('X-Amz-SignedHeaders')).toBe('content-length;host');
    expect(upload.requiredHeaders).toEqual({ 'Content-Type': 'image/png' });
  });
});
