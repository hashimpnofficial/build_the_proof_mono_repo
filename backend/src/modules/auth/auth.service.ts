import type { PrismaClient, User } from '@prisma/client';
import {
  ForbiddenError,
  GoneError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '@/lib/errors.js';
import { hashPassword, isCommonPassword, verifyPassword } from '@/lib/password.js';
import { signAccessToken } from '@/lib/jwt.js';
import { generateRefreshToken, hashRefreshToken } from '@/lib/refresh-token.js';
import { prisma } from '@/lib/prisma.js';
import { OAuth2Client } from 'google-auth-library';
import type { EmailSender } from '@/lib/email/email-sender.js';
import * as repo from './auth.repository.js';

// Fixed valid argon2id hash, verified against when no real credential exists, so an
// unknown email costs the same wall-clock time as a wrong password (no enumeration oracle).
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$icQY4EDof1vOqlIff7tLsA$gz0CoLe+L+BIJn7JWV4QdLxm0JteInCqAJGLDmXX2mU';

const PASSWORD_RESET_MIN_DELAY_MS = 200;
const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export interface TokenConfig {
  jwtAccessSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  googleClientId?: string;
  googleClientSecret?: string;
  googleCallbackUrl?: string;
}

export interface RequestMeta {
  userAgent?: string | null;
  ipAddress?: string | null;
}

export interface AuthResult {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

type Tx = Parameters<PrismaClient['$transaction']>[0] extends (tx: infer T) => unknown ? T : never;

async function issueTokenPair(
  user: User,
  tokenVersion: number,
  config: TokenConfig,
  meta: RequestMeta,
  tx: Tx,
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; refreshTokenId: string }> {
  const accessToken = signAccessToken(
    { sub: user.id, role: user.role, tv: tokenVersion },
    config.jwtAccessSecret,
    config.accessTokenTtlSeconds,
  );
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlSeconds * 1000);

  const created = await repo.createRefreshToken(
    { userId: user.id, tokenHash, expiresAt, userAgent: meta.userAgent ?? null, ipAddress: meta.ipAddress ?? null },
    tx,
  );

  return { accessToken, refreshToken, expiresIn: config.accessTokenTtlSeconds, refreshTokenId: created.id };
}

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
  role: 'BUILDER' | 'COMPANY_USER';
}

export async function register(input: RegisterInput, config: TokenConfig, meta: RequestMeta = {}): Promise<AuthResult> {
  if (isCommonPassword(input.password)) {
    throw new ValidationError('PASSWORD_TOO_WEAK');
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const user = await repo.createUserWithCredential(
      { email: input.email, displayName: input.displayName, role: input.role, passwordHash },
      tx,
    );
    const { refreshTokenId: _refreshTokenId, ...tokens } = await issueTokenPair(user, 0, config, meta, tx);
    return { user, ...tokens };
  });
}

export interface LoginInput {
  email: string;
  password: string;
}

export async function login(input: LoginInput, config: TokenConfig, meta: RequestMeta = {}): Promise<AuthResult> {
  const userWithCredential = await repo.findUserWithCredentialByEmail(input.email);
  const hashToCompare = userWithCredential?.credential?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await verifyPassword(hashToCompare, input.password);

  if (!userWithCredential || !userWithCredential.credential || !passwordMatches) {
    throw new UnauthenticatedError('INVALID_CREDENTIALS');
  }

  if (userWithCredential.status === 'SUSPENDED') {
    throw new ForbiddenError('ACCOUNT_SUSPENDED');
  }

  await repo.updateLastLoginAt(userWithCredential.id);
  const { refreshTokenId: _refreshTokenId, ...tokens } = await issueTokenPair(
    userWithCredential,
    userWithCredential.credential.tokenVersion,
    config,
    meta,
    prisma,
  );
  return { user: userWithCredential, ...tokens };
}

export interface GoogleLoginInput {
  code: string;
  app: 'builder' | 'company';
}

export async function googleLogin(input: GoogleLoginInput, config: TokenConfig, meta: RequestMeta = {}): Promise<AuthResult> {
  if (!config.googleClientId || !config.googleClientSecret) {
    throw new ValidationError('OAUTH_NOT_CONFIGURED');
  }

  const client = new OAuth2Client(
    config.googleClientId,
    config.googleClientSecret,
    config.googleCallbackUrl
  );

  let payload;
  try {
    const { tokens } = await client.getToken(input.code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token!,
      audience: config.googleClientId,
    });
    payload = ticket.getPayload();
  } catch (err) {
    throw new UnauthenticatedError('INVALID_OAUTH_CODE');
  }

  if (!payload || !payload.email || !payload.sub) {
    throw new UnauthenticatedError('INVALID_OAUTH_CODE');
  }

  const email = payload.email;
  const providerAccountId = payload.sub;
  const displayName = payload.name ?? email.split('@')[0] ?? 'User';
  const role = input.app === 'builder' ? 'BUILDER' : 'COMPANY_USER';

  return prisma.$transaction(async (tx) => {
    let user = await repo.findUserByEmail(email, tx);

    if (user) {
      // Check if OAuth account exists, if not, link it
      const oauthAccount = await repo.findOAuthAccount('GOOGLE', providerAccountId, tx);
      if (!oauthAccount) {
        await repo.createOAuthAccount({ userId: user.id, provider: 'GOOGLE', providerAccountId }, tx);
      }
    } else {
      user = await repo.createUserWithOAuth({ email, displayName, role, provider: 'GOOGLE', providerAccountId }, tx);
    }

    if (user.status === 'SUSPENDED') {
      throw new ForbiddenError('ACCOUNT_SUSPENDED');
    }

    await repo.updateLastLoginAt(user.id, tx);
    const tokenVersion = (await repo.findTokenVersion(user.id, tx)) ?? 0;
    const { refreshTokenId: _refreshTokenId, ...tokens } = await issueTokenPair(user, tokenVersion, config, meta, tx);
    return { user, ...tokens };
  });
}

