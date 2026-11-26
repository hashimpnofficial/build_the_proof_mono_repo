import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv, parseEnv } from '@/config/env.js';

function validEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    ...overrides,
  } as NodeJS.ProcessEnv;
}

describe('parseEnv', () => {
  it('succeeds with a fully valid environment and applies documented defaults', () => {
    const result = parseEnv(validEnv());
    expect(result.success).toBe(true);
    if (!result.success) throw new Error('expected success');
    expect(result.data.NODE_ENV).toBe('development');
    expect(result.data.PORT).toBe(4000);
    expect(result.data.ACCESS_TOKEN_TTL).toBe('15m');
    expect(result.data.REFRESH_TOKEN_TTL).toBe('30d');
    expect(result.data.STORAGE_DRIVER).toBe('local');
    expect(result.data.S3_FORCE_PATH_STYLE).toBe(false);
    expect(result.data.LOG_LEVEL).toBe('info');
    expect(result.data.RATE_LIMIT_WINDOW_MS).toBe(60000);
    expect(result.data.RATE_LIMIT_MAX).toBe(300);
    expect(result.data.CORS_ORIGINS).toEqual([]);
  });

  it('coerces PORT, S3_FORCE_PATH_STYLE and rate limit numbers from strings', () => {
    const result = parseEnv(validEnv({
      PORT: '5000',
      S3_FORCE_PATH_STYLE: 'true',
      RATE_LIMIT_WINDOW_MS: '30000',
      RATE_LIMIT_MAX: '100',
      CORS_ORIGINS: 'https://a.com, https://b.com',
    }));
    expect(result.success).toBe(true);
    if (!result.success) throw new Error('expected success');
    expect(result.data.PORT).toBe(5000);
    expect(result.data.S3_FORCE_PATH_STYLE).toBe(true);
    expect(result.data.RATE_LIMIT_WINDOW_MS).toBe(30000);
    expect(result.data.RATE_LIMIT_MAX).toBe(100);
    expect(result.data.CORS_ORIGINS).toEqual(['https://a.com', 'https://b.com']);
  });

  it('fails and names DATABASE_URL when it is missing', () => {
    const { DATABASE_URL, ...rest } = validEnv();
    const result = parseEnv(rest);
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('DATABASE_URL');
  });

  it('fails and names JWT_ACCESS_SECRET when shorter than 32 characters', () => {
    const result = parseEnv(validEnv({ JWT_ACCESS_SECRET: 'too-short' }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('JWT_ACCESS_SECRET');
  });

  it('fails and names JWT_REFRESH_SECRET when shorter than 32 characters', () => {
    const result = parseEnv(validEnv({ JWT_REFRESH_SECRET: 'too-short' }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('JWT_REFRESH_SECRET');
  });

  it('fails when JWT_REFRESH_SECRET equals JWT_ACCESS_SECRET', () => {
    const secret = 'c'.repeat(32);
    const result = parseEnv(validEnv({ JWT_ACCESS_SECRET: secret, JWT_REFRESH_SECRET: secret }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('JWT_REFRESH_SECRET');
    expect(result.error.toLowerCase()).toContain('differ');
  });

  it('fails and names NODE_ENV when set to an unrecognized value', () => {
    const result = parseEnv(validEnv({ NODE_ENV: 'staging' }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('NODE_ENV');
  });

  it('reports every missing/invalid variable in one pass, not just the first', () => {
    const result = parseEnv({ JWT_ACCESS_SECRET: 'short' } as NodeJS.ProcessEnv);
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('DATABASE_URL');
    expect(result.error).toContain('JWT_ACCESS_SECRET');
    expect(result.error).toContain('JWT_REFRESH_SECRET');
  });

  it('defaults STORAGE_SIGNED_URL_TTL to 3600 and STORAGE_PRIVATE_URL_TTL to 300', () => {
    const result = parseEnv(validEnv());
    expect(result.success).toBe(true);
    if (!result.success) throw new Error('expected success');
    expect(result.data.STORAGE_SIGNED_URL_TTL).toBe(3600);
    expect(result.data.STORAGE_PRIVATE_URL_TTL).toBe(300);
  });

  it('fails when STORAGE_DRIVER=local and NODE_ENV=production', () => {
    const result = parseEnv(validEnv({ STORAGE_DRIVER: 'local', NODE_ENV: 'production' }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('STORAGE_DRIVER');
  });

  it('refuses the built-in development CONTACT_EMAIL in production (BTP-QA-025)', () => {
    const prod = { NODE_ENV: 'production', SMTP_HOST: 'smtp.provider.test', SMTP_FROM: 'Build Proof <no-reply@buildtheproof.in>' };
    const unset = parseEnv(validEnv(prod));
    expect(unset.success).toBe(false);
    if (unset.success) throw new Error('expected failure');
    expect(unset.error).toContain('CONTACT_EMAIL');

    const real = parseEnv(validEnv({ ...prod, CONTACT_EMAIL: 'contact@buildtheproof.in' }));
    if (!real.success) expect(real.error).not.toContain('CONTACT_EMAIL');
  });

  it('allows the default CONTACT_EMAIL outside production', () => {
    const result = parseEnv(validEnv({ NODE_ENV: 'development' }));
    expect(result.success).toBe(true);
  });

  it('succeeds with STORAGE_DRIVER=local outside production', () => {
    const result = parseEnv(validEnv({ STORAGE_DRIVER: 'local', NODE_ENV: 'development' }));
    expect(result.success).toBe(true);
  });

  it('fails when STORAGE_DRIVER=s3 and storage configuration is missing', () => {
    const result = parseEnv(validEnv({ STORAGE_DRIVER: 's3' }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('S3_ENDPOINT');
    expect(result.error).toContain('S3_REGION');
    expect(result.error).toContain('S3_BUCKET');
  });

  it('accepts S3 configuration without static keys for the AWS credential chain', () => {
    expect(parseEnv(validEnv({ STORAGE_DRIVER: 's3', S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
      S3_REGION: 'ap-south-1', S3_BUCKET: 'buildtheproof-test', S3_ACCESS_KEY_ID: '', S3_SECRET_ACCESS_KEY: '' })).success).toBe(true);
  });

  it.each([{ S3_ACCESS_KEY_ID: 'key' }, { S3_SECRET_ACCESS_KEY: 'secret' }])('rejects incomplete explicit credentials: %o', keys => {
    const result = parseEnv(validEnv({ STORAGE_DRIVER: 's3', S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
      S3_REGION: 'ap-south-1', S3_BUCKET: 'buildtheproof-test', ...keys }));
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected failure');
    expect(result.error).toContain('supplied together');
  });

  it('rejects a session token without explicit S3 credentials', () => {
    expect(parseEnv(validEnv({ STORAGE_DRIVER: 's3', S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
      S3_REGION: 'ap-south-1', S3_BUCKET: 'buildtheproof-test', S3_SESSION_TOKEN: 'token' })).success).toBe(false);
  });

  it('succeeds with STORAGE_DRIVER=s3 when all S3 credentials are present', () => {
    const result = parseEnv(
      validEnv({
        STORAGE_DRIVER: 's3',
        S3_ENDPOINT: 'https://s3.amazonaws.com',
        S3_REGION: 'ap-south-1',
        S3_BUCKET: 'build-the-proof',
        S3_ACCESS_KEY_ID: 'key',
        S3_SECRET_ACCESS_KEY: 'secret',
      }),
    );
    expect(result.success).toBe(true);
  });
});

describe('loadEnv', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the parsed config when the environment is valid', () => {
    const env = loadEnv(validEnv());
    expect(env.DATABASE_URL).toBe('postgresql://user:pass@localhost:5432/db');
  });

  it('exits non-zero and writes a message naming the missing variable, without returning', () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit called');
    });
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    const { DATABASE_URL, ...rest } = validEnv();
    expect(() => loadEnv(rest)).toThrow('process.exit called');

    expect(exitSpy).toHaveBeenCalledWith(1);
    const written = stderrSpy.mock.calls.map((call) => String(call[0])).join('');
    expect(written).toContain('DATABASE_URL');
  });
});
