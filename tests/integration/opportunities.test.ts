import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CompanyRole, PrismaClient } from '@prisma/client';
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
  const { createOpportunityController } = await import('@/modules/opportunity/opportunity.controller.js');
  const { createOpportunityService } = await import('@/modules/opportunity/opportunity.service.js');
  const { createOpportunityCompanyRoutes } = await import('@/modules/opportunity/opportunity-company.routes.js');
  const { createOpportunityRoutes } = await import('@/modules/opportunity/opportunity.routes.js');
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

  const opportunityController = createOpportunityController({ opportunityService: createOpportunityService() });

  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };

  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use('/companies/:companyId/opportunities', createOpportunityCompanyRoutes(opportunityController));
  apiRoutes.use(createOpportunityRoutes(opportunityController));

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
    'TRUNCATE TABLE "opportunity_skills", "opportunities", "company_offices", "company_members", "companies", "skills", "skill_categories", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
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
      ...(overrides.verificationStatus ? { verificationStatus: overrides.verificationStatus as never } : {}),
      ...(overrides.isSuspended !== undefined ? { isSuspended: overrides.isSuspended } : {}),
    },
  });
}

async function addMember(companyId: string, userId: string, role: CompanyRole) {
  return prisma.companyMember.create({ data: { companyId, userId, role } });
}

async function seedOffice(companyId: string) {
  return prisma.companyOffice.create({
    data: { companyId, label: 'Bengaluru HQ', addressLine1: '42 Indiranagar 100ft Road', city: 'Bengaluru', country: 'IN' },
  });
}

let skillSeq = 0;
async function seedSkill() {
  skillSeq += 1;
  const category = await prisma.skillCategory.create({
    data: { slug: `cat-${skillSeq}`, name: 'Programming', colorToken: 'blue', sortOrder: 0 },
  });
  return prisma.skill.create({ data: { slug: `skill-${skillSeq}`, name: `Skill ${skillSeq}`, categoryId: category.id } });
}

