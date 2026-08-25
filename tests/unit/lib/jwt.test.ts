import { describe, expect, it } from 'vitest';
import { signAccessToken, verifyAccessToken } from '@/lib/jwt.js';

const SECRET = 'a'.repeat(32);
const OTHER_SECRET = 'b'.repeat(32);

describe('signAccessToken / verifyAccessToken', () => {
  it('round-trips sub, role and tv, and stamps iat/exp', () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 3 }, SECRET, 15 * 60);
    const claims = verifyAccessToken(token, SECRET);

    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe('user-1');
    expect(claims?.role).toBe('BUILDER');
    expect(claims?.tv).toBe(3);
    expect(typeof claims?.iat).toBe('number');
    expect(typeof claims?.exp).toBe('number');
    expect(claims!.exp - claims!.iat).toBe(15 * 60);
  });

  it('returns null when verified with the wrong secret', () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 15 * 60);
    expect(verifyAccessToken(token, OTHER_SECRET)).toBeNull();
  });

  it('returns null for an expired token', () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, -1);
    expect(verifyAccessToken(token, SECRET)).toBeNull();
  });

  it('returns null for a malformed token string', () => {
    expect(verifyAccessToken('not-a-jwt-at-all', SECRET)).toBeNull();
  });

  it('never throws, even on garbage input', () => {
    expect(() => verifyAccessToken('', SECRET)).not.toThrow();
  });
});
