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
  const { createOpportunityPublicController } = await import('@/modules/opportunity/opportunity-public.controller.js');
  const { createOpportunityPublicService } = await import('@/modules/opportunity/opportunity-public.service.js');
  const { createOpportunityPublicRoutes } = await import('@/modules/opportunity/opportunity-public.routes.js');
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

  const opportunityPublicController = createOpportunityPublicController({
    opportunityPublicService: createOpportunityPublicService(),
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
  apiRoutes.use(createOpportunityPublicRoutes(opportunityPublicController));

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
    'TRUNCATE TABLE "opportunity_skills", "opportunities", "company_offices", "companies", "skills", "skill_categories", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin() {
  const email = uniqueEmail('user');
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

let companySeq = 0;
async function seedCompany(overrides: Partial<{ verificationStatus: string; isSuspended: boolean }> = {}) {
  companySeq += 1;
  return prisma.company.create({
    data: {
      legalName: `Test Co ${companySeq}`,
      displayName: `Test Co ${companySeq}`,
      slug: `test-co-${companySeq}`,
      verificationStatus: (overrides.verificationStatus as never) ?? 'VERIFIED',
      isSuspended: overrides.isSuspended ?? false,
    },
  });
}

async function seedPublished(companyId: string, overrides: Record<string, unknown> = {}) {
  return prisma.opportunity.create({
    data: {
      companyId,
      slug: (overrides.slug as string) ?? `role-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: 'Backend Engineer',
      type: 'FULL_TIME',
      workMode: 'REMOTE',
      experienceLevel: 'MID',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      ...overrides,
    },
  });
}

describe('GET /public/opportunities', () => {
  it('200 with no auth required', async () => {
    const company = await seedCompany();
    await seedPublished(company.id);

    const res = await request(app).get('/api/v1/public/opportunities');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  it('AC-2: only PUBLISHED opportunities from VERIFIED, non-suspended companies', async () => {
    const eligible = await seedCompany();
    await seedPublished(eligible.id, { slug: 'visible' });
    const unverified = await seedCompany({ verificationStatus: 'PENDING' });
    await seedPublished(unverified.id, { slug: 'hidden-unverified' });
    const suspended = await seedCompany({ isSuspended: true });
    await seedPublished(suspended.id, { slug: 'hidden-suspended' });

    const res = await request(app).get('/api/v1/public/opportunities');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe('visible');
  });

  it('AC-3: a company suspended mid-listing is immediately excluded — no caching lag', async () => {
    const company = await seedCompany();
    await seedPublished(company.id);

    const before = await request(app).get('/api/v1/public/opportunities');
    expect(before.body.data).toHaveLength(1);

    await prisma.company.update({ where: { id: company.id }, data: { isSuspended: true } });

    const after = await request(app).get('/api/v1/public/opportunities');
    expect(after.body.data).toHaveLength(0);
  });

  it('AC-1/AC-9: filters by type, repeatable', async () => {
    const company = await seedCompany();
    await seedPublished(company.id, { slug: 'internship', type: 'INTERNSHIP' });
    await seedPublished(company.id, { slug: 'graduate', type: 'GRADUATE' });
    await seedPublished(company.id, { slug: 'full-time', type: 'FULL_TIME' });

    const res = await request(app).get('/api/v1/public/opportunities?type=INTERNSHIP&type=GRADUATE');
    expect(res.body.data.map((o: { slug: string }) => o.slug).sort()).toEqual(['graduate', 'internship']);
  });

  it('AC-4: never presents id, companyId, hiringManagerId, or applicationCount', async () => {
    const company = await seedCompany();
    await seedPublished(company.id);

    const res = await request(app).get('/api/v1/public/opportunities');
    const item = res.body.data[0];
    expect(item).not.toHaveProperty('id');
    expect(item).not.toHaveProperty('companyId');
    expect(item).not.toHaveProperty('hiringManagerId');
    expect(item).not.toHaveProperty('applicationCount');
  });

  it('422 for an unrecognized query parameter (.strict())', async () => {
    const res = await request(app).get('/api/v1/public/opportunities?status=PUBLISHED');
    expect(res.status).toBe(422);
  });

  it('paginates with a stable cursor', async () => {
    const company = await seedCompany();
    for (let i = 0; i < 3; i++) await seedPublished(company.id, { slug: `role-${i}` });

    const first = await request(app).get('/api/v1/public/opportunities?limit=2');
    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta.hasMore).toBe(true);

    const second = await request(app).get(
      `/api/v1/public/opportunities?limit=2&cursor=${encodeURIComponent(first.body.meta.nextCursor)}`,
    );
    expect(second.body.data).toHaveLength(1);
    expect(second.body.meta.hasMore).toBe(false);
  });
});

describe('GET /public/companies/:companySlug/opportunities/:slug', () => {
  it('200 with no auth required, and viewer: null for an anonymous caller', async () => {
    const company = await seedCompany();
    await seedPublished(company.id, { slug: 'backend-engineer' });

    const res = await request(app).get(`/api/v1/public/companies/${company.slug}/opportunities/backend-engineer`);
    expect(res.status).toBe(200);
    expect(res.body.data.viewer).toBeNull();
  });

  it('viewer: null for an authenticated caller too, until ticket 120 wires the real check', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await seedPublished(company.id, { slug: 'backend-engineer' });

    const res = await request(app)
      .get(`/api/v1/public/companies/${company.slug}/opportunities/backend-engineer`)
      .set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.viewer).toBeNull();
  });

  it('404 for a DRAFT opportunity', async () => {
    const company = await seedCompany();
    await prisma.opportunity.create({
      data: { companyId: company.id, slug: 'draft-role', title: 'Draft Role', type: 'FULL_TIME', workMode: 'REMOTE', experienceLevel: 'MID' },
    });

    const res = await request(app).get(`/api/v1/public/companies/${company.slug}/opportunities/draft-role`);
    expect(res.status).toBe(404);
  });

  it('404 once the owning company is suspended', async () => {
    const company = await seedCompany();
    await seedPublished(company.id, { slug: 'backend-engineer' });
    await prisma.company.update({ where: { id: company.id }, data: { isSuspended: true } });

    const res = await request(app).get(`/api/v1/public/companies/${company.slug}/opportunities/backend-engineer`);
    expect(res.status).toBe(404);
  });

  it('the full detail includes description/responsibilities/requirements/headcount on top of the list fields', async () => {
    const company = await seedCompany();
    await seedPublished(company.id, {
      slug: 'backend-engineer',
      description: 'Full description here',
      responsibilities: '- Ship things',
      requirements: '- 3 years experience',
      headcount: 2,
    });

    const res = await request(app).get(`/api/v1/public/companies/${company.slug}/opportunities/backend-engineer`);
    expect(res.body.data.description).toBe('Full description here');
    expect(res.body.data.responsibilities).toBe('- Ship things');
    expect(res.body.data.requirements).toBe('- 3 years experience');
    expect(res.body.data.headcount).toBe(2);
  });
});
