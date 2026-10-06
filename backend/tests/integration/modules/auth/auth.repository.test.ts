import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import * as repo from '@/modules/auth/auth.repository.js';

let db: TestDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "password_reset_tokens", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

async function seedUser(overrides: { email?: string; displayName?: string } = {}) {
  return repo.createUserWithCredential(
    {
      email: overrides.email ?? 'aisha@example.com',
      displayName: overrides.displayName ?? 'Aisha Khan',
      role: 'BUILDER',
      passwordHash: 'placeholder-hash',
    },
    prisma,
  );
}

describe('createUserWithCredential', () => {
  it('creates a user and its credential atomically', async () => {
    const user = await seedUser();
    expect(user.email).toBe('aisha@example.com');

    const withCred = await repo.findUserWithCredentialById(user.id, prisma);
    expect(withCred?.credential?.passwordHash).toBe('placeholder-hash');
    expect(withCred?.credential?.tokenVersion).toBe(0);
  });

  it('rejects a duplicate email via the unique constraint (P2002)', async () => {
    await seedUser({ email: 'dup@example.com' });
    await expect(seedUser({ email: 'dup@example.com' })).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('findUserByEmail / findUserWithCredentialByEmail', () => {
  it('finds an existing user by email', async () => {
    await seedUser({ email: 'find-me@example.com' });
    const found = await repo.findUserByEmail('find-me@example.com', prisma);
    expect(found?.email).toBe('find-me@example.com');
  });

  it('returns null for a nonexistent email', async () => {
    expect(await repo.findUserByEmail('nobody@example.com', prisma)).toBeNull();
  });

  it('findUserWithCredentialByEmail includes the credential', async () => {
    await seedUser({ email: 'cred@example.com' });
    const found = await repo.findUserWithCredentialByEmail('cred@example.com', prisma);
    expect(found?.credential?.passwordHash).toBe('placeholder-hash');
  });
});

describe('updateLastLoginAt', () => {
  it('sets lastLoginAt', async () => {
    const user = await seedUser();
    expect(user.lastLoginAt).toBeNull();
    const updated = await repo.updateLastLoginAt(user.id, prisma);
    expect(updated.lastLoginAt).not.toBeNull();
  });
});

describe('token version', () => {
  it('findTokenVersion returns 0 for a freshly created credential', async () => {
    const user = await seedUser();
    expect(await repo.findTokenVersion(user.id, prisma)).toBe(0);
  });

  it('findTokenVersion returns null for a nonexistent user', async () => {
    expect(await repo.findTokenVersion('00000000-0000-0000-0000-000000000000', prisma)).toBeNull();
  });

  it('incrementTokenVersion bumps it atomically', async () => {
    const user = await seedUser();
    await repo.incrementTokenVersion(user.id, prisma);
    await repo.incrementTokenVersion(user.id, prisma);
    expect(await repo.findTokenVersion(user.id, prisma)).toBe(2);
  });
});

describe('updatePasswordHash', () => {
  it('replaces the stored hash', async () => {
    const user = await seedUser();
    await repo.updatePasswordHash(user.id, 'new-hash', prisma);
    const withCred = await repo.findUserWithCredentialById(user.id, prisma);
    expect(withCred?.credential?.passwordHash).toBe('new-hash');
  });
});

describe('refresh tokens', () => {
  it('creates and finds a refresh token by hash', async () => {
    const user = await seedUser();
    const created = await repo.createRefreshToken(
      { userId: user.id, sessionId: (await prisma.authSession.create({data: {userId: user.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'hash-a', expiresAt: new Date(Date.now() + 1000) },
      prisma,
    );
    const found = await repo.findRefreshTokenByHash('hash-a', prisma);
    expect(found?.id).toBe(created.id);
    expect(found?.revokedAt).toBeNull();
  });

  it('revokeRefreshToken sets revokedAt and replacedBy', async () => {
    const user = await seedUser();
    const original = await repo.createRefreshToken(
      { userId: user.id, sessionId: (await prisma.authSession.create({data: {userId: user.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'hash-old', expiresAt: new Date(Date.now() + 1000) },
      prisma,
    );
    const successor = await repo.createRefreshToken(
      { userId: user.id, sessionId: (await prisma.authSession.create({data: {userId: user.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'hash-new', expiresAt: new Date(Date.now() + 1000) },
      prisma,
    );

    await repo.revokeRefreshToken(original.id, successor.id, prisma);

    const revoked = await repo.findRefreshTokenByHash('hash-old', prisma);
    expect(revoked?.revokedAt).not.toBeNull();
    expect(revoked?.replacedBy).toBe(successor.id);
  });

  it('revokeAllRefreshTokensForUser revokes every outstanding token for that user only', async () => {
    const userA = await seedUser({ email: 'a@example.com' });
    const userB = await seedUser({ email: 'b@example.com' });
    await repo.createRefreshToken({ userId: userA.id, sessionId: (await prisma.authSession.create({data: {userId: userA.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'a1', expiresAt: new Date(Date.now() + 1000) }, prisma);
    await repo.createRefreshToken({ userId: userA.id, sessionId: (await prisma.authSession.create({data: {userId: userA.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'a2', expiresAt: new Date(Date.now() + 1000) }, prisma);
    await repo.createRefreshToken({ userId: userB.id, sessionId: (await prisma.authSession.create({data: {userId: userB.id, expiresAt: new Date(Date.now()+100000)}})).id, tokenHash: 'b1', expiresAt: new Date(Date.now() + 1000) }, prisma);

    const result = await repo.revokeAllRefreshTokensForUser(userA.id, prisma);
    expect(result.count).toBe(2);

    expect((await repo.findRefreshTokenByHash('a1', prisma))?.revokedAt).not.toBeNull();
    expect((await repo.findRefreshTokenByHash('a2', prisma))?.revokedAt).not.toBeNull();
    expect((await repo.findRefreshTokenByHash('b1', prisma))?.revokedAt).toBeNull();
  });
});

describe('password reset tokens', () => {
  it('creates and finds by hash', async () => {
    const user = await seedUser();
    const created = await repo.createPasswordResetToken(
      { userId: user.id, tokenHash: 'reset-hash', expiresAt: new Date(Date.now() + 1000) },
      prisma,
    );
    const found = await repo.findPasswordResetTokenByHash('reset-hash', prisma);
    expect(found?.id).toBe(created.id);
    expect(found?.consumedAt).toBeNull();
  });

  it('consumePasswordResetToken sets consumedAt', async () => {
    const user = await seedUser();
    const created = await repo.createPasswordResetToken(
      { userId: user.id, tokenHash: 'reset-hash-2', expiresAt: new Date(Date.now() + 1000) },
      prisma,
    );
    await repo.consumePasswordResetToken(created.id, prisma);
    const found = await repo.findPasswordResetTokenByHash('reset-hash-2', prisma);
    expect(found?.consumedAt).not.toBeNull();
  });
});
