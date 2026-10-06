import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import {
  createLoginRateLimiter,
  createPasswordResetRequestRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
} from '@/middleware/rate-limit.js';
import type { AuthRateLimiters } from '@/modules/auth/auth.routes.js';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let app: Express;
let buildIsolatedApp: (rateLimiters: AuthRateLimiters) => Express;

interface RecordedEmail {
  to: string;
  resetToken: string;
  expiresAt: Date;
}
const emailCalls: RecordedEmail[] = [];

// Generous — real limits are covered by the dedicated 429 tests below, which build
// their own isolated app. Sharing one app across dozens of functional-test requests
// would otherwise trip the production register/login/refresh/reset-request limiters.
const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };

const VALID_PASSWORD = 'correct-horse-battery-staple';

beforeAll(async () => {
  db = await startTestDatabase();
  // Setting this before any app module is imported (dynamic import, below) lets the
  // lib/prisma.js singleton those modules construct pick up this container's URL.
  process.env.DATABASE_URL = db.databaseUrl;

  const { loadEnv } = await import('@/config/env.js');
  const { createLogger } = await import('@/lib/logger.js');
  const { createServer } = await import('@/server.js');
  const { createPrismaCheckDb } = await import('@/health/check-db.js');
  const { createAuthController } = await import('@/modules/auth/auth.controller.js');
  const { createAuthRoutes } = await import('@/modules/auth/auth.routes.js');
  const authRepo = await import('@/modules/auth/auth.repository.js');
  const { parseDurationSeconds } = await import('@/lib/duration.js');
  const { prisma: prismaSingleton } = await import('@/lib/prisma.js');

  prisma = prismaSingleton;

  const env = loadEnv({
    DATABASE_URL: db.databaseUrl,
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: '100000',
  } as NodeJS.ProcessEnv);

  const logger = createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));

  const authController = createAuthController({
    tokenConfig: {
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      accessTokenTtlSeconds: parseDurationSeconds(env.ACCESS_TOKEN_TTL),
      refreshTokenTtlSeconds: parseDurationSeconds(env.REFRESH_TOKEN_TTL),
    },
    emailSender: {
      async sendPasswordReset(email) {
        emailCalls.push(email);
      },
    },
  });

  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
      refresh: createRefreshRateLimiter(NO_PRACTICAL_LIMIT),
      passwordResetRequest: createPasswordResetRequestRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
    routes: apiRoutes,
  });

  buildIsolatedApp = (rateLimiters) => {
    const routes = Router();
    routes.use('/auth', createAuthRoutes(authController, rateLimiters));
    return createServer({
      env,
      logger,
      checkDb: createPrismaCheckDb(prisma),
      getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
      routes,
    });
  };
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "password_reset_tokens", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
  emailCalls.length = 0;
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

