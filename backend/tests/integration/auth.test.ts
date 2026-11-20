import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import {
  createLoginRateLimiter,
  createPasswordResetRequestRateLimiter,
  createRateLimiter,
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
const emailChangeCalls: Array<{ to: string; token: string }> = [];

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
  const {findAuthState} = await import('@/modules/auth/session.repository.js');
  const { parseDurationSeconds } = await import('@/lib/duration.js');
  const { prisma: prismaSingleton } = await import('@/lib/prisma.js');

  prisma = prismaSingleton;
  const [identity]=await prisma.$queryRaw<{database:string}[]>`SELECT current_database() AS database`;
  if(identity?.database !== new URL(db.databaseUrl).pathname.slice(1)) throw new Error('Test client is not connected to its disposable database');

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
      async sendEmailChange(email) {
        emailChangeCalls.push(email);
      },
    },
  });

  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
      twoFactor: createRateLimiter(NO_PRACTICAL_LIMIT),
      refresh: createRefreshRateLimiter(NO_PRACTICAL_LIMIT),
      passwordResetRequest: createPasswordResetRequestRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getAuthState: findAuthState,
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
      getAuthState: findAuthState,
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
  emailChangeCalls.length = 0;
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
    expect(typeof refreshFromResponse(res)).toBe('string');
    expect(res.body.data).not.toHaveProperty('refreshToken');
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
    const { res } = await registerUser({ password: 'Password123' });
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
    const oldToken: string = refreshFromResponse(login);

    const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: oldToken });
    expect(res.status).toBe(200);
    expect(refreshFromResponse(res)).not.toBe(oldToken);

    const { hashRefreshToken } = await import('@/lib/refresh-token.js');
    const oldRow = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(oldToken) } });
    expect(oldRow?.revokedAt).not.toBeNull();
    expect(oldRow?.replacedBy).toBeTruthy();
  });

  it('AC-7: an already-rotated token presented again returns 401 REFRESH_TOKEN_REUSED and revokes the whole family', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const firstToken: string = refreshFromResponse(login);

    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstToken });
    expect(rotated.status).toBe(200);
    const secondToken: string = refreshFromResponse(rotated);

    await prisma.refreshToken.updateMany({where:{revokedAt:{not:null}},data:{revokedAt:new Date(Date.now()-6000)}});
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
      .send({ refreshToken: refreshFromResponse(login) });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('429 RATE_LIMITED after 10 presentations of the same token within the window', async () => {
    const isolatedApp = buildIsolatedApp({ refresh: createRefreshRateLimiter({ windowMs: 60_000, limit: 10 }) });
    const { email } = await registerUser({}, isolatedApp);
    const login = await request(isolatedApp).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const token: string = refreshFromResponse(login);

    for (let i = 0; i < 10; i++) {
      await request(isolatedApp).post('/api/v1/auth/refresh').send({ refreshToken: token });
    }
    const res = await request(isolatedApp).post('/api/v1/auth/refresh').send({ refreshToken: token });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('POST /auth/logout', () => {
  it('204 without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/auth/logout').send({ refreshToken: 'x' });
    expect(res.status).toBe(204);
  });

  it('204 and revokes a known token', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const { accessToken } = login.body.data;
    const refreshToken=refreshFromResponse(login);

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

describe('account management', () => {
  async function signIn(label = 'account') {
    const { email } = await registerUser({ email: uniqueEmail(label) });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
  }

  it('PATCH /auth/me requires auth, validates the name and returns the updated profile', async () => {
    expect((await request(app).patch('/api/v1/auth/me').send({ displayName: 'Nobody' })).status).toBe(401);
    const { accessToken } = await signIn();
    expect((await request(app).patch('/api/v1/auth/me').set(authHeader(accessToken)).send({ displayName: 'A' })).status).toBe(422);
    expect((await request(app).patch('/api/v1/auth/me').set(authHeader(accessToken)).send({ displayName: 'Valid Name', role: 'ADMIN' })).status).toBe(422);
    const res = await request(app).patch('/api/v1/auth/me').set(authHeader(accessToken)).send({ displayName: '  Renamed Person  ' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).toContain('Renamed Person');
  });

  it('stores a phone number, and clears it with null', async () => {
    const { accessToken } = await signIn();
    const patch = (body: object) => request(app).patch('/api/v1/auth/me').set(authHeader(accessToken)).send(body);
    const set = await patch({ phone: '+91 98765 43210' });
    expect(set.status).toBe(200);
    expect(set.body.data.phone).toBe('+91 98765 43210');
    expect((await patch({ phone: 'call me maybe' })).status).toBe(422);
    expect((await patch({})).status).toBe(422);
    expect((await patch({ phone: null })).body.data.phone).toBeNull();
  });

  it('changes the email only after the link sent to the new address is used, and only once', async () => {
    const { email, accessToken } = await signIn();
    const request_ = (body: object) => request(app).post('/api/v1/auth/request-email-change').set(authHeader(accessToken)).send(body);
    const newEmail = uniqueEmail('moved');
    expect((await request_({ newEmail, currentPassword: 'definitely-wrong-password' })).status).toBe(401);
    expect((await request_({ newEmail: email, currentPassword: VALID_PASSWORD })).status).toBe(202);
    expect(emailChangeCalls).toHaveLength(0);
    const taken = await registerUser();
    expect((await request_({ newEmail: taken.email, currentPassword: VALID_PASSWORD })).status).toBe(409);

    expect((await request_({ newEmail, currentPassword: VALID_PASSWORD })).status).toBe(202);
    expect(emailChangeCalls).toHaveLength(1);
    expect(emailChangeCalls[0]!.to).toBe(newEmail);
    const before = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));
    expect(before.body.data.email).toBe(email);

    const token = emailChangeCalls[0]!.token;
    expect((await request(app).post('/api/v1/auth/confirm-email-change').send({ token })).status).toBe(200);
    const after = await request(app).get('/api/v1/auth/me').set(authHeader(accessToken));
    expect(after.body.data.email).toBe(newEmail);
    expect((await request(app).post('/api/v1/auth/confirm-email-change').send({ token })).status).toBe(410);
    expect((await request(app).post('/api/v1/auth/login').send({ email: newEmail, password: VALID_PASSWORD })).status).toBe(200);
  });

  it('deactivation needs the typed word and the password, ends sessions, and signing in again reactivates', async () => {
    const { email, accessToken, userId } = await signIn();
    const send = (body: object) => request(app).post('/api/v1/auth/deactivate').set(authHeader(accessToken)).send(body);
    expect((await send({ confirmation: 'DEACTIVATE' })).status).toBe(401);
    expect((await send({ confirmation: 'DEACTIVATE', currentPassword: 'definitely-wrong-password' })).status).toBe(401);
    expect((await send({ confirmation: 'DELETE', currentPassword: VALID_PASSWORD })).status).toBe(422);
    expect((await send({ confirmation: 'DEACTIVATE', currentPassword: VALID_PASSWORD })).status).toBe(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).status).toBe('DEACTIVATED');
    expect((await request(app).get('/api/v1/auth/me').set(authHeader(accessToken))).status).toBe(401);

    const back = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    expect(back.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).status).toBe('ACTIVE');
    expect((await request(app).get('/api/v1/auth/me').set(authHeader(back.body.data.accessToken))).status).toBe(200);
  });

  it('a suspended account cannot sign in and is not reactivated by trying', async () => {
    const { email, userId } = await signIn();
    await prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).status).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).status).toBe('SUSPENDED');
  });

  it('deletion anonymises the account, removes every way in, and frees the email', async () => {
    const { email, accessToken, userId } = await signIn();
    const send = (body: object) => request(app).delete('/api/v1/auth/me').set(authHeader(accessToken)).send(body);
    expect((await send({ confirmation: 'DEACTIVATE', currentPassword: VALID_PASSWORD })).status).toBe(422);
    expect((await send({ confirmation: 'DELETE', currentPassword: 'definitely-wrong-password' })).status).toBe(401);
    expect((await send({ confirmation: 'DELETE', currentPassword: VALID_PASSWORD })).status).toBe(204);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { credential: true } });
    expect(row).toMatchObject({ status: 'DELETED', displayName: 'Deleted user', credential: null });
    expect(row.email).toBe(`deleted-${userId}@deleted.invalid`);
    expect((await request(app).get('/api/v1/auth/me').set(authHeader(accessToken))).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).status).toBe(401);
    expect((await registerUser({ email })).res.status).toBe(201);
  });

  it('a company owner cannot delete the account until ownership has been transferred', async () => {
    const owner = await signIn('owner');
    const second = await signIn('second-owner');
    const company = await prisma.company.create({ data: { slug: `delete-guard-${Date.now()}`, legalName: 'Guard Co', displayName: 'Guard Co' } });
    await prisma.companyMember.create({ data: { companyId: company.id, userId: owner.userId, role: 'OWNER', status: 'ACTIVE' } });
    const attempt = () => request(app).delete('/api/v1/auth/me').set(authHeader(owner.accessToken)).send({ confirmation: 'DELETE', currentPassword: VALID_PASSWORD });

    const blocked = await attempt();
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('SOLE_COMPANY_OWNER');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.userId } })).status).toBe('ACTIVE');

    // What transfer-ownership does: the previous owner becomes an admin and the new owner takes the single OWNER seat.
    await prisma.companyMember.update({ where: { companyId_userId: { companyId: company.id, userId: owner.userId } }, data: { role: 'ADMIN' } });
    await prisma.companyMember.create({ data: { companyId: company.id, userId: second.userId, role: 'OWNER', status: 'ACTIVE' } });
    expect((await attempt()).status).toBe(204);
    expect((await prisma.companyMember.findFirstOrThrow({ where: { companyId: company.id, userId: owner.userId } })).status).toBe('REMOVED');
  });
});