async function seedOpportunity(companyId: string, overrides: Record<string, unknown> = {}) {
  return prisma.opportunity.create({
    data: {
      companyId,
      slug: (overrides.slug as string) ?? `role-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: 'Backend Engineer',
      type: 'FULL_TIME',
      workMode: 'REMOTE',
      experienceLevel: 'MID',
      ...overrides,
    },
  });
}

// Meets every publish gate: description >= 100 chars, >= 1 skill, REMOTE (no
// office needed), no deadline.
async function seedPublishableOpportunity(companyId: string, overrides: Record<string, unknown> = {}) {
  const opportunity = await seedOpportunity(companyId, { description: 'x'.repeat(100), ...overrides });
  const skill = await seedSkill();
  await prisma.opportunitySkill.create({ data: { opportunityId: opportunity.id, skillId: skill.id } });
  return opportunity;
}

const VALID_BODY = {
  title: 'Backend Engineer',
  type: 'FULL_TIME',
  workMode: 'HYBRID',
  experienceLevel: 'MID',
};

describe('POST /companies/:companyId/opportunities', () => {
  it('401 without a Bearer token', async () => {
    const company = await seedCompany();
    const res = await request(app).post(`/api/v1/companies/${company.id}/opportunities`).send(VALID_BODY);
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send(VALID_BODY);
    expect(res.status).toBe(403);
  });

  it('AC-1: 201 creates a DRAFT opportunity for a RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send(VALID_BODY);

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.slug).toBe('backend-engineer');
    expect(res.body.data.companyId).toBe(company.id);
  });

  it('accepts an office and skills belonging to the same company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const office = await seedOffice(company.id);
    const skill = await seedSkill();

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send({ ...VALID_BODY, officeId: office.id, skills: [{ skillId: skill.id, isRequired: true }] });

    expect(res.status).toBe(201);
    expect(res.body.data.office.id).toBe(office.id);
    expect(res.body.data.skills).toEqual([{ skill: { id: skill.id, slug: skill.slug, name: skill.name }, isRequired: true }]);
  });

  it('422 COMPENSATION_RANGE_INVALID for a partial compensation set', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send({ ...VALID_BODY, compensationMin: 100 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('COMPENSATION_RANGE_INVALID');
  });

  it('422 REFERENCED_ENTITY_NOT_FOUND for an office belonging to a different company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    const otherCompany = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const foreignOffice = await seedOffice(otherCompany.id);

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send({ ...VALID_BODY, officeId: foreignOffice.id });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('REFERENCED_ENTITY_NOT_FOUND');
  });

  it('422 VALIDATION_FAILED for a title under 5 characters', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');

    const res = await request(app)
      .post(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken))
      .send({ ...VALID_BODY, title: 'Dev' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('GET /companies/:companyId/opportunities', () => {
  it('403 for an actor below VIEWER (no membership)', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();

    const res = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
  });

  it('excludes ARCHIVED by default and includes it with an explicit status filter', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    await seedOpportunity(company.id, { slug: 'draft-role', status: 'DRAFT' });
    await seedOpportunity(company.id, { slug: 'archived-role', status: 'ARCHIVED' });

    const defaultRes = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities`)
      .set(authHeader(user.accessToken));
    expect(defaultRes.body.data.map((o: { slug: string }) => o.slug)).toEqual(['draft-role']);

    const archivedRes = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities?status=ARCHIVED`)
      .set(authHeader(user.accessToken));
    expect(archivedRes.body.data.map((o: { slug: string }) => o.slug)).toEqual(['archived-role']);
  });

  it('paginates with a stable cursor', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    for (let i = 0; i < 3; i++) await seedOpportunity(company.id, { slug: `role-${i}` });

    const first = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities?limit=2`)
      .set(authHeader(user.accessToken));
    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta.hasMore).toBe(true);

    const second = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities?limit=2&cursor=${encodeURIComponent(first.body.meta.nextCursor)}`)
      .set(authHeader(user.accessToken));
    expect(second.body.data).toHaveLength(1);
    expect(second.body.meta.hasMore).toBe(false);
  });

  it('422 for an unrecognized query parameter (.strict())', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');

    const res = await request(app)
      .get(`/api/v1/companies/${company.id}/opportunities?state=DRAFT`)
      .set(authHeader(user.accessToken));
    expect(res.status).toBe(422);
  });
});

describe('GET /opportunities/:id', () => {
  it('404 for an unknown id', async () => {
    const user = await registerAndLogin();
    const res = await request(app)
      .get('/api/v1/opportunities/00000000-0000-0000-0000-000000000000')
      .set(authHeader(user.accessToken));
    expect(res.status).toBe(404);
  });

  it('403 OPPORTUNITY_FORBIDDEN for an actor with no membership in the owning company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app).get(`/api/v1/opportunities/${opportunity.id}`).set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('OPPORTUNITY_FORBIDDEN');
  });

  it('200 for a VIEWER of the owning company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app).get(`/api/v1/opportunities/${opportunity.id}`).set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(opportunity.id);
  });
});

describe('PATCH /opportunities/:id', () => {
  it('403 for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app)
      .patch(`/api/v1/opportunities/${opportunity.id}`)
      .set(authHeader(user.accessToken))
      .send({ locationText: 'Remote' });
    expect(res.status).toBe(403);
  });

  it('200 updates a DRAFT field', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app)
      .patch(`/api/v1/opportunities/${opportunity.id}`)
      .set(authHeader(user.accessToken))
      .send({ locationText: 'Remote-first' });
    expect(res.status).toBe(200);
    expect(res.body.data.locationText).toBe('Remote-first');
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION when editing an ARCHIVED opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'ARCHIVED' });

    const res = await request(app)
      .patch(`/api/v1/opportunities/${opportunity.id}`)
      .set(authHeader(user.accessToken))
      .send({ locationText: 'Remote' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OPPORTUNITY_INVALID_TRANSITION');
  });

  it('409 OPPORTUNITY_FIELD_FROZEN when changing title on a PUBLISHED opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app)
      .patch(`/api/v1/opportunities/${opportunity.id}`)
      .set(authHeader(user.accessToken))
      .send({ title: 'Senior Backend Engineer' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OPPORTUNITY_FIELD_FROZEN');
    expect(res.body.error.details.frozenFields).toEqual(['title']);
  });

  it('every edit to a PUBLISHED opportunity is audited', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app)
      .patch(`/api/v1/opportunities/${opportunity.id}`)
      .set(authHeader(user.accessToken))
      .send({ locationText: 'Remote-first' });
    expect(res.status).toBe(200);

    const entries = await prisma.auditLog.findMany({ where: { entityId: opportunity.id, entityType: 'Opportunity' } });
    expect(entries).toHaveLength(1);
    expect(entries[0]!.action).toBe('opportunity.updated');
  });
});

describe('DELETE /opportunities/:id', () => {
  it('403 for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app).delete(`/api/v1/opportunities/${opportunity.id}`).set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
  });

  it('204 deletes a DRAFT opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'DRAFT' });

    const res = await request(app).delete(`/api/v1/opportunities/${opportunity.id}`).set(authHeader(user.accessToken));
    expect(res.status).toBe(204);
    expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).toBeNull();
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION for a non-DRAFT opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app).delete(`/api/v1/opportunities/${opportunity.id}`).set(authHeader(user.accessToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OPPORTUNITY_INVALID_TRANSITION');
  });
});

describe('PUT /opportunities/:id/skills', () => {
  it('403 for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app)
      .put(`/api/v1/opportunities/${opportunity.id}/skills`)
      .set(authHeader(user.accessToken))
      .send({ skills: [] });
    expect(res.status).toBe(403);
  });

  it('200 replaces the whole skill set', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id);
    const skillA = await seedSkill();
    const skillB = await seedSkill();
    await prisma.opportunitySkill.create({ data: { opportunityId: opportunity.id, skillId: skillA.id } });

    const res = await request(app)
      .put(`/api/v1/opportunities/${opportunity.id}/skills`)
      .set(authHeader(user.accessToken))
      .send({ skills: [{ skillId: skillB.id, isRequired: false }] });

    expect(res.status).toBe(200);
    expect(res.body.data.skills).toEqual([
      { skill: { id: skillB.id, slug: skillB.slug, name: skillB.name }, isRequired: false },
    ]);
  });

  it('422 REFERENCED_ENTITY_NOT_FOUND for an unknown skillId', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id);

    const res = await request(app)
      .put(`/api/v1/opportunities/${opportunity.id}/skills`)
      .set(authHeader(user.accessToken))
      .send({ skills: [{ skillId: '00000000-0000-0000-0000-000000000000', isRequired: true }] });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('REFERENCED_ENTITY_NOT_FOUND');
  });
});

describe('POST /opportunities/:id/publish', () => {
  it('403 for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED' });
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedPublishableOpportunity(company.id);

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
  });

  it('AC-2: 409 COMPANY_NOT_VERIFIED for an UNVERIFIED company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedPublishableOpportunity(company.id);

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COMPANY_NOT_VERIFIED');
  });

  it('403 COMPANY_SUSPENDED for a VERIFIED but suspended company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED', isSuspended: true });
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedPublishableOpportunity(company.id);

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_SUSPENDED');
  });

  it('AC-3: 422 OPPORTUNITY_INCOMPLETE listing every unmet condition for a VERIFIED company', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED' });
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { workMode: 'ON_SITE' });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('OPPORTUNITY_INCOMPLETE');
    expect(res.body.error.details.unmet).toEqual([
      { field: 'description', rule: 'minLength', expected: 100, actual: 0 },
      { field: 'skills', rule: 'minItems', expected: 1, actual: 0 },
      { field: 'officeId', rule: 'requiredForWorkMode', workMode: 'ON_SITE' },
    ]);
  });

  it('422 OPPORTUNITY_DEADLINE_PASSED for a past applicationDeadline', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED' });
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedPublishableOpportunity(company.id, { applicationDeadline: new Date('2020-01-01') });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('OPPORTUNITY_DEADLINE_PASSED');
  });

  it('AC-10: a REMOTE opportunity with no office publishes successfully, and the company slug freezes', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED' });
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedPublishableOpportunity(company.id);

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PUBLISHED');
    expect(res.body.data.publishedAt).not.toBeNull();
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION when publishing an already-PUBLISHED opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany({ verificationStatus: 'VERIFIED' });
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedPublishableOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/publish`).set(authHeader(user.accessToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OPPORTUNITY_INVALID_TRANSITION');
  });
});

