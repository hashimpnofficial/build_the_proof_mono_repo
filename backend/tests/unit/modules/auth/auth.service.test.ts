import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aUser } from '../../../fixtures/users.js';

vi.mock('google-auth-library', () => ({OAuth2Client: class {
  async getToken(){return {tokens:{id_token:'verified-token'}};}
  async verifyIdToken(){return {getPayload:()=>({email:'Changed@Example.com',sub:'google-123',email_verified:true,name:'Verified user'})};}
}}));

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn({ $queryRaw: vi.fn().mockResolvedValue([]) })),
  },
}));

vi.mock('@/modules/auth/auth.repository.js', () => ({
  findUserByEmail: vi.fn(),
  findOAuthAccount: vi.fn(),
  findOAuthAccountForUser: vi.fn(),
  createOAuthAccount: vi.fn(),
  createUserWithOAuth: vi.fn(),
  findUserById: vi.fn(),
  findUserWithOnboardingStateById: vi.fn(),
  findUserWithCredentialByEmail: vi.fn(),
  findUserWithCredentialById: vi.fn(),
  createUserWithCredential: vi.fn(),
  updateLastLoginAt: vi.fn(),
  findTokenVersion: vi.fn(),
  incrementTokenVersion: vi.fn(),
  updatePasswordHash: vi.fn(),
  createRefreshToken: vi.fn(),
  findRefreshTokenByHash: vi.fn(),
  revokeRefreshToken: vi.fn(),
  revokeAllRefreshTokensForUser: vi.fn(),
  createPasswordResetToken: vi.fn(),
  findPasswordResetTokenByHash: vi.fn(),
  consumePasswordResetToken: vi.fn(),
}));

vi.mock('@/modules/auth/session.repository.js', () => ({
  createSession: vi.fn(), lockSession: vi.fn(), revokeSession: vi.fn(), revokeUserSessions: vi.fn(), extendSession: vi.fn(),
}));
const sessions = await import('@/modules/auth/session.repository.js');
const repo = await import('@/modules/auth/auth.repository.js');
const service = await import('@/modules/auth/auth.service.js');

const CONFIG = { jwtAccessSecret: 'a'.repeat(32), accessTokenTtlSeconds: 900, refreshTokenTtlSeconds: 2_592_000 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sessions.createSession).mockResolvedValue({id: 'session-1', userId: 'user-1', createdAt: new Date(), expiresAt: new Date(Date.now()+100000), revokedAt: null});
  vi.mocked(sessions.lockSession).mockResolvedValue({id: 'session-1', userId: 'user-1', createdAt: new Date(), expiresAt: new Date(Date.now()+100000), revokedAt: null});
  vi.mocked(repo.findUserWithCredentialById).mockImplementation(async () => vi.mocked(repo.findUserWithCredentialByEmail).mock.results.at(-1)?.value ?? null);
});