async function registerUser(
  overrides: Partial<{ email: string; password: string; displayName: string; role: string }> = {},
  targetApp: Express = app,
) {
  const email = overrides.email ?? uniqueEmail('user');
  const res = await request(targetApp)
    .post('/api/v1/auth/register')
    .send({
      email,
      password: overrides.password ?? VALID_PASSWORD,
      displayName: overrides.displayName ?? 'Test User',
      ...(overrides.role ? { role: overrides.role } : {}),
    });
  return { res, email };
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

describe('POST /auth/register', () => {
  it('AC-1: valid payload creates the user and returns access + refresh tokens', async () => {
    const { res, email } = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe(email);
    expect(res.body.data.user.role).toBe('BUILDER');
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(typeof res.body.data.refreshToken).toBe('string');
    expect(res.body.data.expiresIn).toBe(900);
  });

  it.each(['ADMIN', 'MENTOR', 'PARTNER'])(
    'AC-2: role "%s" is rejected with 422, not silently downgraded',
    async (role) => {
      const { res } = await registerUser({ role });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    },
  );

  it('409 EMAIL_ALREADY_REGISTERED on a duplicate email', async () => {
    const email = uniqueEmail('dup');
    await registerUser({ email });
    const { res } = await registerUser({ email });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('422 PASSWORD_TOO_WEAK on a common password', async () => {
    const { res } = await registerUser({ password: 'unbelievable' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PASSWORD_TOO_WEAK');
  });

  it('422 VALIDATION_FAILED on a malformed body', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ email: 'not-an-email' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('429 RATE_LIMITED after 3 requests from the same IP within the window', async () => {
    const isolatedApp = buildIsolatedApp({ register: createRegisterRateLimiter({ windowMs: 60_000, limit: 3 }) });
    const email = uniqueEmail('rl');
    await registerUser({ email }, isolatedApp);
    await registerUser({ email }, isolatedApp); // 409, still counts
    await registerUser({ email }, isolatedApp); // 409, still counts
    const { res } = await registerUser({ email }, isolatedApp);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('POST /auth/login', () => {
  it('AC-3: correct email, wrong password returns 401 INVALID_CREDENTIALS', async () => {
    const { email } = await registerUser();
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'totally-wrong-pw' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('AC-4: a nonexistent email returns the identical 401 INVALID_CREDENTIALS', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: uniqueEmail('ghost'), password: 'whatever-password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('AC-5: a suspended user gets 403 ACCOUNT_SUSPENDED', async () => {
    const { email } = await registerUser();
    await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });

    const res = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('a correct login returns 200 with tokens', async () => {
    const { email } = await registerUser();
    const res = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.data.accessToken).toBe('string');
  });

  it('429 RATE_LIMITED after 5 attempts for the same IP+email within the window', async () => {
    const isolatedApp = buildIsolatedApp({ login: createLoginRateLimiter({ windowMs: 60_000, limit: 5 }) });
    const { email } = await registerUser({}, isolatedApp);
    for (let i = 0; i < 5; i++) {
      await request(isolatedApp).post('/api/v1/auth/login').send({ email, password: 'wrong' });
    }
    const res = await request(isolatedApp).post('/api/v1/auth/login').send({ email, password: 'wrong' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('POST /auth/refresh', () => {
  it('AC-6: a valid token rotates — new pair issued, old marked revokedAt + replacedBy', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const oldToken: string = login.body.data.refreshToken;

    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: oldToken });
    expect(res.status).toBe(200);
    expect(res.body.data.refreshToken).not.toBe(oldToken);

    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    const oldRow = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(oldToken) } });
    expect(oldRow?.revokedAt).not.toBeNull();
    expect(oldRow?.replacedBy).toBeTruthy();
  });

  it('AC-7: an already-rotated token presented again returns 401 REFRESH_TOKEN_REUSED and revokes the whole family', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const firstToken: string = login.body.data.refreshToken;

    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstToken });
    expect(rotated.status).toBe(200);
    const secondToken: string = rotated.body.data.refreshToken;

    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // The whole family, including the second (legitimately rotated) token, is now dead.
    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    const secondRow = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(secondToken) } });
    expect(secondRow?.revokedAt).not.toBeNull();

    const reuseSecond = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: secondToken });
    expect(reuseSecond.status).toBe(401);
  });

  it('401 REFRESH_TOKEN_INVALID for an unknown token', async () => {
    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: 'never-issued-token' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('403 ACCOUNT_SUSPENDED for a token whose user was suspended since issue', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    await prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('429 RATE_LIMITED after 10 presentations of the same token within the window', async () => {
    const isolatedApp = buildIsolatedApp({ refresh: createRefreshRateLimiter({ windowMs: 60_000, limit: 10 }) });
    const { email } = await registerUser({}, isolatedApp);
    const login = await request(isolatedApp).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const token: string = login.body.data.refreshToken;

    for (let i = 0; i < 10; i++) {
      await request(isolatedApp).post('/api/v1/auth/refresh').send({ refreshToken: token });
    }
    const res = await request(isolatedApp).post('/api/v1/auth/refresh').send({ refreshToken: token });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('POST /auth/logout', () => {
  it('401 UNAUTHENTICATED without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/auth/logout').send({ refreshToken: 'x' });
    expect(res.status).toBe(401);
  });

  it('204 and revokes a known token', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken, refreshToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set(authHeader(accessToken))
      .send({ refreshToken });
    expect(res.status).toBe(204);

    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(refreshToken) } });
    expect(row?.revokedAt).not.toBeNull();
  });

  it('204 (idempotent) for an unknown token', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set(authHeader(login.body.data.accessToken))
      .send({ refreshToken: 'never-issued' });
    expect(res.status).toBe(204);
  });
});

describe('POST /auth/logout-all', () => {
  it('401 UNAUTHENTICATED without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/auth/logout-all');
    expect(res.status).toBe(401);
  });

  it('204, revokes every token, and invalidates the access token used to call it', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;

    const res = await request(app).post('/api/v1/auth/logout-all').set(authHeader(accessToken));
    expect(res.status).toBe(204);

    // The very access token used to call logout-all must now be dead too.
    const me = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));
    expect(me.status).toBe(401);
  });
});