describe('two-step verification', () => {
  async function enroll() {
    const { totpAt } = await import('@/lib/totp.js');
    const { email } = await registerUser({ email: uniqueEmail('twofa') });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const token = login.body.data.accessToken as string;
    const setup = await request(app).post('/api/v1/auth/2fa/setup').set(authHeader(token)).send({ currentPassword: VALID_PASSWORD });
    const enabled = await request(app).post('/api/v1/auth/2fa/enable').set(authHeader(token)).send({ code: totpAt(setup.body.data.secret, Date.now()) });
    return { email, token, secret: setup.body.data.secret as string, setup, enabled, totpAt };
  }

  it('needs the password to start, and the secret is stored encrypted, not in the clear', async () => {
    const { email } = await registerUser({ email: uniqueEmail('twofa-start') });
    const token = (await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).body.data.accessToken as string;
    expect((await request(app).post('/api/v1/auth/2fa/setup').send({ currentPassword: VALID_PASSWORD })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/2fa/setup').set(authHeader(token)).send({ currentPassword: 'definitely-wrong-password' })).status).toBe(401);
    const setup = await request(app).post('/api/v1/auth/2fa/setup').set(authHeader(token)).send({ currentPassword: VALID_PASSWORD });
    expect(setup.status).toBe(200);
    expect(setup.body.data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.body.data.otpauthUrl).toContain('otpauth://totp/Build%20The%20Proof:');
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(row.twoFactorEnabled).toBe(false);
    expect(row.twoFactorSecret?.startsWith('v1:')).toBe(true);
    expect(row.twoFactorSecret).not.toContain(setup.body.data.secret);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).status).toBe(200);
  });

  it('turns on only with a correct code, hands out recovery codes once, and reports the flag on /auth/me', async () => {
    const { email, token, setup, totpAt } = await (async () => {
      const { totpAt } = await import('@/lib/totp.js');
      const { email } = await registerUser({ email: uniqueEmail('twofa-enable') });
      const token = (await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).body.data.accessToken as string;
      const setup = await request(app).post('/api/v1/auth/2fa/setup').set(authHeader(token)).send({ currentPassword: VALID_PASSWORD });
      return { email, token, setup, totpAt };
    })();
    expect((await request(app).post('/api/v1/auth/2fa/enable').set(authHeader(token)).send({ code: '000000' })).body.error.code).toBe('TWO_FACTOR_INVALID');
    const enabled = await request(app).post('/api/v1/auth/2fa/enable').set(authHeader(token)).send({ code: totpAt(setup.body.data.secret, Date.now()) });
    expect(enabled.status).toBe(200);
    expect(enabled.body.data.recoveryCodes).toHaveLength(8);
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(row.twoFactorEnabled).toBe(true);
    expect(row.twoFactorRecoveryCodes).toHaveLength(8);
    for (const code of enabled.body.data.recoveryCodes as string[]) expect(row.twoFactorRecoveryCodes).not.toContain(code);
    expect((await request(app).get('/api/v1/auth/me').set(authHeader(token))).body.data.twoFactorEnabled).toBe(true);
    expect((await request(app).post('/api/v1/auth/2fa/setup').set(authHeader(token)).send({ currentPassword: VALID_PASSWORD })).status).toBe(409);
  });

  it('asks for the code after a correct password, rejects wrong ones, and lets a recovery code in exactly once', async () => {
    const { email, secret, enabled, totpAt } = await enroll();
    const login = (extra: object = {}) => request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD, ...extra });
    const wrongPassword = await request(app).post('/api/v1/auth/login').send({ email, password: 'definitely-wrong-password' });
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    const missing = await login();
    expect(missing.status).toBe(401);expect(missing.body.error.code).toBe('TWO_FACTOR_REQUIRED');
    expect((await login({ otp: '123456' })).body.error.code).toBe('TWO_FACTOR_INVALID');
    expect((await login({ otp: totpAt(secret, Date.now()) })).status).toBe(200);

    const [first, second] = enabled.body.data.recoveryCodes as string[];
    expect((await login({ otp: first })).status).toBe(200);
    expect((await login({ otp: first })).body.error.code).toBe('TWO_FACTOR_INVALID');
    expect((await login({ otp: second!.toUpperCase() })).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).twoFactorRecoveryCodes).toHaveLength(6);
  });

  it('turns off only with the password and a valid code, and clears everything', async () => {
    const { email, token, secret, totpAt } = await enroll();
    const disable = (body: object) => request(app).post('/api/v1/auth/2fa/disable').set(authHeader(token)).send(body);
    expect((await disable({ currentPassword: 'definitely-wrong-password', code: totpAt(secret, Date.now()) })).status).toBe(401);
    expect((await disable({ currentPassword: VALID_PASSWORD, code: '000000' })).body.error.code).toBe('TWO_FACTOR_INVALID');
    expect((await disable({ currentPassword: VALID_PASSWORD, code: totpAt(secret, Date.now()) })).status).toBe(204);
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(row).toMatchObject({ twoFactorEnabled: false, twoFactorSecret: null, twoFactorRecoveryCodes: [] });
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD })).status).toBe(200);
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
    const { accessToken } = login.body.data;
    const refreshToken=refreshFromResponse(login);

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
      .send({ currentPassword: VALID_PASSWORD, newPassword: 'Password123' });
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

  it('410 PASSWORD_RESET_EXPIRED for an already-consumed token', async () => {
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
    expect(second.body.error.code).toBe('PASSWORD_RESET_EXPIRED');
  });

  it('410 PASSWORD_RESET_EXPIRED for an expired token', async () => {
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
    expect(res.body.error.code).toBe('PASSWORD_RESET_EXPIRED');
  });

  it('422 PASSWORD_TOO_WEAK for a common newPassword', async () => {
    const { email } = await registerUser();
    await request(app).post('/api/v1/auth/request-password-reset').send({ email });

    const res = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: emailCalls[0]!.resetToken, newPassword: 'Password123' });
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

