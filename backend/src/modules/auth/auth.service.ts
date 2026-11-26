import type { PrismaClient, User } from '@prisma/client';
import {
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '@/lib/errors.js';
import { hashPassword, isCommonPassword, verifyPassword } from '@/lib/password.js';
import { decryptSecret, encryptSecret, generateRecoveryCodes, generateSecret, hashRecoveryCode, otpauthUrl, verifyTotp } from '@/lib/totp.js';
import { signAccessToken } from '@/lib/jwt.js';
import { generateRefreshToken, hashRefreshToken } from '@/lib/refresh-token.js';
import { prisma } from '@/lib/prisma.js';
import { OAuth2Client } from 'google-auth-library';
import type { EmailSender } from '@/lib/email/email-sender.js';
import * as repo from './auth.repository.js';
import * as sessions from './session.repository.js';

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
  googleAllowedOrigins?: string[];
  /** Overrides the key that encrypts two-factor secrets (defaults to jwtAccessSecret). */
  twoFactorKey?: string;
}

export interface RequestMeta {
  userAgent?: string | null;
  ipAddress?: string | null;
  origin?: string | undefined;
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
  existingSessionId?: string,
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; refreshTokenId: string }> {
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlSeconds * 1000);
  const sessionId = existingSessionId ?? (await sessions.createSession(user.id, expiresAt, tx)).id;
  const accessToken = signAccessToken(
    { sub: user.id, role: user.role, tv: tokenVersion, sid: sessionId },
    config.jwtAccessSecret,
    config.accessTokenTtlSeconds,
  );
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const created = await repo.createRefreshToken(
    { userId: user.id, sessionId, tokenHash, expiresAt, userAgent: meta.userAgent ?? null, ipAddress: meta.ipAddress ?? null },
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

/** A deactivated account may sign in again; suspended and deleted accounts may not. */
function canSignIn(status: User['status']): boolean {
  return status === 'ACTIVE' || status === 'DEACTIVATED';
}

async function reactivateIfDeactivated(user: User, tx: Tx): Promise<User> {
  return user.status === 'DEACTIVATED' ? tx.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } }) : user;
}

export interface LoginInput {
  email: string;
  password: string;
  otp?: string | undefined;
}