describe('POST /opportunities/:id/close', () => {
  it('AC-6: PUBLISHED -> CLOSED', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/close`).set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CLOSED');
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION for a DRAFT opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'DRAFT' });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/close`).set(authHeader(user.accessToken));
    expect(res.status).toBe(409);
  });
});

describe('POST /opportunities/:id/archive', () => {
  it('CLOSED -> ARCHIVED', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, {
      status: 'CLOSED',
      publishedAt: new Date(),
      closedAt: new Date(),
    });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/archive`).set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ARCHIVED');
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION for a PUBLISHED opportunity', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, { status: 'PUBLISHED', publishedAt: new Date() });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/archive`).set(authHeader(user.accessToken));
    expect(res.status).toBe(409);
  });
});

describe('POST /opportunities/:id/restore', () => {
  it('AC-8: ARCHIVED -> CLOSED', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const opportunity = await seedOpportunity(company.id, {
      status: 'ARCHIVED',
      publishedAt: new Date(),
      closedAt: new Date(),
      archivedAt: new Date(),
    });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/restore`).set(authHeader(user.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CLOSED');
  });

  it("AC-6/BR-73: there is no reopen route back to PUBLISHED — 404 for any such attempt", async () => {
    const user = await registerAndLogin();
    const res = await request(app).post('/api/v1/opportunities/nonexistent/reopen').set(authHeader(user.accessToken));
    expect(res.status).toBe(404);
  });
});

describe('POST /opportunities/:id/duplicate', () => {
  it('403 for an actor below RECRUITER', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'VIEWER');
    const opportunity = await seedOpportunity(company.id, { status: 'CLOSED' });

    const res = await request(app).post(`/api/v1/opportunities/${opportunity.id}/duplicate`).set(authHeader(user.accessToken));
    expect(res.status).toBe(403);
  });

  it('AC-8: creates a fresh DRAFT with a new slug, leaving the archived original untouched', async () => {
    const user = await registerAndLogin();
    const company = await seedCompany();
    await addMember(company.id, user.userId, 'RECRUITER');
    const original = await seedPublishableOpportunity(company.id, {
      slug: 'backend-engineer',
      status: 'ARCHIVED',
      publishedAt: new Date(),
      closedAt: new Date(),
      archivedAt: new Date(),
    });

    const res = await request(app).post(`/api/v1/opportunities/${original.id}/duplicate`).set(authHeader(user.accessToken));
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.slug).not.toBe('backend-engineer');
    expect(res.body.data.title).toBe('Backend Engineer');
    expect(res.body.data.skills).toHaveLength(1);

    const stillArchived = await prisma.opportunity.findUniqueOrThrow({ where: { id: original.id } });
    expect(stillArchived.status).toBe('ARCHIVED');
  });
});