function refreshFromResponse(response:{headers:Record<string,unknown>}) {
 const cookies=response.headers['set-cookie'];
 const cookie=(Array.isArray(cookies)?cookies:[cookies]).find(c=>typeof c==='string'&&c.startsWith('refreshToken='));
 expect(cookie).toContain('HttpOnly');
 if(typeof cookie!=='string')throw new Error('Missing refresh cookie');
 return decodeURIComponent(cookie.split(';')[0]!.slice('refreshToken='.length));
}


describe('session isolation and concurrent refresh', () => {
  it('allows expired access logout and invalidates the current session immediately', async () => {
    const {email}=await registerUser();
    const login=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    const access=login.body.data.accessToken;
    const response=await request(app).post('/api/v1/auth/logout').set('Authorization','Bearer expired').send({refreshToken:refreshFromResponse(login)});
    expect(response.status).toBe(204);
    expect(response.headers['set-cookie']).toBeDefined();
    expect((await request(app).get('/api/v1/auth/me').set('Authorization',`Bearer ${access}`)).status).toBe(401);
  });
  it('serializes simultaneous refreshes and keeps the winner usable', async () => {
    const {email}=await registerUser();
    const login=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    const token=refreshFromResponse(login);
    const responses=await Promise.all([request(app).post('/api/v1/auth/refresh').send({refreshToken:token}),request(app).post('/api/v1/auth/refresh').send({refreshToken:token})]);
    expect(responses.map(r=>r.status).sort()).toEqual([200,409]);
    const winner=responses.find(r=>r.status===200)!;
    expect(responses.find(r=>r.status===409)!.body.error.code).toBe('REFRESH_IN_PROGRESS');
    expect((await request(app).post('/api/v1/auth/refresh').send({refreshToken:refreshFromResponse(winner)})).status).toBe(200);
  });
  it('revokes replayed sessions without revoking other sessions', async () => {
    const {email}=await registerUser();
    const first=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    const other=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    await request(app).post('/api/v1/auth/refresh').send({refreshToken:refreshFromResponse(first)});
    await prisma.refreshToken.updateMany({where:{revokedAt:{not:null}},data:{revokedAt:new Date(Date.now()-6000)}});
    expect((await request(app).post('/api/v1/auth/refresh').send({refreshToken:refreshFromResponse(first)})).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization',`Bearer ${first.body.data.accessToken}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh').send({refreshToken:refreshFromResponse(other)})).status).toBe(200);
  });
  it('checks current account status on every request', async () => {
    const {email}=await registerUser();
    const login=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    await prisma.user.update({where:{email},data:{status:'SUSPENDED'}});
    expect((await request(app).get('/api/v1/auth/me').set('Authorization',`Bearer ${login.body.data.accessToken}`)).status).toBe(401);
  });
  it('cannot resurrect a session by racing logout with refresh', async () => {
    const {email}=await registerUser();
    const login=await request(app).post('/api/v1/auth/login').send({email,password:VALID_PASSWORD});
    const token=refreshFromResponse(login);
    const [,rotation]=await Promise.all([request(app).post('/api/v1/auth/logout').send({refreshToken:token}),request(app).post('/api/v1/auth/refresh').send({refreshToken:token})]);
    if(rotation.status===200)expect((await request(app).post('/api/v1/auth/refresh').send({refreshToken:refreshFromResponse(rotation)})).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization',`Bearer ${login.body.data.accessToken}`)).status).toBe(401);
  });
});

