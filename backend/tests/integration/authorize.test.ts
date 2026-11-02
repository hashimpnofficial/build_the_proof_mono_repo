import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let app: Express;

const VALID_PASSWORD = 'correct-horse-battery-staple';

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;

  const { loadEnv } = await import('@/config/env.js');
  const { createLogger } = await import('@/lib/logger.js');
  const { createServer } = await import('@/server.js');
  const { createPrismaCheckDb } = await import('@/health/check-db.js');
  const { createAuthController } = await import('@/modules/auth/auth.controller.js');
  const { createAuthRoutes } = await import('@/modules/auth/auth.routes.js');
  const authRepo = await import('@/modules/auth/auth.repository.js');
  const { findActiveMemberships } = await import('@/lib/memberships.js');
  const { parseDurationSeconds } = await import('@/lib/duration.js');
  const { prisma: prismaSingleton } = await import('@/lib/prisma.js');
  const { requireAuth, requirePlatformRole, requireCompanyRole } = await import('@/middleware/authorize.js');
  const {
    createRegisterRateLimiter,
    createLoginRateLimiter,
    createRefreshRateLimiter,
    createPasswordResetRequestRateLimiter,
  } = await import('@/middleware/rate-limit.js');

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
    emailSender: { async sendPasswordReset() {}, async sendEmailChange() {} },
  });

  const noLimit = { windowMs: 60_000, limit: 100_000 };
  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(noLimit),
      login: createLoginRateLimiter(noLimit),
      refresh: createRefreshRateLimiter(noLimit),
      passwordResetRequest: createPasswordResetRequestRateLimiter(noLimit),
    }),
  );

  // A small demo router, test-only, exercising the generic authorize.ts gates end to end.
  const demo = Router();
  demo.get('/auth-required', requireAuth, (_req, res) => res.status(200).json({ ok: true }));
  demo.get('/admin-only', requirePlatformRole('PARTNER'), (_req, res) => res.status(200).json({ ok: true }));
  demo.get('/companies/:companyId/viewer', requireCompanyRole('VIEWER'), (_req, res) =>
    res.status(200).json({ ok: true }),
  );
  demo.get('/companies/:companyId/owner', requireCompanyRole('OWNER'), (_req, res) =>
    res.status(200).json({ ok: true }),
  );
  apiRoutes.use('/_demo', demo);

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
    getMemberships: (userId) => findActiveMemberships(userId),
    routes: apiRoutes,
  });
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "company_members", "companies", "password_reset_tokens", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

async function registerAndLogin(overrides: { role?: 'PARTNER' } = {}) {
  const email = uniqueEmail('user');
  // 'PARTNER' cannot be self-assigned at registration (ticket 001 AC-2) — always
  // register as the BUILDER default, then promote directly for this fixture.
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });

  if (overrides.role === 'PARTNER') {
    await prisma.user.update({ where: { email }, data: { role: 'PARTNER' } });
  }

  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

let companySeq = 0;
async function seedCompany() {
  companySeq += 1;
  return prisma.company.create({
    data: { legalName: `Test Co ${companySeq}`, displayName: `Test Co ${companySeq}`, slug: `test-co-${companySeq}` },
  });
}

describe('requireAuth (AC-1)', () => {
  it('401 UNAUTHENTICATED with no Authorization header', async () => {
    const res = await request(app).get('/api/v1/_demo/auth-required');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('passes with a valid token', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app).get('/api/v1/_demo/auth-required').set(authHeader(accessToken));
    expect(res.status).toBe(200);
  });
});

describe('requirePlatformRole (AC-2)', () => {
  it('403 FORBIDDEN for a valid token with the wrong platform role', async () => {
    const { accessToken } = await registerAndLogin(); // BUILDER by default
    const res = await request(app).get('/api/v1/_demo/admin-only').set(authHeader(accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('passes for the required platform role', async () => {
    const { accessToken } = await registerAndLogin({ role: 'PARTNER' });
    const res = await request(app).get('/api/v1/_demo/admin-only').set(authHeader(accessToken));
    expect(res.status).toBe(200);
  });
});

describe('requireCompanyRole (AC-3, AC-4)', () => {
  it('AC-3: 403 COMPANY_FORBIDDEN for a user with no membership in the company', async () => {
    const { accessToken } = await registerAndLogin();
    const company = await seedCompany();

    const res = await request(app)
      .get(`/api/v1/_demo/companies/${company.id}/viewer`)
      .set(authHeader(accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('a platform role never substitutes for company membership', async () => {
    const { accessToken } = await registerAndLogin({ role: 'PARTNER' });
    const company = await seedCompany();

    const res = await request(app)
      .get(`/api/v1/_demo/companies/${company.id}/owner`)
      .set(authHeader(accessToken));
    expect(res.status).toBe(403);
  });

  it('passes for an active member meeting the rank floor', async () => {
    const { accessToken, userId } = await registerAndLogin();
    const company = await seedCompany();
    await prisma.companyMember.create({ data: { userId, companyId: company.id, role: 'RECRUITER' } });

    const res = await request(app)
      .get(`/api/v1/_demo/companies/${company.id}/viewer`)
      .set(authHeader(accessToken));
    expect(res.status).toBe(200);
  });
});

describe('membership revocation takes effect immediately (AC-5)', () => {
  it('a still-valid access token loses company access the instant the membership row is deactivated', async () => {
    const { accessToken, userId } = await registerAndLogin();
    const company = await seedCompany();
    const membership = await prisma.companyMember.create({
      data: { userId, companyId: company.id, role: 'VIEWER' },
    });

    const before = await request(app)
      .get(`/api/v1/_demo/companies/${company.id}/viewer`)
      .set(authHeader(accessToken));
    expect(before.status).toBe(200);

    // Removed from the company — no logout, no token refresh, same 15-minute access token.
    await prisma.companyMember.update({ where: { id: membership.id }, data: { status: 'REMOVED' } });

    const after = await request(app)
      .get(`/api/v1/_demo/companies/${company.id}/viewer`)
      .set(authHeader(accessToken));
    expect(after.status).toBe(403);
    expect(after.body.error.code).toBe('COMPANY_FORBIDDEN');
  });
});
