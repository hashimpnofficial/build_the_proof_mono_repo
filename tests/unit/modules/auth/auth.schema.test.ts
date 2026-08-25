import { describe, expect, it } from 'vitest';
import * as s from '@/modules/auth/auth.schema.js';

describe('registerBody', () => {
  const valid = {
    email: 'aisha@example.com',
    password: 'correct-horse-battery-staple',
    displayName: 'Aisha Khan',
  };

  it('accepts a valid payload and defaults role to BUILDER', () => {
    const result = s.registerBody.parse(valid);
    expect(result.role).toBe('BUILDER');
    expect(result.email).toBe('aisha@example.com');
  });

  it('accepts an explicit role of COMPANY_USER', () => {
    const result = s.registerBody.parse({ ...valid, role: 'COMPANY_USER' });
    expect(result.role).toBe('COMPANY_USER');
  });

  it.each(['ADMIN', 'MENTOR', 'PARTNER'])('rejects role "%s" — not silently downgraded', (role) => {
    expect(s.registerBody.safeParse({ ...valid, role }).success).toBe(false);
  });

  it('rejects a password under 12 characters', () => {
    expect(s.registerBody.safeParse({ ...valid, password: 'short' }).success).toBe(false);
  });

  it('rejects a displayName under 2 characters', () => {
    expect(s.registerBody.safeParse({ ...valid, displayName: 'A' }).success).toBe(false);
  });

  it('rejects a whitespace-only displayName (trim runs before length check)', () => {
    expect(s.registerBody.safeParse({ ...valid, displayName: '   ' }).success).toBe(false);
  });

  it('rejects a displayName over 120 characters', () => {
    expect(s.registerBody.safeParse({ ...valid, displayName: 'a'.repeat(121) }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(s.registerBody.safeParse({ ...valid, extra: 'nope' }).success).toBe(false);
  });

  it('rejects a malformed email', () => {
    expect(s.registerBody.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
  });
});

describe('loginBody', () => {
  it('accepts a valid payload', () => {
    expect(s.loginBody.safeParse({ email: 'a@b.com', password: 'anything' }).success).toBe(true);
  });

  it('rejects an empty password', () => {
    expect(s.loginBody.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
  });

  it('rejects an unknown key', () => {
    expect(s.loginBody.safeParse({ email: 'a@b.com', password: 'x', extra: 1 }).success).toBe(false);
  });
});

describe('refreshBody', () => {
  it('accepts a non-empty token', () => {
    expect(s.refreshBody.safeParse({ refreshToken: 'abc' }).success).toBe(true);
  });

  it('rejects an empty token', () => {
    expect(s.refreshBody.safeParse({ refreshToken: '' }).success).toBe(false);
  });
});

describe('logoutBody', () => {
  it('accepts a non-empty token', () => {
    expect(s.logoutBody.safeParse({ refreshToken: 'abc' }).success).toBe(true);
  });
});

describe('changePasswordBody', () => {
  it('accepts a valid payload', () => {
    expect(
      s.changePasswordBody.safeParse({ currentPassword: 'x', newPassword: 'a'.repeat(12) }).success,
    ).toBe(true);
  });

  it('rejects a newPassword under 12 characters', () => {
    expect(s.changePasswordBody.safeParse({ currentPassword: 'x', newPassword: 'short' }).success).toBe(
      false,
    );
  });

  it('rejects an empty currentPassword', () => {
    expect(
      s.changePasswordBody.safeParse({ currentPassword: '', newPassword: 'a'.repeat(12) }).success,
    ).toBe(false);
  });
});

describe('requestPasswordResetBody', () => {
  it('accepts a valid email', () => {
    expect(s.requestPasswordResetBody.safeParse({ email: 'a@b.com' }).success).toBe(true);
  });

  it('rejects a malformed email', () => {
    expect(s.requestPasswordResetBody.safeParse({ email: 'nope' }).success).toBe(false);
  });
});

describe('resetPasswordBody', () => {
  it('accepts a valid payload', () => {
    expect(s.resetPasswordBody.safeParse({ token: 'abc', newPassword: 'a'.repeat(12) }).success).toBe(
      true,
    );
  });

  it('rejects a newPassword under 12 characters', () => {
    expect(s.resetPasswordBody.safeParse({ token: 'abc', newPassword: 'short' }).success).toBe(false);
  });

  it('rejects an empty token', () => {
    expect(s.resetPasswordBody.safeParse({ token: '', newPassword: 'a'.repeat(12) }).success).toBe(false);
  });
});