describe('outbox leases',()=>{
  it('commits the claim before SMTP and only one worker can deliver it',async()=>{
    const {deliverNextEmail}=await import('@/lib/email/outbox.js');
    const {createLogger}=await import('@/lib/logger.js');
    const logger=createLogger({},new Writable({write(_c,_e,cb){cb();}}));
    const row=await prisma.emailOutbox.create({data:{recipient:'test@example.com',subject:'test',body:'secret'}});
    let calls=0;
    const send=async()=>{calls++;expect((await db.prisma.emailOutbox.findUniqueOrThrow({where:{id:row.id}})).lockedBy).not.toBeNull();await new Promise(resolve=>setTimeout(resolve,50));};
    await Promise.all([deliverNextEmail(send,logger),deliverNextEmail(send,logger)]);
    expect(calls).toBe(1);
    expect((await prisma.emailOutbox.findUniqueOrThrow({where:{id:row.id}})).body).toBe('');
    await prisma.emailOutbox.deleteMany();
  });
  it('recovers expired claims and records retry exhaustion',async()=>{
    const {deliverNextEmail}=await import('@/lib/email/outbox.js');
    const {createLogger}=await import('@/lib/logger.js');
    const logger=createLogger({},new Writable({write(_c,_e,cb){cb();}}));
    const row=await prisma.emailOutbox.create({data:{recipient:'test@example.com',subject:'test',body:'secret',attempts:9,lockedBy:'dead-worker',lockedUntil:new Date(Date.now()-1000)}});
    await deliverNextEmail(async()=>{throw new Error('timeout');},logger);
    const failed=await prisma.emailOutbox.findUniqueOrThrow({where:{id:row.id}});
    expect(failed.attempts).toBe(10);expect(failed.lockedBy).toBeNull();expect(failed.sentAt).toBeNull();
    expect(await deliverNextEmail(async()=>{},logger)).toBe(false);
    await prisma.emailOutbox.deleteMany();
  });
});