export async function login(input: LoginInput, config: TokenConfig, meta: RequestMeta = {}): Promise<AuthResult> {
  const userWithCredential = await repo.findUserWithCredentialByEmail(input.email);
  const hashToCompare = userWithCredential?.credential?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await verifyPassword(hashToCompare, input.password);

  if (!userWithCredential || !userWithCredential.credential || !passwordMatches) {
    throw new UnauthenticatedError('INVALID_CREDENTIALS');
  }

  if (!canSignIn(userWithCredential.status)) {
    throw new ForbiddenError('ACCOUNT_SUSPENDED');
  }

  // The code is only asked for after the password is right, so it cannot be used to probe for accounts.
  if (userWithCredential.twoFactorEnabled) {
    if (!input.otp) throw new UnauthenticatedError('TWO_FACTOR_REQUIRED');
    if (!(await verifySecondFactor(userWithCredential, input.otp, config))) throw new UnauthenticatedError('TWO_FACTOR_INVALID');
  }

  return prisma.$transaction(async tx => {
    // Password changes and login serialize on the credential, preventing issuance
    // from a stale password verification after reset/logout-all commits.
    await tx.$queryRaw`SELECT id FROM auth_credentials WHERE "userId" = ${userWithCredential.id} FOR UPDATE`;
    const current = await repo.findUserWithCredentialById(userWithCredential.id, tx);
    if (!current?.credential || current.credential.passwordHash !== userWithCredential.credential!.passwordHash) {
      throw new UnauthenticatedError('INVALID_CREDENTIALS');
    }
    if (!canSignIn(current.status)) throw new ForbiddenError('ACCOUNT_SUSPENDED');
    const active = await reactivateIfDeactivated(current, tx);
    await repo.updateLastLoginAt(active.id, tx);
    const { refreshTokenId: _refreshTokenId, ...tokens } = await issueTokenPair(
      active, current.credential.tokenVersion, config, meta, tx,
    );
    return { user: active, ...tokens };
  });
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
    meta.origin && config.googleAllowedOrigins?.includes(meta.origin) ? meta.origin : config.googleCallbackUrl
  );

  let payload;
  try {
    const { tokens } = await client.getToken(input.code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token!,
      audience: config.googleClientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw new UnauthenticatedError('INVALID_OAUTH_CODE');
  }

  if (!payload || !payload.email || !payload.sub || !payload.email_verified) {
    throw new UnauthenticatedError('INVALID_OAUTH_CODE');
  }

  const email = payload.email.trim().toLowerCase();
  const providerAccountId = payload.sub;
  const displayName = payload.name ?? email.split('@')[0] ?? 'User';
  const role = input.app === 'builder' ? 'BUILDER' : 'COMPANY_USER';

  return prisma.$transaction(async (tx) => {
    const linked = await repo.findOAuthAccount('GOOGLE', providerAccountId, tx);
    let user = linked?.user ?? await repo.findUserByEmail(email, tx);
    if (!linked) {
      if (user) {
        const other = await repo.findOAuthAccountForUser(user.id, tx);
        if (other && other.providerAccountId !== providerAccountId) throw new UnauthenticatedError('INVALID_OAUTH_CODE');
        await repo.createOAuthAccount({ userId: user.id, provider: 'GOOGLE', providerAccountId }, tx);
      } else {
        user = await repo.createUserWithOAuth({ email, displayName, role, provider: 'GOOGLE', providerAccountId }, tx);
      }
    }
    if (!user) throw new UnauthenticatedError('INVALID_OAUTH_CODE');
    await tx.$queryRaw`SELECT id FROM auth_credentials WHERE "userId" = ${user.id} FOR UPDATE`;
    if (!canSignIn(user.status)) {
      throw new ForbiddenError('ACCOUNT_SUSPENDED');
    }
    // Google sign-in must not be a way around the second factor; those users sign in with their password and code.
    if (user.twoFactorEnabled) throw new UnauthenticatedError('TWO_FACTOR_REQUIRED');
    user = await reactivateIfDeactivated(user, tx);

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
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; role: User['role'] }> {
  const tokenHash = hashRefreshToken(input.refreshToken);
  const result = await prisma.$transaction(async tx => {
    const presented = await repo.findRefreshTokenByHash(tokenHash, tx);
    if (!presented?.sessionId) throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
    // Credential before session is the common lock order for rotation and global revocation.
    await tx.$queryRaw`SELECT id FROM auth_credentials WHERE "userId" = ${presented.userId} FOR UPDATE`;
    const session = await sessions.lockSession(presented.sessionId, tx);
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
    const existing = await repo.findRefreshTokenByHash(tokenHash, tx);
    if (!existing || existing.expiresAt.getTime() <= Date.now()) throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
    if (existing.revokedAt) {
      if (existing.replacedBy && Date.now() - existing.revokedAt.getTime() <= 5000) {
        throw new ConflictError('REFRESH_IN_PROGRESS', { retryAfter: 1 });
      }
      await sessions.revokeSession(session.id, tx);
      return null; // Commit revocation before reporting reuse.
    }
    const user = await repo.findUserById(existing.userId, tx);
    if (!user) throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
    if (user.status !== 'ACTIVE') throw new ForbiddenError('ACCOUNT_SUSPENDED');
    const tokenVersion = await repo.findTokenVersion(user.id, tx);
    if (tokenVersion === null) throw new UnauthenticatedError('REFRESH_TOKEN_INVALID');
    const { refreshTokenId, ...tokens } = await issueTokenPair(user, tokenVersion, config, meta, tx, session.id);
    await repo.revokeRefreshToken(existing.id, refreshTokenId, tx);
    await sessions.extendSession(session.id, new Date(Date.now() + config.refreshTokenTtlSeconds * 1000), tx);
    return { ...tokens, role: user.role };
  });
  if (!result) throw new UnauthenticatedError('REFRESH_TOKEN_REUSED');
  return result;
}

export async function logout(input: { refreshToken: string }): Promise<void> {
  await prisma.$transaction(async tx => {
    const existing = await repo.findRefreshTokenByHash(hashRefreshToken(input.refreshToken), tx);
    if (existing?.sessionId) {
      await sessions.lockSession(existing.sessionId, tx);
      await sessions.revokeSession(existing.sessionId, tx);
    } else if (existing && !existing.revokedAt) {
      await repo.revokeRefreshToken(existing.id, null, tx);
    }
  });
}

export async function logoutAll(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await repo.incrementTokenVersion(userId, tx);
    await sessions.revokeUserSessions(userId, tx);
    await repo.revokeAllRefreshTokensForUser(userId, tx);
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
    await tx.$queryRaw`SELECT id FROM auth_credentials WHERE "userId" = ${userId} FOR UPDATE`;
    const current = await repo.findUserWithCredentialById(userId, tx);
    if (!current?.credential || current.credential.passwordHash !== withCredential.credential!.passwordHash) {
      throw new UnauthenticatedError('INVALID_CREDENTIALS');
    }
    await repo.updatePasswordHash(userId, newHash, tx);
    await repo.incrementTokenVersion(userId, tx);
    await sessions.revokeUserSessions(userId, tx);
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
    await prisma.$transaction(async tx => {
      await repo.createPasswordResetToken({ userId: user.id, tokenHash, expiresAt }, tx);
      await emailSender.sendPasswordReset({ to: user.email, resetToken: rawToken, expiresAt }, tx);
    });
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
    throw new GoneError('PASSWORD_RESET_EXPIRED');
  }

  if (isCommonPassword(input.newPassword)) {
    throw new ValidationError('PASSWORD_TOO_WEAK');
  }

  const newHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM password_reset_tokens WHERE id = ${resetToken.id} FOR UPDATE`;
    const current = await repo.findPasswordResetTokenByHash(tokenHash, tx);
    if (!current || current.consumedAt || current.expiresAt.getTime() < Date.now()) {
      throw new GoneError('PASSWORD_RESET_EXPIRED');
    }
    await repo.updatePasswordHash(resetToken.userId, newHash, tx);
    await repo.incrementTokenVersion(resetToken.userId, tx);
    await sessions.revokeUserSessions(resetToken.userId, tx);
    await repo.revokeAllRefreshTokensForUser(resetToken.userId, tx);
    await repo.consumePasswordResetToken(resetToken.id, tx);
  });
}

export async function updateAccountDetails(userId: string, input: { displayName?: string; phone?: string | null }): Promise<User> {
  const phone = input.phone === undefined ? undefined : input.phone === null || input.phone.trim() === '' ? null : input.phone.trim();
  return prisma.user.update({
    where: { id: userId },
    data: { ...(input.displayName !== undefined ? { displayName: input.displayName } : {}), ...(phone !== undefined ? { phone } : {}) },
  });
}

const EMAIL_CHANGE_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/** Emails a confirmation link to the NEW address. The address only changes once the link is used. */
export async function requestEmailChange(
  userId: string,
  input: { newEmail: string; currentPassword: string },
  emailSender: EmailSender,
): Promise<void> {
  const user = await repo.findUserWithCredentialById(userId);
  if (!user || user.status !== 'ACTIVE') throw new ForbiddenError('ACCOUNT_SUSPENDED');
  const hash = user.credential?.passwordHash ?? null;
  if (hash === null) throw new ForbiddenError('EMAIL_CHANGE_UNAVAILABLE');
  if (!(await verifyPassword(hash, input.currentPassword))) throw new UnauthenticatedError('INVALID_CREDENTIALS');
  if (input.newEmail === user.email) return;
  if (await repo.findUserByEmail(input.newEmail)) throw new ConflictError('EMAIL_ALREADY_REGISTERED');

  const rawToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_MS);
  await prisma.$transaction(async (tx) => {
    // Only the newest request is valid.
    await tx.emailChangeToken.deleteMany({ where: { userId, consumedAt: null } });
    await tx.emailChangeToken.create({ data: { userId, newEmail: input.newEmail, tokenHash: hashRefreshToken(rawToken), expiresAt } });
    await emailSender.sendEmailChange({ to: input.newEmail, token: rawToken, expiresAt, audience: user.role === 'COMPANY_USER' ? 'company' : 'builder' }, tx);
  });
}

export async function confirmEmailChange(token: string): Promise<void> {
  const tokenHash = hashRefreshToken(token);
  await prisma.$transaction(async (tx) => {
    const row = await tx.emailChangeToken.findUnique({ where: { tokenHash } });
    if (!row) throw new NotFoundError('NOT_FOUND');
    if (row.consumedAt || row.expiresAt.getTime() < Date.now()) throw new GoneError('EMAIL_CHANGE_EXPIRED');
    if (await repo.findUserByEmail(row.newEmail, tx)) throw new ConflictError('EMAIL_ALREADY_REGISTERED');
    await tx.user.update({ where: { id: row.userId }, data: { email: row.newEmail, emailVerified: true } });
    await tx.emailChangeToken.update({ where: { id: row.id }, data: { consumedAt: new Date() } });
  });
}

export interface AccountActionInput {
  currentPassword?: string | undefined;
}

/** Confirms the caller may end their account: must be active, and password accounts must re-enter the password. */
async function confirmAccountOwner(userId: string, input: AccountActionInput): Promise<void> {
  const user = await repo.findUserWithCredentialById(userId);
  if (!user || user.status !== 'ACTIVE') throw new ForbiddenError('ACCOUNT_SUSPENDED');
  const hash = user.credential?.passwordHash ?? null;
  if (hash !== null && (!input.currentPassword || !(await verifyPassword(hash, input.currentPassword)))) {
    throw new UnauthenticatedError('INVALID_CREDENTIALS');
  }
}

async function endAllSessions(userId: string, tx: Tx): Promise<void> {
  await tx.authCredential.updateMany({ where: { userId }, data: { tokenVersion: { increment: 1 } } });
  await sessions.revokeUserSessions(userId, tx);
  await repo.revokeAllRefreshTokensForUser(userId, tx);
}

export async function deactivateAccount(userId: string, input: AccountActionInput): Promise<void> {
  await confirmAccountOwner(userId, input);
  await prisma.$transaction(async tx => {
    await tx.user.update({ where: { id: userId }, data: { status: 'DEACTIVATED' } });
    await endAllSessions(userId, tx);
  });
}

/**
 * Permanent deletion. The row is kept only as an anonymised tombstone so proofs, applications and
 * messages that other people rely on keep their references; every personal field and every way to
 * sign in is removed. Company owners must transfer ownership first.
 */
export async function deleteAccount(userId: string, input: AccountActionInput): Promise<void> {
  await confirmAccountOwner(userId, input);
  await prisma.$transaction(async tx => {
    // A company has exactly one active owner, so any owner must transfer ownership first.
    const owns = await tx.companyMember.count({ where: { userId, role: 'OWNER', status: 'ACTIVE' } });
    if (owns > 0) {
      throw new ConflictError('SOLE_COMPANY_OWNER', { message: 'Delete your company (or transfer its ownership) before deleting your account.' });
    }
    await endAllSessions(userId, tx);
    await tx.companyMember.updateMany({ where: { userId, status: 'ACTIVE' }, data: { status: 'REMOVED', removedAt: new Date() } });
    await tx.oAuthAccount.deleteMany({ where: { userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.authCredential.deleteMany({ where: { userId } });
    await tx.builderProfile.updateMany({
      where: { userId },
      data: { visibility: 'PRIVATE', allowMessages: false, showEmail: false, showPhone: false, headline: null, bio: null, location: null, phone: null, avatarObjectId: null },
    });
    await tx.user.update({ where: { id: userId }, data: { status: 'DELETED', email: `deleted-${userId}@deleted.invalid`, displayName: 'Deleted user' } });
  });
}

// ---------------------------------------------------------------- two-factor authentication

const twoFactorKey = (config: TokenConfig) => config.twoFactorKey ?? config.jwtAccessSecret;

/** Checks an authenticator code, or burns a one-time recovery code. */
async function verifySecondFactor(user: Pick<User, 'id' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'>, code: string, config: TokenConfig): Promise<boolean> {
  if (user.twoFactorSecret && verifyTotp(decryptSecret(user.twoFactorSecret, twoFactorKey(config)), code)) return true;
  const hash = hashRecoveryCode(code);
  if (!user.twoFactorRecoveryCodes.includes(hash)) return false;
  // Remove it only if it is still there, so two concurrent sign-ins cannot both use the same code.
  const result = await prisma.$executeRaw`UPDATE users SET "twoFactorRecoveryCodes" = array_remove("twoFactorRecoveryCodes", ${hash}) WHERE id = ${user.id} AND ${hash} = ANY("twoFactorRecoveryCodes")`;
  return result === 1;
}

async function requirePasswordFor(userId: string, currentPassword: string) {
  const user = await repo.findUserWithCredentialById(userId);
  if (!user || user.status !== 'ACTIVE') throw new ForbiddenError('ACCOUNT_SUSPENDED');
  const hash = user.credential?.passwordHash ?? null;
  if (hash === null) {
    throw new ValidationError('VALIDATION_FAILED', { message: 'This account signs in with Google. Turn on two-step verification in your Google account instead.' });
  }
  if (!(await verifyPassword(hash, currentPassword))) throw new UnauthenticatedError('INVALID_CREDENTIALS');
  return user;
}

export async function startTwoFactorSetup(userId: string, currentPassword: string, config: TokenConfig) {
  const user = await requirePasswordFor(userId, currentPassword);
  if (user.twoFactorEnabled) throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'Two-step verification is already on.' });
  const secret = generateSecret();
  await prisma.user.update({ where: { id: userId }, data: { twoFactorSecret: encryptSecret(secret, twoFactorKey(config)) } });
  return { secret, otpauthUrl: otpauthUrl(secret, user.email) };
}

export async function enableTwoFactor(userId: string, code: string, config: TokenConfig) {
  const user = await repo.findUserWithCredentialById(userId);
  if (!user || user.status !== 'ACTIVE') throw new ForbiddenError('ACCOUNT_SUSPENDED');
  if (user.twoFactorEnabled) throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'Two-step verification is already on.' });
  if (!user.twoFactorSecret) throw new ValidationError('VALIDATION_FAILED', { message: 'Start setup first.' });
  if (!verifyTotp(decryptSecret(user.twoFactorSecret, twoFactorKey(config)), code)) throw new UnauthenticatedError('TWO_FACTOR_INVALID');
  const recoveryCodes = generateRecoveryCodes();
  await prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true, twoFactorRecoveryCodes: recoveryCodes.map(hashRecoveryCode) } });
  return { recoveryCodes };
}

export async function disableTwoFactor(userId: string, input: { currentPassword: string; code: string }, config: TokenConfig) {
  const user = await requirePasswordFor(userId, input.currentPassword);
  if (!user.twoFactorEnabled) return;
  if (!(await verifySecondFactor(user, input.code, config))) throw new UnauthenticatedError('TWO_FACTOR_INVALID');
  await prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorRecoveryCodes: [] } });
}