describe('register', () => {
  it('AC-1: hashes the password, creates the user+credential, and returns a full token pair', async () => {
    const created = aUser({ id: 'new-user', email: 'new@example.com' });
    vi.mocked(repo.createUserWithCredential).mockResolvedValue(created);
    vi.mocked(repo.createRefreshToken).mockResolvedValue({
      id: 'rt-1',
      userId: 'new-user',
      sessionId: 'session-1', tokenHash: 'x',
      revokedAt: null,
      replacedBy: null,
      expiresAt: new Date(),
      createdAt: new Date(),
      userAgent: null,
      ipAddress: null,
    });

    const result = await service.register(
      { email: 'new@example.com', password: 'correct-horse-battery-staple', displayName: 'New User', role: 'BUILDER' },
      CONFIG,
    );

    expect(result.user).toBe(created);
    expect(typeof result.accessToken).toBe('string');
    expect(typeof result.refreshToken).toBe('string');
    expect(result.expiresIn).toBe(900);

    const [createArgs] = vi.mocked(repo.createUserWithCredential).mock.calls[0]!;
    expect(createArgs.passwordHash).not.toBe('correct-horse-battery-staple');
    expect(createArgs.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('rejects a common password with PASSWORD_TOO_WEAK before touching the repository', async () => {
    await expect(
      service.register({ email: 'x@example.com', password: 'password', displayName: 'X', role: 'BUILDER' }, CONFIG),
    ).rejects.toMatchObject({ code: 'PASSWORD_TOO_WEAK' });
    expect(repo.createUserWithCredential).not.toHaveBeenCalled();
  });

  it('does not pre-check email existence — lets the unique constraint (P2002) arbitrate', async () => {
    vi.mocked(repo.createUserWithCredential).mockRejectedValue(
      Object.assign(new Error('unique violation'), { code: 'P2002' }),
    );
    await expect(
      service.register(
        { email: 'dup@example.com', password: 'correct-horse-battery-staple', displayName: 'X', role: 'BUILDER' },
        CONFIG,
      ),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(repo.findUserByEmail).not.toHaveBeenCalled();
  });
});

describe('login', () => {
  it('AC-3: wrong password returns INVALID_CREDENTIALS', async () => {
    const user = aUser();
    vi.mocked(repo.findUserWithCredentialByEmail).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: await realHash('correct-password-here'), tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(service.login({ email: user.email, password: 'wrong-password-here' }, CONFIG)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('AC-4: a nonexistent email returns INVALID_CREDENTIALS, identical to a wrong password', async () => {
    vi.mocked(repo.findUserWithCredentialByEmail).mockResolvedValue(null);

    await expect(
      service.login({ email: 'ghost@example.com', password: 'anything-at-all' }, CONFIG),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('AC-5: a suspended user with the correct password gets ACCOUNT_SUSPENDED', async () => {
    const user = aUser({ status: 'SUSPENDED' });
    const hash = await realHash('correct-password-here');
    vi.mocked(repo.findUserWithCredentialByEmail).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(
      service.login({ email: user.email, password: 'correct-password-here' }, CONFIG),
    ).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
  });

  it('a suspended user with the WRONG password gets INVALID_CREDENTIALS, not ACCOUNT_SUSPENDED (no pre-auth oracle)', async () => {
    const user = aUser({ status: 'SUSPENDED' });
    const hash = await realHash('correct-password-here');
    vi.mocked(repo.findUserWithCredentialByEmail).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(
      service.login({ email: user.email, password: 'totally-wrong-password' }, CONFIG),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('a correct password for an active user succeeds and updates lastLoginAt', async () => {
    const user = aUser();
    const hash = await realHash('correct-password-here');
    vi.mocked(repo.findUserWithCredentialByEmail).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });
    vi.mocked(repo.createRefreshToken).mockResolvedValue({
      id: 'rt-1', userId: user.id, sessionId: 'session-1', tokenHash: 'x', revokedAt: null, replacedBy: null,
      expiresAt: new Date(), createdAt: new Date(), userAgent: null, ipAddress: null,
    });

    const result = await service.login({ email: user.email, password: 'correct-password-here' }, CONFIG);
    expect(result.user.id).toBe(user.id);
    expect(repo.updateLastLoginAt).toHaveBeenCalledWith(user.id, expect.anything());
  });
});

describe('refresh', () => {
  it('AC-6: a valid token is rotated — a new pair is issued and the old one is revoked with replacedBy set', async () => {
    const user = aUser();
    const existing = {
      id: 'rt-old', userId: user.id, sessionId: 'session-1', tokenHash: 'hash', revokedAt: null, replacedBy: null,
      expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(), userAgent: null, ipAddress: null,
    };
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(existing);
    vi.mocked(repo.findUserById).mockResolvedValue(user);
    vi.mocked(repo.findTokenVersion).mockResolvedValue(0);
    vi.mocked(repo.createRefreshToken).mockResolvedValue({
      id: 'rt-new', userId: user.id, sessionId: 'session-1', tokenHash: 'new-hash', revokedAt: null, replacedBy: null,
      expiresAt: new Date(), createdAt: new Date(), userAgent: null, ipAddress: null,
    });

    const result = await service.refresh({ refreshToken: 'irrelevant-plaintext' }, CONFIG);

    expect(typeof result.refreshToken).toBe('string');
    expect(result.role).toBe(user.role);
    expect(repo.revokeRefreshToken).toHaveBeenCalledWith('rt-old', 'rt-new', expect.objectContaining({ $queryRaw: expect.any(Function) }));
    // Sliding expiry: the session is pushed out by a full TTL on every refresh.
    const [sessionId, newExpiry] = vi.mocked(sessions.extendSession).mock.calls.at(-1)!;
    expect(sessionId).toBe('session-1');
    expect(newExpiry.getTime()).toBeGreaterThan(Date.now() + (CONFIG.refreshTokenTtlSeconds - 60) * 1000);
  });

  it('AC-7: an already-rotated (revoked) token is presented again — REFRESH_TOKEN_REUSED, whole family revoked', async () => {
    const alreadyRevoked = {
      id: 'rt-old', userId: 'user-1', sessionId: 'session-1', tokenHash: 'hash', revokedAt: new Date(Date.now()-6000), replacedBy: 'rt-new',
      expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(), userAgent: null, ipAddress: null,
    };
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(alreadyRevoked);

    await expect(service.refresh({ refreshToken: 'stolen-token' }, CONFIG)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_REUSED',
    });
    expect(sessions.revokeSession).toHaveBeenCalledWith('session-1', expect.anything());
  });

  it('an unknown token returns REFRESH_TOKEN_INVALID', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(null);
    await expect(service.refresh({ refreshToken: 'never-issued' }, CONFIG)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
  });

  it('an expired token returns REFRESH_TOKEN_INVALID', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue({
      id: 'rt-old', userId: 'user-1', sessionId: 'session-1', tokenHash: 'hash', revokedAt: null, replacedBy: null,
      expiresAt: new Date(Date.now() - 1000), createdAt: new Date(), userAgent: null, ipAddress: null,
    });
    await expect(service.refresh({ refreshToken: 'expired' }, CONFIG)).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
    });
  });

  it('a suspended user is rejected with ACCOUNT_SUSPENDED', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue({
      id: 'rt-old', userId: 'user-1', sessionId: 'session-1', tokenHash: 'hash', revokedAt: null, replacedBy: null,
      expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(), userAgent: null, ipAddress: null,
    });
    vi.mocked(repo.findUserById).mockResolvedValue(aUser({ status: 'SUSPENDED' }));

    await expect(service.refresh({ refreshToken: 'x' }, CONFIG)).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
  });
});

describe('logout', () => {
  it('revokes a known, not-yet-revoked token', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue({
      id: 'rt-1', userId: 'user-1', sessionId: 'session-1', tokenHash: 'hash', revokedAt: null, replacedBy: null,
      expiresAt: new Date(), createdAt: new Date(), userAgent: null, ipAddress: null,
    });
    await service.logout({ refreshToken: 'x' });
    expect(sessions.revokeSession).toHaveBeenCalledWith('session-1', expect.anything());
  });

  it('is idempotent: an unknown token does not throw', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(null);
    await expect(service.logout({ refreshToken: 'unknown' })).resolves.toBeUndefined();
    expect(repo.revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('is idempotent: an already-revoked token does not throw or re-revoke', async () => {
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue({
      id: 'rt-1', userId: 'user-1', sessionId: 'session-1', tokenHash: 'hash', revokedAt: new Date(), replacedBy: null,
      expiresAt: new Date(), createdAt: new Date(), userAgent: null, ipAddress: null,
    });
    await expect(service.logout({ refreshToken: 'already-gone' })).resolves.toBeUndefined();
    expect(repo.revokeRefreshToken).not.toHaveBeenCalled();
  });
});

describe('logoutAll', () => {
  it('revokes every token and bumps tokenVersion in one transaction', async () => {
    await service.logoutAll('user-1');
    expect(repo.revokeAllRefreshTokensForUser).toHaveBeenCalledWith('user-1', expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.incrementTokenVersion).toHaveBeenCalledWith('user-1', expect.objectContaining({ $queryRaw: expect.any(Function) }));
  });
});

describe('me', () => {
  it('AC-10: returns the user in one query, consistently across repeated calls', async () => {
    const user = { ...aUser(), builderProfile: null, companyMemberships: [], credential: null, oauthAccounts: [] };
    vi.mocked(repo.findUserWithOnboardingStateById).mockResolvedValue(user);

    const first = await service.me(user.id);
    const second = await service.me(user.id);

    expect(first).toBe(user);
    expect(second).toBe(user);
    expect(repo.findUserWithOnboardingStateById).toHaveBeenCalledTimes(2);
  });

  it('throws NOT_FOUND when the user no longer exists', async () => {
    vi.mocked(repo.findUserWithOnboardingStateById).mockResolvedValue(null);
    await expect(service.me('ghost')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('changePassword', () => {
  it('cannot overwrite a password reset committed after verification', async () => {
    const user = aUser();
    const original = { ...user, credential: {id:'c1',userId:user.id,passwordHash:await realHash('current-password-here'),tokenVersion:0,updatedAt:new Date()} };
    vi.mocked(repo.findUserWithCredentialById).mockResolvedValueOnce(original)
      .mockResolvedValueOnce({...original,credential:{...original.credential,passwordHash:'hash-after-reset',tokenVersion:1}});
    await expect(service.changePassword(user.id,{currentPassword:'current-password-here',newPassword:'a-different-long-passphrase'})).rejects.toMatchObject({code:'INVALID_CREDENTIALS'});
    expect(repo.updatePasswordHash).not.toHaveBeenCalled();
  });
  it('AC-8: correct current password succeeds and revokes every refresh token for the user', async () => {
    const user = aUser();
    const hash = await realHash('current-password-here');
    vi.mocked(repo.findUserWithCredentialById).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await service.changePassword(user.id, {
      currentPassword: 'current-password-here',
      newPassword: 'a-different-long-passphrase',
    });

    expect(repo.updatePasswordHash).toHaveBeenCalledWith(user.id, expect.any(String), expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.incrementTokenVersion).toHaveBeenCalledWith(user.id, expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.revokeAllRefreshTokensForUser).toHaveBeenCalledWith(user.id, expect.objectContaining({ $queryRaw: expect.any(Function) }));
  });

  it('wrong current password returns INVALID_CREDENTIALS', async () => {
    const user = aUser();
    const hash = await realHash('the-real-password');
    vi.mocked(repo.findUserWithCredentialById).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(
      service.changePassword(user.id, { currentPassword: 'wrong', newPassword: 'a-different-long-passphrase' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('VR-06: newPassword equal to currentPassword is rejected as VALIDATION_FAILED', async () => {
    const user = aUser();
    const hash = await realHash('same-password-both-times');
    vi.mocked(repo.findUserWithCredentialById).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(
      service.changePassword(user.id, {
        currentPassword: 'same-password-both-times',
        newPassword: 'same-password-both-times',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('a common newPassword is rejected as PASSWORD_TOO_WEAK', async () => {
    const user = aUser();
    const hash = await realHash('current-password-here');
    vi.mocked(repo.findUserWithCredentialById).mockResolvedValue({
      ...user,
      credential: { id: 'c1', userId: user.id, passwordHash: hash, tokenVersion: 0, updatedAt: new Date() },
    });

    await expect(
      service.changePassword(user.id, { currentPassword: 'current-password-here', newPassword: 'unbelievable' }),
    ).rejects.toMatchObject({ code: 'PASSWORD_TOO_WEAK' });
  });
});

describe('requestPasswordReset', () => {
  const fakeEmailSender = { sendPasswordReset: vi.fn().mockResolvedValue(undefined), sendEmailChange: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    fakeEmailSender.sendPasswordReset.mockClear();
  });

  it('AC-9: a nonexistent email resolves void without sending anything', async () => {
    vi.mocked(repo.findUserByEmail).mockResolvedValue(null);
    await expect(
      service.requestPasswordReset({ email: 'ghost@example.com' }, fakeEmailSender, 5),
    ).resolves.toBeUndefined();
    expect(fakeEmailSender.sendPasswordReset).not.toHaveBeenCalled();
    expect(repo.createPasswordResetToken).not.toHaveBeenCalled();
  });

  it('an existing email stores a hashed token and emails the plaintext', async () => {
    const user = aUser();
    vi.mocked(repo.findUserByEmail).mockResolvedValue(user);

    await service.requestPasswordReset({ email: user.email }, fakeEmailSender, 5);

    expect(repo.createPasswordResetToken).toHaveBeenCalledTimes(1);
    const [createArgs] = vi.mocked(repo.createPasswordResetToken).mock.calls[0]!;
    expect(createArgs.userId).toBe(user.id);

    expect(fakeEmailSender.sendPasswordReset).toHaveBeenCalledTimes(1);
    const [emailArgs] = fakeEmailSender.sendPasswordReset.mock.calls[0]!;
    expect(emailArgs.to).toBe(user.email);
    expect(typeof emailArgs.resetToken).toBe('string');
    // The stored hash must not equal the emailed plaintext token.
    expect(createArgs.tokenHash).not.toBe(emailArgs.resetToken);
  });

  it('takes at least the configured minimum delay for both existing and nonexistent emails', async () => {
    vi.mocked(repo.findUserByEmail).mockResolvedValue(null);
    const start = Date.now();
    await service.requestPasswordReset({ email: 'ghost@example.com' }, fakeEmailSender, 50);
    expect(Date.now() - start).toBeGreaterThanOrEqual(45);
  });
});

describe('resetPassword', () => {
  it('an unknown token returns NOT_FOUND', async () => {
    vi.mocked(repo.findPasswordResetTokenByHash).mockResolvedValue(null);
    await expect(
      service.resetPassword({ token: 'never-issued', newPassword: 'a-different-long-passphrase' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('an already-consumed token returns PASSWORD_RESET_EXPIRED (410)', async () => {
    vi.mocked(repo.findPasswordResetTokenByHash).mockResolvedValue({
      id: 'prt-1', userId: 'user-1', tokenHash: 'x', consumedAt: new Date(), expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(),
    });
    await expect(
      service.resetPassword({ token: 'used', newPassword: 'a-different-long-passphrase' }),
    ).rejects.toMatchObject({ code: 'PASSWORD_RESET_EXPIRED' });
  });

  it('an expired token returns PASSWORD_RESET_EXPIRED (410)', async () => {
    vi.mocked(repo.findPasswordResetTokenByHash).mockResolvedValue({
      id: 'prt-1', userId: 'user-1', tokenHash: 'x', consumedAt: null, expiresAt: new Date(Date.now() - 1000), createdAt: new Date(),
    });
    await expect(
      service.resetPassword({ token: 'expired', newPassword: 'a-different-long-passphrase' }),
    ).rejects.toMatchObject({ code: 'PASSWORD_RESET_EXPIRED' });
  });

  it('a common newPassword is rejected as PASSWORD_TOO_WEAK', async () => {
    vi.mocked(repo.findPasswordResetTokenByHash).mockResolvedValue({
      id: 'prt-1', userId: 'user-1', tokenHash: 'x', consumedAt: null, expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(),
    });
    await expect(service.resetPassword({ token: 'valid', newPassword: 'unbelievable' })).rejects.toMatchObject({
      code: 'PASSWORD_TOO_WEAK',
    });
  });

  it('a valid token resets the password, bumps tokenVersion, revokes tokens, and consumes the reset token', async () => {
    vi.mocked(repo.findPasswordResetTokenByHash).mockResolvedValue({
      id: 'prt-1', userId: 'user-1', tokenHash: 'x', consumedAt: null, expiresAt: new Date(Date.now() + 100_000), createdAt: new Date(),
    });

    await service.resetPassword({ token: 'valid', newPassword: 'a-different-long-passphrase' });

    expect(repo.updatePasswordHash).toHaveBeenCalledWith('user-1', expect.any(String), expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.incrementTokenVersion).toHaveBeenCalledWith('user-1', expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.revokeAllRefreshTokensForUser).toHaveBeenCalledWith('user-1', expect.objectContaining({ $queryRaw: expect.any(Function) }));
    expect(repo.consumePasswordResetToken).toHaveBeenCalledWith('prt-1', expect.objectContaining({ $queryRaw: expect.any(Function) }));
  });
});

async function realHash(pw: string): Promise<string> {
  const { hashPassword } = await import('@/lib/password.js');
  return hashPassword(pw);
}

describe('Google identity binding',()=>{
  const googleConfig={...CONFIG,googleClientId:'client',googleClientSecret:'secret'};
  it('uses a provider link even when the verified email has changed',async()=>{
    const user=aUser({id:'original-user',email:'old@example.com'});
    vi.mocked(repo.findOAuthAccount).mockResolvedValue({id:'oauth',provider:'GOOGLE',providerAccountId:'google-123',userId:user.id,createdAt:new Date(),user});
    vi.mocked(repo.findTokenVersion).mockResolvedValue(0);
    vi.mocked(repo.createRefreshToken).mockResolvedValue({id:'token',userId:user.id,sessionId:'session-1',tokenHash:'hash',revokedAt:null,replacedBy:null,createdAt:new Date(),expiresAt:new Date(Date.now()+100000),userAgent:null,ipAddress:null});
    const result=await service.googleLogin({code:'valid-code',app:'builder'},googleConfig);
    expect(result.user.id).toBe('original-user');expect(repo.findUserByEmail).not.toHaveBeenCalled();expect(repo.createOAuthAccount).not.toHaveBeenCalled();
  });
  it('rejects email linking when that account already links another Google identity',async()=>{
    const user=aUser();vi.mocked(repo.findOAuthAccount).mockResolvedValue(null);vi.mocked(repo.findUserByEmail).mockResolvedValue(user);
    vi.mocked(repo.findOAuthAccountForUser).mockResolvedValue({id:'oauth',userId:user.id,provider:'GOOGLE',providerAccountId:'different-google',createdAt:new Date()});
    await expect(service.googleLogin({code:'valid-code',app:'builder'},googleConfig)).rejects.toMatchObject({code:'INVALID_OAUTH_CODE'});
    expect(repo.findUserByEmail).toHaveBeenCalledWith('changed@example.com',expect.anything());expect(repo.createOAuthAccount).not.toHaveBeenCalled();
  });
});