describe('sliding session and role hint cookie', () => {
  const cookieOf = (response: { headers: Record<string, unknown> }, name: string) => {
    const cookies = response.headers['set-cookie'];
    return (Array.isArray(cookies) ? cookies : [cookies]).find(c => typeof c === 'string' && c.startsWith(`${name}=`)) as string | undefined;
  };
  const THIRTY_DAYS_MS = 30 * 24 * 3600 * 1000;

  it('sign-in sets a readable role hint for the matching app, alongside the HttpOnly refresh cookie', async () => {
    const { email } = await registerUser({ role: 'COMPANY_USER' });
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    expect(login.status).toBe(200);
    const hint = cookieOf(login, 'btp_role')!;
    expect(hint).toMatch(/^btp_role=company;/);
    expect(hint).not.toContain('HttpOnly');
    expect(cookieOf(login, 'refreshToken')).toContain('HttpOnly');

    const builder = await registerUser({ role: 'BUILDER' });
    const builderLogin = await request(app).post('/api/v1/auth/login').send({ email: builder.email, password: VALID_PASSWORD });
    expect(cookieOf(builderLogin, 'btp_role')).toMatch(/^btp_role=user;/);
  });

  it('refreshing pushes the session expiry a full 30 days out, so activity keeps people signed in', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const userId = login.body.data.user.id as string;
    // Make the session nearly expired, as if the 30 days given at sign-in were almost used up.
    await prisma.authSession.updateMany({ where: { userId }, data: { expiresAt: new Date(Date.now() + 60_000) } });

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: refreshFromResponse(login) });
    expect(refreshed.status).toBe(200);
    expect(cookieOf(refreshed, 'btp_role')).toMatch(/^btp_role=user;/);
    // Registration and sign-in each opened a session; only the one that was refreshed is extended.
    const session = await prisma.authSession.findFirstOrThrow({ where: { userId }, orderBy: { expiresAt: 'desc' } });
    expect(session.expiresAt.getTime() - Date.now()).toBeGreaterThan(THIRTY_DAYS_MS - 60_000);
    expect(session.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(THIRTY_DAYS_MS);
  });

  it('a session left idle past its expiry cannot be refreshed, and the failed refresh clears the hint', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const userId = login.body.data.user.id as string;
    await prisma.authSession.updateMany({ where: { userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: refreshFromResponse(login) });
    expect(refreshed.status).toBe(401);
    expect(cookieOf(refreshed, 'btp_role')).toMatch(/^btp_role=;/);
  });

  it('logout clears both cookies', async () => {
    const { email } = await registerUser();
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
    const out = await request(app).post('/api/v1/auth/logout').send({ refreshToken: refreshFromResponse(login) });
    expect(out.status).toBe(204);
    expect(cookieOf(out, 'btp_role')).toMatch(/^btp_role=;/);
    expect(cookieOf(out, 'refreshToken')).toMatch(/^refreshToken=;/);
  });
});