describe('GET /auth/me', () => {
  it('401 UNAUTHENTICATED without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('AC-10: two calls in a row each return the correct data from one clean call', async () => {
    const { email } = await registerUser({ displayName: 'Aisha Khan' });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;

    const first = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));
    const second = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.data.email).toBe(email);
    expect(second.body.data.email).toBe(email);
    expect(first.body.data.displayName).toBe('Aisha Khan');
    expect(first.body.data.builderProfile).toBeNull();
    expect(first.body.data.companyMemberships).toEqual([]);
  });
});

describe('POST /auth/survey', () => {
  it('401 UNAUTHENTICATED without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/auth/survey').send({ heardAboutSource: 'SEARCH_ENGINE' });
    expect(res.status).toBe(401);
  });

  it('records a non-OTHER source and is reflected on the next GET /auth/me', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/survey')
      .set(authHeader(accessToken))
      .send({ heardAboutSource: 'FRIEND_REFERRAL' });

    expect(res.status).toBe(200);
    expect(res.body.data.heardAboutSource).toBe('FRIEND_REFERRAL');
  });

  it('422 when heardAboutSource is OTHER without heardAboutOther', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/survey')
      .set(authHeader(accessToken))
      .send({ heardAboutSource: 'OTHER' });

    expect(res.status).toBe(422);
  });

  it('accepts OTHER with a heardAboutOther value', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/survey')
      .set(authHeader(accessToken))
      .send({ heardAboutSource: 'OTHER', heardAboutOther: 'A friend showed me a proof' });

    expect(res.status).toBe(200);
    expect(res.body.data.heardAboutOther).toBe('A friend showed me a proof');
  });
});

