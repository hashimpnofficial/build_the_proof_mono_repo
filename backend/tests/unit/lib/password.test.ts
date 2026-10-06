import { describe, expect, it } from 'vitest';
import { hashPassword, isCommonPassword, verifyPassword } from '@/lib/password.js';

describe('hashPassword / verifyPassword', () => {
  it('produces an argon2id-tagged hash that verifies the original password', async () => {
    const hash = await hashPassword('correct-horse-battery-staple');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(verifyPassword(hash, 'correct-horse-battery-staple')).resolves.toBe(true);
  });

  it('rejects an incorrect password against a valid hash', async () => {
    const hash = await hashPassword('correct-horse-battery-staple');
    await expect(verifyPassword(hash, 'wrong-password-entirely')).resolves.toBe(false);
  });

  it('salts each hash differently for the same input password', async () => {
    const [hashA, hashB] = await Promise.all([
      hashPassword('same-password-twice'),
      hashPassword('same-password-twice'),
    ]);
    expect(hashA).not.toBe(hashB);
  });
});

describe('isCommonPassword', () => {
  it.each(['password', '123456', 'letmein', 'PASSWORD'])('flags "%s" as common', (pw) => {
    expect(isCommonPassword(pw)).toBe(true);
  });

  it('does not flag a long unique passphrase as common', () => {
    expect(isCommonPassword('correct-horse-battery-staple-9f1c8b2e')).toBe(false);
  });

  it('matches case-insensitively', () => {
    expect(isCommonPassword('QwErTy')).toBe(true);
  });
});