export interface RefreshInput {
  refreshToken: string;
}

export async function refresh(
  input: RefreshInput,
  config: TokenConfig,
  meta: RequestMeta = {},
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  const tokenHash = hashRefreshToken(input.refreshToken);
  const existing = await repo.findRefreshTokenByHash(tokenHash);

  if (!existing) {
    throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
  }

  if (existing.revokedAt) {
    // Presenting an already-rotated token means it was stolen: nuke the whole family.
    await repo.revokeAllRefreshTokensForUser(existing.userId);
    throw new UnauthenticatedError('REFRESH_TOKEN_REUSED');
  }

  if (existing.expiresAt.getTime() < Date.now()) {
    throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
  }

  const user = await repo.findUserById(existing.userId);
  if (!user) {
    throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
  }
  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError('ACCOUNT_SUSPENDED');
  }

  const tokenVersion = (await repo.findTokenVersion(user.id)) ?? 0;

  return prisma.$transaction(async (tx) => {
    const { refreshTokenId, ...tokens } = await issueTokenPair(user, tokenVersion, config, meta, tx);
    await repo.revokeRefreshToken(existing.id, refreshTokenId, tx);
    return tokens;
  });
}

export async function logout(input: { refreshToken: string }): Promise<void> {
  const tokenHash = hashRefreshToken(input.refreshToken);
  const existing = await repo.findRefreshTokenByHash(tokenHash);
  if (existing && !existing.revokedAt) {
    await repo.revokeRefreshToken(existing.id, null);
  }
  // Unknown or already-revoked token: silent no-op. A logout endpoint that reports
  // which tokens exist is an oracle.
}

export async function logoutAll(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await repo.revokeAllRefreshTokensForUser(userId, tx);
    await repo.incrementTokenVersion(userId, tx);
  });
}

export interface SubmitSurveyInput {
  heardAboutSource: NonNullable<User['heardAboutSource']>;
  heardAboutOther?: string;
}

export async function submitSurvey(userId: string, input: SubmitSurveyInput): Promise<User> {
  return repo.updateSurveyAnswers(userId, {
    heardAboutSource: input.heardAboutSource,
    heardAboutOther: input.heardAboutOther ?? null,
  });
}

export interface UpdateOnboardingInput {
  step: number;
  isComplete?: boolean;
}

export async function updateOnboardingProgress(userId: string, input: UpdateOnboardingInput): Promise<User> {
  return repo.updateOnboardingProgress(userId, input.step, input.isComplete ?? false);
}

export async function me(userId: string) {
  const user = await repo.findUserWithOnboardingStateById(userId);
  if (!user) {
    throw new NotFoundError('NOT_FOUND');
  }
  return user;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export async function changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
  const withCredential = await repo.findUserWithCredentialById(userId);
  if (!withCredential || !withCredential.credential) {
    throw new NotFoundError('NOT_FOUND');
  }

  // Google-only accounts have no password to verify against yet.
  if (withCredential.credential.passwordHash === null) {
    throw new UnauthenticatedError('INVALID_CREDENTIALS');
  }

  const matches = await verifyPassword(withCredential.credential.passwordHash, input.currentPassword);
  if (!matches) {
    throw new UnauthenticatedError('INVALID_CREDENTIALS');
  }

  if (input.newPassword === input.currentPassword) {
    throw new ValidationError('VALIDATION_FAILED', {
      fieldErrors: { newPassword: ['must differ from the current password'] },
    });
  }

  if (isCommonPassword(input.newPassword)) {
    throw new ValidationError('PASSWORD_TOO_WEAK');
  }

  const newHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await repo.updatePasswordHash(userId, newHash, tx);
    await repo.incrementTokenVersion(userId, tx);
    await repo.revokeAllRefreshTokensForUser(userId, tx);
  });
}

export async function requestPasswordReset(
  input: { email: string },
  emailSender: EmailSender,
  minDelayMs: number = PASSWORD_RESET_MIN_DELAY_MS,
): Promise<void> {
  const start = Date.now();
  const user = await repo.findUserByEmail(input.email);

  if (user) {
    const rawToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);
    await repo.createPasswordResetToken({ userId: user.id, tokenHash, expiresAt });
    await emailSender.sendPasswordReset({ to: user.email, resetToken: rawToken, expiresAt });
  }

  const remaining = minDelayMs - (Date.now() - start);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashRefreshToken(input.token);
  const resetToken = await repo.findPasswordResetTokenByHash(tokenHash);

  if (!resetToken) {
    throw new NotFoundError('NOT_FOUND');
  }
  if (resetToken.consumedAt || resetToken.expiresAt.getTime() < Date.now()) {
    throw new GoneError('INVITE_EXPIRED');
  }

  if (isCommonPassword(input.newPassword)) {
    throw new ValidationError('PASSWORD_TOO_WEAK');
  }

  const newHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await repo.updatePasswordHash(resetToken.userId, newHash, tx);
    await repo.incrementTokenVersion(resetToken.userId, tx);
    await repo.revokeAllRefreshTokensForUser(resetToken.userId, tx);
    await repo.consumePasswordResetToken(resetToken.id, tx);
  });
}
