import type { AuthCredential, PasswordResetToken, Prisma, PrismaClient, RefreshToken, User } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export function findUserByEmail(email: string, tx: Tx = prisma): Promise<User | null> {
  return tx.user.findUnique({ where: { email } });
}

export function findUserById(id: string, tx: Tx = prisma): Promise<User | null> {
  return tx.user.findUnique({ where: { id } });
}

// Powers GET /auth/me: just enough of each side-table to let a frontend
// decide dashboard vs. onboarding-wizard routing, without the heavy includes
// the dedicated builder-profile/company modules use for their own pages.
export function findUserWithOnboardingStateById(id: string, tx: Tx = prisma) {
  return tx.user.findUnique({
    where: { id },
    include: {
      builderProfile: { select: { id: true, username: true } },
      companyMemberships: {
        where: { status: 'ACTIVE' },
        select: { companyId: true, role: true, company: { select: { displayName: true } } },
      },
      credential: { select: { passwordHash: true } },
      oauthAccounts: { select: { provider: true } },
    },
  });
}

export function findUserWithCredentialByEmail(
  email: string,
  tx: Tx = prisma,
): Promise<(User & { credential: AuthCredential | null }) | null> {
  return tx.user.findUnique({ where: { email }, include: { credential: true } });
}

export function findUserWithCredentialById(
  id: string,
  tx: Tx = prisma,
): Promise<(User & { credential: AuthCredential | null }) | null> {
  return tx.user.findUnique({ where: { id }, include: { credential: true } });
}

export function createUserWithCredential(
  data: { email: string; displayName: string; role: User['role']; passwordHash: string },
  tx: Tx = prisma,
): Promise<User> {
  return tx.user.create({
    data: {
      email: data.email,
      displayName: data.displayName,
      role: data.role,
      credential: { create: { passwordHash: data.passwordHash } },
    },
  });
}

export function updateLastLoginAt(userId: string, tx: Tx = prisma): Promise<User> {
  return tx.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
}

export function findOAuthAccount(
  provider: 'GOOGLE',
  providerAccountId: string,
  tx: Tx = prisma
) {
  return tx.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    include: { user: true },
  });
}

export function createOAuthAccount(
  data: { userId: string; provider: 'GOOGLE'; providerAccountId: string },
  tx: Tx = prisma
) {
  return tx.oAuthAccount.create({ data });
}

export function createUserWithOAuth(
  data: { email: string; displayName: string; role: User['role']; provider: 'GOOGLE'; providerAccountId: string },
  tx: Tx = prisma,
): Promise<User> {
  return tx.user.create({
    data: {
      email: data.email,
      displayName: data.displayName,
      role: data.role,
      credential: { create: { passwordHash: null } },
      oauthAccounts: {
        create: { provider: data.provider, providerAccountId: data.providerAccountId },
      },
    },
  });
}

export function updateOnboardingProgress(
  userId: string,
  step: number,
  isComplete: boolean,
  tx: Tx = prisma
) {
  return tx.user.update({
    where: { id: userId },
    data: {
      onboardingStep: step,
      ...(isComplete ? { onboardingCompletedAt: new Date() } : {}),
    },
  });
}

export function updateSurveyAnswers(
  userId: string,
  data: { heardAboutSource: User['heardAboutSource']; heardAboutOther: string | null },
  tx: Tx = prisma,
): Promise<User> {
  return tx.user.update({ where: { id: userId }, data: {...data,onboardingStep:1} });
}

export async function findTokenVersion(userId: string, tx: Tx = prisma): Promise<number | null> {
  const credential = await tx.authCredential.findUnique({
    where: { userId },
    select: { tokenVersion: true },
  });
  return credential?.tokenVersion ?? null;
}

export function incrementTokenVersion(userId: string, tx: Tx = prisma): Promise<AuthCredential> {
  return tx.authCredential.update({
    where: { userId },
    data: { tokenVersion: { increment: 1 } },
  });
}

export function updatePasswordHash(userId: string, passwordHash: string, tx: Tx = prisma): Promise<AuthCredential> {
  return tx.authCredential.update({ where: { userId }, data: { passwordHash } });
}

export function createRefreshToken(
  data: { userId: string; sessionId: string; tokenHash: string; expiresAt: Date; userAgent?: string | null; ipAddress?: string | null },
  tx: Tx = prisma,
): Promise<RefreshToken> {
  return tx.refreshToken.create({
    data: {
      userId: data.userId,
      sessionId: data.sessionId,
      tokenHash: data.tokenHash,
      expiresAt: data.expiresAt,
      userAgent: data.userAgent ?? null,
      ipAddress: data.ipAddress ?? null,
    },
  });
}

export function findRefreshTokenByHash(tokenHash: string, tx: Tx = prisma): Promise<RefreshToken | null> {
  return tx.refreshToken.findUnique({ where: { tokenHash } });
}

export function revokeRefreshToken(
  id: string,
  replacedByTokenId: string | null,
  tx: Tx = prisma,
): Promise<RefreshToken> {
  return tx.refreshToken.update({
    where: { id },
    data: { revokedAt: new Date(), replacedBy: replacedByTokenId },
  });
}

export function revokeAllRefreshTokensForUser(userId: string, tx: Tx = prisma): Promise<{ count: number }> {
  return tx.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function createPasswordResetToken(
  data: { userId: string; tokenHash: string; expiresAt: Date },
  tx: Tx = prisma,
): Promise<PasswordResetToken> {
  return tx.passwordResetToken.create({ data });
}

export function findPasswordResetTokenByHash(
  tokenHash: string,
  tx: Tx = prisma,
): Promise<PasswordResetToken | null> {
  return tx.passwordResetToken.findUnique({ where: { tokenHash } });
}

export function consumePasswordResetToken(id: string, tx: Tx = prisma): Promise<PasswordResetToken> {
  return tx.passwordResetToken.update({ where: { id }, data: { consumedAt: new Date() } });
}

export function findOAuthAccountForUser(userId: string, tx: Tx = prisma) {
  return tx.oAuthAccount.findFirst({where: {userId, provider: "GOOGLE"}});
}
