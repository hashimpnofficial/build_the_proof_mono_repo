import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, decryptSecret, encryptSecret, generateRecoveryCodes, generateSecret, hashRecoveryCode, otpauthUrl, totpAt, verifyTotp } from '@/lib/totp.js';

// RFC 6238 appendix B uses the ASCII secret "12345678901234567890" (SHA-1). Its 8-digit values end in the 6-digit codes below.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('totp', () => {
  it('matches the RFC 6238 SHA-1 test vectors', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    const vectors: [number, string][] = [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037']];
    for (const [seconds, code] of vectors) expect(totpAt(RFC_SECRET, seconds * 1000)).toBe(code);
  });

  it('round-trips base32 and rejects bad characters', () => {
    const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
    expect(() => base32Decode('NOT*VALID')).toThrow();
    expect(generateSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('accepts a code one step either side for clock drift but no further', () => {
    const now = 1_700_000_000_000, code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code, now)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, now + 30_000)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, now - 30_000)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, now + 90_000)).toBe(false);
    expect(verifyTotp(RFC_SECRET, code.slice(0, 5) + String((Number(code[5]) + 1) % 10), now)).toBe(false);
  });

  it('ignores spaces and rejects anything that is not six digits', () => {
    const now = 1_700_000_000_000, code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code.slice(0, 3) + ' ' + code.slice(3), now)).toBe(true);
    for (const bad of ['', '12345', '1234567', 'abcdef', '12 34 5']) expect(verifyTotp(RFC_SECRET, bad, now)).toBe(false);
  });

  it('encrypts secrets so they only decrypt with the same key', () => {
    const stored = encryptSecret(RFC_SECRET, 'server-key-one-with-enough-length');
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain(RFC_SECRET);
    expect(decryptSecret(stored, 'server-key-one-with-enough-length')).toBe(RFC_SECRET);
    expect(() => decryptSecret(stored, 'a-different-server-key-entirely-x')).toThrow();
    expect(() => decryptSecret('garbage', 'server-key-one-with-enough-length')).toThrow();
    expect(encryptSecret(RFC_SECRET, 'server-key-one-with-enough-length')).not.toBe(stored);
  });

  it('builds an authenticator URL and unique recovery codes that are stored only as hashes', () => {
    expect(otpauthUrl(RFC_SECRET, 'a+b@example.com')).toBe(`otpauth://totp/Build%20The%20Proof:a%2Bb%40example.com?secret=${RFC_SECRET}&issuer=Build%20The%20Proof&algorithm=SHA1&digits=6&period=30`);
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) expect(code).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/);
    expect(hashRecoveryCode(codes[0]!)).toBe(hashRecoveryCode(codes[0]!.toUpperCase().replace('-', ' ').trim().replace(' ', '')));
    expect(hashRecoveryCode(codes[0]!)).not.toContain(codes[0]!.replace('-', ''));
  });
});
