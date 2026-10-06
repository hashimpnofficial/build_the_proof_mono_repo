import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateRefreshToken, hashRefreshToken } from '@/lib/refresh-token.js';

describe('generateRefreshToken', () => {
  it('produces a base64url string with no padding or URL-unsafe characters', () => {
    const token = generateRefreshToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('encodes 32 bytes of randomness', () => {
    const token = generateRefreshToken();
    expect(Buffer.from(token, 'base64url').length).toBe(32);
  });

  it('produces a different token on every call', () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(a).not.toBe(b);
  });
});

describe('hashRefreshToken', () => {
  it('matches the standard SHA-256 hex digest of the input', () => {
    const token = 'kQ8vN2xR7pL4mT9wY6zA3bC5dE1fG0hJ';
    const expected = createHash('sha256').update(token).digest('hex');
    expect(hashRefreshToken(token)).toBe(expected);
  });

  it('is deterministic: hashing the same token twice gives the same hash', () => {
    const token = generateRefreshToken();
    expect(hashRefreshToken(token)).toBe(hashRefreshToken(token));
  });

  it('produces different hashes for different tokens', () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(hashRefreshToken(a)).not.toBe(hashRefreshToken(b));
  });
});