describe('POST /auth/change-password', () => {
  it('401 UNAUTHENTICATED without a Bearer token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: 'x', newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(401);
  });

  it('AC-8: correct current password succeeds and revokes every refresh token, including invalidating the access token used here', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken, refreshToken } = login.body.data;

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(accessToken))
      .send({ currentPassword: VALID_PASSWORD, newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(204);

    // Same access token, now stale (tokenVersion bumped).
    const me = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));
    expect(me.status).toBe(401);

    // The refresh token used to authenticate this very session is revoked too.
    const refreshAttempt = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshAttempt.status).toBe(401);

    // The new password works; the old one doesn't.
    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'a-different-long-passphrase' });
    expect(newLogin.status).toBe(200);
    const oldLogin = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    expect(oldLogin.status).toBe(401);
  });

  it('401 INVALID_CREDENTIALS for a wrong current password', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(login.body.data.accessToken))
      .send({ currentPassword: 'wrong-current-password', newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('422 VALIDATION_FAILED when newPassword equals currentPassword', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(login.body.data.accessToken))
      .send({ currentPassword: VALID_PASSWORD, newPassword: VALID_PASSWORD });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('422 PASSWORD_TOO_WEAK for a common newPassword', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set(authHeader(login.body.data.accessToken))
      .send({ currentPassword: VALID_PASSWORD, newPassword: 'unbelievable' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PASSWORD_TOO_WEAK');
  });
});

describe('POST /auth/request-password-reset', () => {
  it('AC-9: a nonexistent email returns 204 and sends nothing', async () => {
    const res = await request(app)
      .post('/api/v1/auth/request-password-reset')
      .send({ email: uniqueEmail('ghost') });
    expect(res.status).toBe(204);
    expect(emailCalls).toHaveLength(0);
  });

  it('an existing email returns 204 and emails a token whose hash (not plaintext) is stored', async () => {
    const { email } = await registerUser();
    const res = await request(app).post('/api/v1/auth/request-password-reset').send({ email });
    expect(res.status).toBe(204);
    expect(emailCalls).toHaveLength(1);
    expect(emailCalls[0]!.to).toBe(email);

    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    const stored = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashRefreshToken(emailCalls[0]!.resetToken) },
    });
    expect(stored).not.toBeNull();
  });

  it('429 RATE_LIMITED after 3 requests for the same email within the window', async () => {
    const isolatedApp = buildIsolatedApp({
      passwordResetRequest: createPasswordResetRequestRateLimiter({ windowMs: 60_000, limit: 3 }),
    });
    const { email } = await registerUser({}, isolatedApp);
    await request(isolatedApp).post('/api/v1/auth/request-password-reset').send({ email });
    await request(isolatedApp).post('/api/v1/auth/request-password-reset').send({ email });
    await request(isolatedApp).post('/api/v1/auth/request-password-reset').send({ email });
    const res = await request(isolatedApp).post('/api/v1/auth/request-password-reset').send({ email });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('POST /auth/reset-password', () => {
  it('404 NOT_FOUND for a token that never existed', async () => {
    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'never-issued', newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('410 INVITE_EXPIRED for an already-consumed token', async () => {
    const { email } = await registerUser();
    await request(app).post('/api/v1/auth/request-password-reset').send({ email });
    const token = emailCalls[0]!.resetToken;

    const first = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'a-different-long-passphrase' });
    expect(first.status).toBe(204);

    const second = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'yet-another-long-passphrase' });
    expect(second.status).toBe(410);
    expect(second.body.error.code).toBe('INVITE_EXPIRED');
  });

  it('410 INVITE_EXPIRED for an expired token', async () => {
    const { email } = await registerUser();
    await request(app).post('/api/v1/auth/request-password-reset').send({ email });
    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    await prisma.passwordResetToken.update({
      where: { tokenHash: hashRefreshToken(emailCalls[0]!.resetToken) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: emailCalls[0]!.resetToken, newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('INVITE_EXPIRED');
  });

  it('422 PASSWORD_TOO_WEAK for a common newPassword', async () => {
    const { email } = await registerUser();
    await request(app).post('/api/v1/auth/request-password-reset').send({ email });

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: emailCalls[0]!.resetToken, newPassword: 'unbelievable' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PASSWORD_TOO_WEAK');
  });

  it('a valid token resets the password, revokes every session, and consumes the token', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });

    await request(app).post('/api/v1/auth/request-password-reset').send({ email });
    const token = emailCalls[0]!.resetToken;

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'a-different-long-passphrase' });
    expect(res.status).toBe(204);

    // Old session dead.
    const me = await request(app).get('/api/v1/auth/me').set(authHeader(login.body.data.accessToken));
    expect(me.status).toBe(401);

    // New password works.
    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'a-different-long-passphrase' });
    expect(newLogin.status).toBe(200);
  });
});
