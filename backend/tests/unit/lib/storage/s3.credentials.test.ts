import { afterEach, describe, expect, it, vi } from 'vitest';
import { createS3Driver } from '@/lib/storage/s3.driver.js';

const config = { endpoint: 'https://s3.ap-south-1.amazonaws.com', region: 'ap-south-1', bucket: 'test-bucket', forcePathStyle: false };
afterEach(() => vi.unstubAllEnvs());

describe('S3 credential sources', () => {
  it('signs with temporary credentials from the default chain without explicit keys', async () => {
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'CHAIN_TEST_KEY');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'chain-test-secret');
    vi.stubEnv('AWS_SESSION_TOKEN', 'chain-session-token');
    const url = new URL(await createS3Driver(config).createSignedReadUrl('test/file.txt'));
    expect(url.searchParams.get('X-Amz-Credential')).toContain('CHAIN_TEST_KEY/');
    expect(url.searchParams.get('X-Amz-Security-Token')).toBe('chain-session-token');
  });

  it('uses explicit credentials for local storage even when AWS environment keys exist', async () => {
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'CHAIN_TEST_KEY');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'chain-test-secret');
    const url = new URL(await createS3Driver({ ...config, accessKeyId: 'EXPLICIT_KEY', secretAccessKey: 'explicit-secret', sessionToken: 'explicit-token' }).createSignedReadUrl('test/file.txt'));
    expect(url.searchParams.get('X-Amz-Credential')).toContain('EXPLICIT_KEY/');
    expect(url.searchParams.get('X-Amz-Security-Token')).toBe('explicit-token');
  });

  it('rejects partial credentials before issuing storage requests', () => {
    expect(() => createS3Driver({ ...config, accessKeyId: 'incomplete' })).toThrow('supplied together');
  });
});
