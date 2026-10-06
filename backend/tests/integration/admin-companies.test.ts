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
  const { createAdminCompanyController } = await import('@/modules/company/admin-company.controller.js');
  const { createAdminCompanyService } = await import('@/modules/company/admin-company.service.js');
  const { createAdminCompanyRoutes } = await import('@/modules/company/admin-company.routes.js');
  const { createCompanyVerificationController } = await import('@/modules/company/company-verification.controller.js');
  const { createRegisterRateLimiter, createLoginRateLimiter } = await import('@/middleware/rate-limit.js');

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
    emailSender: { async sendPasswordReset() {} },
  });

  const adminCompanyController = createAdminCompanyController({
    adminCompanyService: createAdminCompanyService(),
  });
  const verificationController = createCompanyVerificationController({
    fileService: {
      createUpload: async () => { throw new Error('not used in this test suite'); },
      completeUpload: async () => { throw new Error('not used in this test suite'); },
    },
  });

  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };

  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use(createAdminCompanyRoutes(adminCompanyController, verificationController));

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
    'TRUNCATE TABLE "company_members", "companies", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin(overrides: { role?: 'ADMIN' } = {}) {
  const email = uniqueEmail('user');
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });
  if (overrides.role === 'ADMIN') {
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  }
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

let companySeq = 0;
async function seedCompany(overrides: Partial<{ displayName: string; legalName: string; verificationStatus: string; isSuspended: boolean }> = {}) {
  companySeq += 1;
  return prisma.company.create({
    data: {
      legalName: overrides.legalName ?? `Test Co ${companySeq}`,
      displayName: overrides.displayName ?? `Test Co ${companySeq}`,
      slug: `test-co-${companySeq}`,
      verificationStatus: (overrides.verificationStatus as never) ?? 'UNVERIFIED',
      isSuspended: overrides.isSuspended ?? false,
    },
  });
}

describe('GET /admin/companies', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/admin/companies');
    expect(res.status).toBe(401);
  });

  it('AC-2: 403 for a non-admin authenticated user', async () => {
    const user = await registerAndLogin();
    const res = await request(app).get('/api/v1/admin/companies').set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
  });

  it('AC-1: filters by verificationStatus, each row carrying counts', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    await seedCompany({ verificationStatus: 'UNVERIFIED' });
    const pending = await seedCompany({ verificationStatus: 'PENDING' });

    const res = await request(app)
      .get('/api/v1/admin/companies?verificationStatus=PENDING')
      .set(authHeader(admin.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(pending.id);
    expect(res.body.data[0].counts).toEqual({ members: 0, opportunities: 0, publishedOpportunities: 0, applications: 0 });
  });

  it('AC-3: q trigram-matches "Orbit Commerce"', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    const orbit = await seedCompany({ displayName: 'Orbit Commerce', legalName: 'Orbit Commerce Pvt Ltd' });
    await seedCompany({ displayName: 'Unrelated Co' });

    const res = await request(app).get('/api/v1/admin/companies?q=orbit').set(authHeader(admin.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(orbit.id);
  });

  it('AC-4: 422 for an unrecognized filter parameter, not silently ignored', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    const res = await request(app).get('/api/v1/admin/companies?status=PENDING').set(authHeader(admin.accessToken));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('serves both v2 Super Admin pages as one endpoint: no filter (All Companies) vs a status filter (Pending/Verified)', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    await seedCompany({ verificationStatus: 'UNVERIFIED' });
    await seedCompany({ verificationStatus: 'PENDING' });

    const all = await request(app).get('/api/v1/admin/companies').set(authHeader(admin.accessToken));
    expect(all.body.data).toHaveLength(2);

    const pendingOnly = await request(app)
      .get('/api/v1/admin/companies?verificationStatus=PENDING')
      .set(authHeader(admin.accessToken));
    expect(pendingOnly.body.data).toHaveLength(1);
  });

  it('includes the owner on each row', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    const owner = await prisma.user.create({ data: { email: 'owner@example.com', displayName: 'Ravi Kulkarni' } });
    const company = await seedCompany();
    await prisma.companyMember.create({ data: { companyId: company.id, userId: owner.id, role: 'OWNER' } });

    const res = await request(app).get('/api/v1/admin/companies').set(authHeader(admin.accessToken));
    expect(res.body.data[0].owner).toEqual({ id: owner.id, displayName: 'Ravi Kulkarni', email: 'owner@example.com' });
  });

  it('paginates with a stable cursor', async () => {
    const admin = await registerAndLogin({ role: 'ADMIN' });
    for (let i = 0; i < 3; i++) await seedCompany();

    const first = await request(app).get('/api/v1/admin/companies?limit=2').set(authHeader(admin.accessToken));
    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta.hasMore).toBe(true);

    const second = await request(app)
      .get(`/api/v1/admin/companies?limit=2&cursor=${encodeURIComponent(first.body.meta.nextCursor)}`)
      .set(authHeader(admin.accessToken));
    expect(second.body.data).toHaveLength(1);
    expect(second.body.meta.hasMore).toBe(false);

    const ids = [...first.body.data, ...second.body.data].map((c: { id: string }) => c.id);
    expect(new Set(ids).size).toBe(3);
  });
});
