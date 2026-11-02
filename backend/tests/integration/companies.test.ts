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

interface RecordedInviteEmail {
  to: string;
  companyDisplayName: string;
  role: string;
  inviteToken: string;
  expiresAt: Date;
}
const inviteEmails: RecordedInviteEmail[] = [];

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
  const { createCompanyController } = await import('@/modules/company/company.controller.js');
  const { createCompanyOfficeController } = await import('@/modules/company/company-office.controller.js');
  const { createCompanyOfficeService } = await import('@/modules/company/company-office.service.js');
  const { createCompanyMemberController } = await import('@/modules/company/company-member.controller.js');
  const { createCompanyMemberService } = await import('@/modules/company/company-member.service.js');
  const { createCompanyInviteController } = await import('@/modules/company/company-invite.controller.js');
  const { createCompanyInviteService } = await import('@/modules/company/company-invite.service.js');
  const { createInviteRoutes } = await import('@/modules/company/invite.routes.js');
  const { createCompanyRoutes } = await import('@/modules/company/company.routes.js');
  const { createCompanyService } = await import('@/modules/company/company.service.js');
  const { createOpportunityController } = await import('@/modules/opportunity/opportunity.controller.js');
  const { createOpportunityService } = await import('@/modules/opportunity/opportunity.service.js');
  const { createRegisterRateLimiter, createLoginRateLimiter, createInviteRateLimiter } = await import(
    '@/middleware/rate-limit.js'
  );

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

  const companyController = createCompanyController({ companyService: createCompanyService() });
  const officeController = createCompanyOfficeController({ officeService: createCompanyOfficeService() });
  const memberController = createCompanyMemberController({ memberService: createCompanyMemberService() });
  const inviteController = createCompanyInviteController({
    inviteService: createCompanyInviteService({
      inviteEmailSender: {
        async sendInvite(email) {
          inviteEmails.push(email);
        },
      },
    }),
  });
  const opportunityController = createOpportunityController({ opportunityService: createOpportunityService() });

  // This suite registers/logs in many users across its cases — the production
  // register/login/invite limiters would otherwise trip well before the suite finishes.
  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };

  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use(
    '/companies',
    createCompanyRoutes(companyController, officeController, memberController, inviteController, opportunityController, {
      create: createInviteRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use(createInviteRoutes(inviteController));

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
    'TRUNCATE TABLE "company_invites", "company_offices", "company_members", "companies", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
  inviteEmails.length = 0;
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin(
  overrides: { role?: 'BUILDER' | 'MENTOR' | 'PARTNER'; email?: string } = {},
) {
  const email = overrides.email ?? uniqueEmail('user');
  // Only BUILDER/COMPANY_USER are registerable (ticket 001 VR-05) — every other
  // role is promoted directly against the DB after registration, same as auth's
  // own tests do for ADMIN.
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });

  if (overrides.role && overrides.role !== 'BUILDER') {
    await prisma.user.update({ where: { email }, data: { role: overrides.role } });
  }

  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

async function createCompanyAs(accessToken: string, overrides: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/v1/companies')
    .set(authHeader(accessToken))
    .send({ legalName: 'Orbit Commerce Private Limited', displayName: 'Orbit Commerce', ...overrides });
}

describe('POST /companies', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/companies').send({ legalName: 'X', displayName: 'X Co' });
    expect(res.status).toBe(401);
  });

  it('AC-1: creates the company at UNVERIFIED, the creator becomes sole OWNER, and BUILDER is promoted to COMPANY_USER', async () => {
    const { accessToken, userId } = await registerAndLogin();

    const res = await createCompanyAs(accessToken);

    expect(res.status).toBe(201);
    expect(res.body.data).not.toHaveProperty('verificationStatus');
    expect(res.body.data.slug).toBe('orbit-commerce');
    expect(res.body.data.memberCount).toBe(1);
    expect(res.body.data.yourRole).toBe('OWNER');

    const member = await prisma.companyMember.findUniqueOrThrow({
      where: { companyId_userId: { companyId: res.body.data.id, userId } },
    });
    expect(member.role).toBe('OWNER');

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.role).toBe('COMPANY_USER');
  });

  it('AC-2: a MENTOR creating a company keeps their platform role unchanged', async () => {
    const { accessToken, userId } = await registerAndLogin({ role: 'MENTOR' });

    const res = await createCompanyAs(accessToken);

    expect(res.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.role).toBe('MENTOR');
  });

  it('AC-3: two simultaneous requests with the same displayName both succeed with distinct slugs', async () => {
    const first = await registerAndLogin();
    const second = await registerAndLogin();

    const [resA, resB] = await Promise.all([createCompanyAs(first.accessToken), createCompanyAs(second.accessToken)]);

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    expect(resA.body.data.slug).not.toBe(resB.body.data.slug);
  });

  it('AC-8: a user who already owns Company A can create Company B independently', async () => {
    const { accessToken } = await registerAndLogin();
    const first = await createCompanyAs(accessToken, { displayName: 'Orbit Commerce' });
    const second = await createCompanyAs(accessToken, { legalName: 'Second Co', displayName: 'Second Co' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.data.id).not.toBe(second.body.data.id);
    expect(second.body.data.yourRole).toBe('OWNER');
  });

  it('AC-4: legalName with no displayName is 422', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/companies')
      .set(authHeader(accessToken))
      .send({ legalName: 'Orbit Commerce Private Limited' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('AC-5: foundedYear 1750 is 422', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await createCompanyAs(accessToken, { foundedYear: 1750 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('409 COMPANY_SLUG_TAKEN once a slug is well and truly exhausted is unreachable in practice — same base retries with a random suffix instead', async () => {
    const first = await registerAndLogin();
    const second = await registerAndLogin();
    const resA = await createCompanyAs(first.accessToken, { displayName: 'Orbit Commerce' });
    const resB = await createCompanyAs(second.accessToken, { displayName: 'Orbit Commerce' });

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    expect(resB.body.data.slug).toMatch(/^orbit-commerce-[a-zA-Z0-9_-]{6}$/);
  });
});

describe('GET /companies', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/companies');
    expect(res.status).toBe(401);
  });

  it('returns only companies the caller belongs to', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    await createCompanyAs(owner.accessToken);

    const res = await request(app).get('/api/v1/companies').set(authHeader(stranger.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);

    const ownerRes = await request(app).get('/api/v1/companies').set(authHeader(owner.accessToken));
    expect(ownerRes.body.data).toHaveLength(1);
  });
});

describe('GET /companies/:companyId', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/companies/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an authenticated non-member', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(stranger.accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('200 for the owner, with yourRole included', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app).get(`/api/v1/companies/${created.body.data.id}`).set(authHeader(owner.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.yourRole).toBe('OWNER');
  });

  it('403 when a nonmember requests a company identifier', async () => {
    const admin = await registerAndLogin({ role: 'PARTNER' });
    const res = await request(app)
      .get('/api/v1/companies/00000000-0000-0000-0000-000000000000')
      .set(authHeader(admin.accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });
});

describe('PATCH /companies/:companyId', () => {
  async function addMember(companyId: string, userId: string, role: 'ADMIN' | 'VIEWER' | 'RECRUITER') {
    await prisma.companyMember.create({ data: { companyId, userId, role } });
  }

  it('401 without a Bearer token', async () => {
    const res = await request(app).patch('/api/v1/companies/00000000-0000-0000-0000-000000000000').send({});
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER (below the ADMIN floor)', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(viewer.accessToken))
      .send({ legalName: 'New Legal Name' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('accepts a 500 character description and rejects 501 (PRD v2 section 8.11)', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const patch = (description: string) => request(app).patch(`/api/v1/companies/${created.body.data.id}`).set(authHeader(owner.accessToken)).send({ description });
    expect((await patch('d'.repeat(500))).status).toBe(200);
    const tooLong = await patch('d'.repeat(501));
    expect(tooLong.status).toBe(422);
    expect(tooLong.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('200 for the OWNER: displayName change regenerates the slug', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(owner.accessToken))
      .send({ displayName: 'Orbit Labs' });

    expect(res.status).toBe(200);
    expect(res.body.data.displayName).toBe('Orbit Labs');
    expect(res.body.data.slug).toBe('orbit-labs');
  });

  it('200 for a company ADMIN member (not just OWNER)', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, admin.userId, 'ADMIN');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(admin.accessToken))
      .send({ website: 'https://orbitcommerce.example.com' });
    expect(res.status).toBe(200);
    expect(res.body.data.website).toBe('https://orbitcommerce.example.com');
  });

  it('422 VALIDATION_FAILED for a non-https website', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(owner.accessToken))
      .send({ website: 'http://insecure.example.com' });
    expect(res.status).toBe(422);
  });

  it('accepts brandColor (api/company.md §1: "plus brandColor")', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(owner.accessToken))
      .send({ brandColor: '#72a8ff' });
    expect(res.status).toBe(200);
    expect(res.body.data.brandColor).toBe('#72a8ff');
  });

  it('AC-5: 422 for a non-hex brandColor', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(owner.accessToken))
      .send({ brandColor: 'blue' });
    expect(res.status).toBe(422);
  });
});

describe('DELETE /companies/:companyId', () => {
  async function addMember(companyId: string, userId: string, role: 'ADMIN') {
    await prisma.companyMember.create({ data: { companyId, userId, role } });
  }

  it('401 without a Bearer token', async () => {
    const res = await request(app).delete('/api/v1/companies/00000000-0000-0000-0000-000000000000');
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an ADMIN (below the OWNER floor)', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, admin.userId, 'ADMIN');

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(admin.accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('204 for the OWNER, and the row is gone', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(204);

    expect(await prisma.company.findUnique({ where: { id: created.body.data.id } })).toBeNull();
  });
});

describe('PATCH /companies/:companyId/career-page', () => {
  async function addMember(companyId: string, userId: string, role: 'ADMIN' | 'VIEWER') {
    await prisma.companyMember.create({ data: { companyId, userId, role } });
  }

  it('401 without a Bearer token', async () => {
    const res = await request(app).patch('/api/v1/companies/00000000-0000-0000-0000-000000000000/career-page').send({});
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER (below the ADMIN floor)', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/career-page`)
      .set(authHeader(viewer.accessToken))
      .send({ isCareerPageLive: true });
    expect(res.status).toBe(403);
  });

  it('AC-2 (ticket 101): stores fields at any verificationStatus — a freshly created (UNVERIFIED) company accepts the toggle', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    expect(created.body.data).not.toHaveProperty('verificationStatus');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/career-page`)
      .set(authHeader(owner.accessToken))
      .send({
        careerHeadline: 'Build your proof with us',
        careerAbout: 'We hire on evidence.',
        isCareerPageLive: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.careerHeadline).toBe('Build your proof with us');
    expect(res.body.data.careerAbout).toBe('We hire on evidence.');
    expect(res.body.data.isCareerPageLive).toBe(true);
    expect(res.body.data).not.toHaveProperty('verificationStatus');
  });

  it('422 VALIDATION_FAILED for careerHeadline over 160 characters', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/career-page`)
      .set(authHeader(owner.accessToken))
      .send({ careerHeadline: 'x'.repeat(161) });
    expect(res.status).toBe(422);
  });
});

describe('POST /companies/:companyId/logo/upload-url and .../logo/:objectId/complete — role gating', () => {
  async function addMember(companyId: string, userId: string, role: 'VIEWER') {
    await prisma.companyMember.create({ data: { companyId, userId, role } });
  }

  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .post('/api/v1/companies/00000000-0000-0000-0000-000000000000/logo/upload-url')
      .send({ filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1000 });
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER requesting an upload URL', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/logo/upload-url`)
      .set(authHeader(viewer.accessToken))
      .send({ filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1000 });
    expect(res.status).toBe(403);
  });

  it('422 VALIDATION_FAILED for a malformed upload-url body, before reaching the service', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/logo/upload-url`)
      .set(authHeader(owner.accessToken))
      .send({ filename: '', mimeType: 'image/png', sizeBytes: 1000 });
    expect(res.status).toBe(422);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER completing an upload', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/logo/00000000-0000-0000-0000-000000000000/complete`)
      .set(authHeader(viewer.accessToken));
    expect(res.status).toBe(403);
  });
});

const BASE_OFFICE = { label: 'Bengaluru HQ', addressLine1: '42 Indiranagar 100ft Road', city: 'Bengaluru', country: 'IN' };

describe('GET /companies/:companyId/offices', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/companies/00000000-0000-0000-0000-000000000000/offices');
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an authenticated non-member', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/offices`)
      .set(authHeader(stranger.accessToken));
    expect(res.status).toBe(403);
  });

  it('200 with an empty list for a company with no offices', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app).get(`/api/v1/companies/${created.body.data.id}/offices`).set(authHeader(owner.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('POST /companies/:companyId/offices', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .post('/api/v1/companies/00000000-0000-0000-0000-000000000000/offices')
      .send(BASE_OFFICE);
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER (below the ADMIN floor)', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await prisma.companyMember.create({ data: { companyId: created.body.data.id, userId: viewer.userId, role: 'VIEWER' } });

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/offices`)
      .set(authHeader(viewer.accessToken))
      .send(BASE_OFFICE);
    expect(res.status).toBe(403);
  });

  it('201 for the OWNER, and it appears in the list', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/offices`)
      .set(authHeader(owner.accessToken))
      .send(BASE_OFFICE);
    expect(res.status).toBe(201);
    expect(res.body.data.label).toBe('Bengaluru HQ');
    expect(res.body.data.isPrimary).toBe(false);

    const list = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/offices`)
      .set(authHeader(owner.accessToken));
    expect(list.body.data).toHaveLength(1);
  });

  it('AC-6/AC-1 (ticket 102): a second isPrimary office demotes the first, in one transaction', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;

    const first = await request(app)
      .post(`/api/v1/companies/${companyId}/offices`)
      .set(authHeader(owner.accessToken))
      .send({ ...BASE_OFFICE, isPrimary: true });
    expect(first.body.data.isPrimary).toBe(true);

    const second = await request(app)
      .post(`/api/v1/companies/${companyId}/offices`)
      .set(authHeader(owner.accessToken))
      .send({ ...BASE_OFFICE, label: 'Mumbai Branch', isPrimary: true });
    expect(second.body.data.isPrimary).toBe(true);

    const list = await request(app).get(`/api/v1/companies/${companyId}/offices`).set(authHeader(owner.accessToken));
    const primaries = list.body.data.filter((o: { isPrimary: boolean }) => o.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].id).toBe(second.body.data.id);
  });

  it('the partial index holds under two genuinely concurrent "set as primary" requests', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;

    const post = (label: string) =>
      request(app)
        .post(`/api/v1/companies/${companyId}/offices`)
        .set(authHeader(owner.accessToken))
        .send({ ...BASE_OFFICE, label, isPrimary: true });

    const [resA, resB] = await Promise.all([post('Contender A'), post('Contender B')]);
    expect([resA.status, resB.status]).toEqual([201, 201]);

    const list = await request(app).get(`/api/v1/companies/${companyId}/offices`).set(authHeader(owner.accessToken));
    expect(list.body.data.filter((o: { isPrimary: boolean }) => o.isPrimary)).toHaveLength(1);
  });

  it('AC-3: a 51st office is rejected with 422', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;

    for (let i = 0; i < 50; i++) {
      await prisma.companyOffice.create({ data: { companyId, ...BASE_OFFICE, label: `Office ${i}` } });
    }

    const res = await request(app)
      .post(`/api/v1/companies/${companyId}/offices`)
      .set(authHeader(owner.accessToken))
      .send(BASE_OFFICE);
    expect(res.status).toBe(422);
  });

  it('AC-4: a non-ISO country ("India" instead of "IN") is rejected with 422', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/offices`)
      .set(authHeader(owner.accessToken))
      .send({ ...BASE_OFFICE, country: 'India' });
    expect(res.status).toBe(422);
  });
});

describe('PATCH /companies/:companyId/offices/:officeId', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .patch('/api/v1/companies/00000000-0000-0000-0000-000000000000/offices/00000000-0000-0000-0000-000000000000')
      .send({});
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await prisma.companyMember.create({ data: { companyId: created.body.data.id, userId: viewer.userId, role: 'VIEWER' } });
    const office = await prisma.companyOffice.create({ data: { companyId: created.body.data.id, ...BASE_OFFICE } });

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/offices/${office.id}`)
      .set(authHeader(viewer.accessToken))
      .send({ city: 'Mumbai' });
    expect(res.status).toBe(403);
  });

  it('200 for the OWNER, updating a field', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const office = await prisma.companyOffice.create({ data: { companyId: created.body.data.id, ...BASE_OFFICE } });

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/offices/${office.id}`)
      .set(authHeader(owner.accessToken))
      .send({ city: 'Mumbai' });
    expect(res.status).toBe(200);
    expect(res.body.data.city).toBe('Mumbai');
  });

  it('404 for an office belonging to a different company', async () => {
    const owner = await registerAndLogin();
    const companyA = await createCompanyAs(owner.accessToken, { displayName: 'Company A' });
    const companyB = await createCompanyAs(owner.accessToken, { legalName: 'Company B', displayName: 'Company B' });
    const officeOfB = await prisma.companyOffice.create({ data: { companyId: companyB.body.data.id, ...BASE_OFFICE } });

    const res = await request(app)
      .patch(`/api/v1/companies/${companyA.body.data.id}/offices/${officeOfB.id}`)
      .set(authHeader(owner.accessToken))
      .send({ city: 'Mumbai' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /companies/:companyId/offices/:officeId', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).delete(
      '/api/v1/companies/00000000-0000-0000-0000-000000000000/offices/00000000-0000-0000-0000-000000000000',
    );
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await prisma.companyMember.create({ data: { companyId: created.body.data.id, userId: viewer.userId, role: 'VIEWER' } });
    const office = await prisma.companyOffice.create({ data: { companyId: created.body.data.id, ...BASE_OFFICE } });

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}/offices/${office.id}`)
      .set(authHeader(viewer.accessToken));
    expect(res.status).toBe(403);
  });

  it('204 for the OWNER, and the row is gone (no opportunity references it yet)', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const office = await prisma.companyOffice.create({ data: { companyId: created.body.data.id, ...BASE_OFFICE } });

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}/offices/${office.id}`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(204);
    expect(await prisma.companyOffice.findUnique({ where: { id: office.id } })).toBeNull();
  });
});

async function addMember(companyId: string, userId: string, role: 'ADMIN' | 'RECRUITER' | 'HIRING_MANAGER' | 'VIEWER') {
  return prisma.companyMember.create({ data: { companyId, userId, role } });
}

describe('GET /companies/:companyId/members', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v1/companies/00000000-0000-0000-0000-000000000000/members');
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an authenticated non-member', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/members`)
      .set(authHeader(stranger.accessToken));
    expect(res.status).toBe(403);
  });

  it('AC-13: a HIRING_MANAGER can list members — read access is the VIEWER floor', async () => {
    const owner = await registerAndLogin();
    const hiringManager = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, hiringManager.userId, 'HIRING_MANAGER');

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/members`)
      .set(authHeader(hiringManager.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
  });

  it('defaults to ACTIVE members and supports a role filter (the v2 "Recruiters" page)', async () => {
    const owner = await registerAndLogin();
    const recruiter = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    await addMember(companyId, recruiter.userId, 'RECRUITER');

    const recruitersOnly = await request(app)
      .get(`/api/v1/companies/${companyId}/members?role=RECRUITER`)
      .set(authHeader(owner.accessToken));
    expect(recruitersOnly.body.data).toHaveLength(1);
    expect(recruitersOnly.body.data[0].role).toBe('RECRUITER');
    expect(recruitersOnly.body.data[0].user.email).toBe(recruiter.email);
  });
});

describe('PATCH /companies/:companyId/members/:memberId', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .patch('/api/v1/companies/00000000-0000-0000-0000-000000000000/members/00000000-0000-0000-0000-000000000000')
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const member = await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/members/${member.id}`)
      .set(authHeader(viewer.accessToken))
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(403);
  });

  it('AC-4: 403 CANNOT_GRANT_OWNER when an ADMIN attempts to grant OWNER', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin();
    const recruiter = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    await addMember(companyId, admin.userId, 'ADMIN');
    const recruiterMember = await addMember(companyId, recruiter.userId, 'RECRUITER');

    const res = await request(app)
      .patch(`/api/v1/companies/${companyId}/members/${recruiterMember.id}`)
      .set(authHeader(admin.accessToken))
      .send({ role: 'OWNER' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CANNOT_GRANT_OWNER');
  });

  it('AC-2: 409 LAST_OWNER_CANNOT_BE_REMOVED when demoting the owner', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    const ownerMember = (await request(app).get(`/api/v1/companies/${companyId}/members`).set(authHeader(owner.accessToken)))
      .body.data[0];

    const res = await request(app)
      .patch(`/api/v1/companies/${companyId}/members/${ownerMember.id}`)
      .set(authHeader(owner.accessToken))
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_OWNER_CANNOT_BE_REMOVED');
  });

  it('200 for an ordinary role change', async () => {
    const owner = await registerAndLogin();
    const recruiter = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const member = await addMember(created.body.data.id, recruiter.userId, 'RECRUITER');

    const res = await request(app)
      .patch(`/api/v1/companies/${created.body.data.id}/members/${member.id}`)
      .set(authHeader(owner.accessToken))
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('ADMIN');
  });
});

describe('DELETE /companies/:companyId/members/:memberId', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).delete(
      '/api/v1/companies/00000000-0000-0000-0000-000000000000/members/00000000-0000-0000-0000-000000000000',
    );
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const member = await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}/members/${member.id}`)
      .set(authHeader(viewer.accessToken));
    expect(res.status).toBe(403);
  });

  it('AC-1: 409 LAST_OWNER_CANNOT_BE_REMOVED when removing the owner', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    const ownerMember = (await request(app).get(`/api/v1/companies/${companyId}/members`).set(authHeader(owner.accessToken)))
      .body.data[0];

    const res = await request(app)
      .delete(`/api/v1/companies/${companyId}/members/${ownerMember.id}`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_OWNER_CANNOT_BE_REMOVED');
  });

  it('AC-10: 204 for the ADMIN, and the removed member is denied on their very next request with their still-valid token', async () => {
    const owner = await registerAndLogin();
    const recruiter = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    const member = await addMember(companyId, recruiter.userId, 'RECRUITER');

    const before = await request(app)
      .get(`/api/v1/companies/${companyId}`)
      .set(authHeader(recruiter.accessToken));
    expect(before.status).toBe(200);

    const res = await request(app)
      .delete(`/api/v1/companies/${companyId}/members/${member.id}`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(204);

    // Same access token, no refresh — membership is loaded fresh per request.
    const after = await request(app)
      .get(`/api/v1/companies/${companyId}`)
      .set(authHeader(recruiter.accessToken));
    expect(after.status).toBe(403);
  });
});

describe('POST /companies/:companyId/transfer-ownership', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .post('/api/v1/companies/00000000-0000-0000-0000-000000000000/transfer-ownership')
      .send({ toUserId: '00000000-0000-0000-0000-000000000000' });
    expect(res.status).toBe(401);
  });

  it('403 COMPANY_FORBIDDEN for an ADMIN (below the OWNER floor)', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, admin.userId, 'ADMIN');

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/transfer-ownership`)
      .set(authHeader(admin.accessToken))
      .send({ toUserId: owner.userId });
    expect(res.status).toBe(403);
  });

  it('VR-83: 422 VALIDATION_FAILED when transferring to oneself', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/transfer-ownership`)
      .set(authHeader(owner.accessToken))
      .send({ toUserId: owner.userId });
    expect(res.status).toBe(422);
  });

  it('VR-83: 404 MEMBER_NOT_FOUND when the target is not an active member', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await request(app)
      .post(`/api/v1/companies/${created.body.data.id}/transfer-ownership`)
      .set(authHeader(owner.accessToken))
      .send({ toUserId: stranger.userId });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEMBER_NOT_FOUND');
  });

  it('AC-3: one transaction — target becomes OWNER, caller becomes ADMIN', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    await addMember(companyId, admin.userId, 'ADMIN');

    const res = await request(app)
      .post(`/api/v1/companies/${companyId}/transfer-ownership`)
      .set(authHeader(owner.accessToken))
      .send({ toUserId: admin.userId });
    expect(res.status).toBe(200);
    expect(res.body.data.newOwner.role).toBe('OWNER');
    expect(res.body.data.newOwner.user.id).toBe(admin.userId);
    expect(res.body.data.previousOwner.role).toBe('ADMIN');
    expect(res.body.data.previousOwner.user.id).toBe(owner.userId);

    // The old owner can no longer transfer ownership again (no longer OWNER).
    const again = await request(app)
      .post(`/api/v1/companies/${companyId}/transfer-ownership`)
      .set(authHeader(owner.accessToken))
      .send({ toUserId: admin.userId });
    expect(again.status).toBe(403);
  });

  it('AC-2/AC-3: two concurrent transfer requests never leave the database with two OWNER rows', async () => {
    const owner = await registerAndLogin();
    const targetA = await registerAndLogin();
    const targetB = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    await addMember(companyId, targetA.userId, 'ADMIN');
    await addMember(companyId, targetB.userId, 'ADMIN');

    const transfer = (toUserId: string) =>
      request(app)
        .post(`/api/v1/companies/${companyId}/transfer-ownership`)
        .set(authHeader(owner.accessToken))
        .send({ toUserId });

    await Promise.all([transfer(targetA.userId), transfer(targetB.userId)]);

    const owners = await prisma.companyMember.findMany({ where: { companyId, role: 'OWNER', status: 'ACTIVE' } });
    expect(owners).toHaveLength(1);
  });
});

async function createInviteAs(accessToken: string, companyId: string, body: { email: string; role: string }) {
  return request(app).post(`/api/v1/companies/${companyId}/invites`).set(authHeader(accessToken)).send(body);
}

describe('POST /companies/:companyId/invites', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app)
      .post('/api/v1/companies/00000000-0000-0000-0000-000000000000/invites')
      .send({ email: 'arjun@example.com', role: 'RECRUITER' });
    expect(res.status).toBe(401);
  });

  it('AC-12: 403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await createInviteAs(viewer.accessToken, created.body.data.id, {
      email: 'arjun@example.com',
      role: 'RECRUITER',
    });
    expect(res.status).toBe(403);
  });

  it('AC-11: 403 CANNOT_GRANT_OWNER for role "OWNER"', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await createInviteAs(owner.accessToken, created.body.data.id, {
      email: 'arjun@example.com',
      role: 'OWNER',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CANNOT_GRANT_OWNER');
  });

  it('AC-8: 409 MEMBER_ALREADY_EXISTS when inviting an existing active member', async () => {
    const owner = await registerAndLogin();
    const recruiter = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, recruiter.userId, 'RECRUITER');

    const res = await createInviteAs(owner.accessToken, created.body.data.id, {
      email: recruiter.email,
      role: 'ADMIN',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MEMBER_ALREADY_EXISTS');
  });

  it('AC-9: 409 INVITE_ALREADY_PENDING for a second invite to the same email', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await createInviteAs(owner.accessToken, created.body.data.id, { email: 'sana@example.com', role: 'RECRUITER' });

    const res = await createInviteAs(owner.accessToken, created.body.data.id, {
      email: 'sana@example.com',
      role: 'ADMIN',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVITE_ALREADY_PENDING');
  });

  it('201, valid for 7 days, and emails the plaintext token exactly once', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);

    const res = await createInviteAs(owner.accessToken, created.body.data.id, {
      email: 'arjun@example.com',
      role: 'RECRUITER',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
    expect(res.body.data.invitedBy.id).toBe(owner.userId);

    const expiresInDays = (new Date(res.body.data.expiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(expiresInDays).toBeGreaterThan(6.9);
    expect(expiresInDays).toBeLessThan(7.1);

    expect(inviteEmails).toHaveLength(1);
    expect(inviteEmails[0]!.to).toBe('arjun@example.com');
    expect(typeof inviteEmails[0]!.inviteToken).toBe('string');
  });
});

describe('GET /companies/:companyId/invites', () => {
  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/invites`)
      .set(authHeader(viewer.accessToken));
    expect(res.status).toBe(403);
  });

  it('200 lists invites for the company', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await createInviteAs(owner.accessToken, created.body.data.id, { email: 'arjun@example.com', role: 'RECRUITER' });

    const res = await request(app)
      .get(`/api/v1/companies/${created.body.data.id}/invites`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });
});

describe('DELETE /companies/:companyId/invites/:inviteId', () => {
  it('403 COMPANY_FORBIDDEN for a VIEWER', async () => {
    const owner = await registerAndLogin();
    const viewer = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await addMember(created.body.data.id, viewer.userId, 'VIEWER');
    const invite = await createInviteAs(owner.accessToken, created.body.data.id, {
      email: 'arjun@example.com',
      role: 'RECRUITER',
    });

    const res = await request(app)
      .delete(`/api/v1/companies/${created.body.data.id}/invites/${invite.body.data.id}`)
      .set(authHeader(viewer.accessToken));
    expect(res.status).toBe(403);
  });

  it('204 revokes a pending invite; reinviting the same email now succeeds', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    const invite = await createInviteAs(owner.accessToken, companyId, { email: 'arjun@example.com', role: 'RECRUITER' });

    const res = await request(app)
      .delete(`/api/v1/companies/${companyId}/invites/${invite.body.data.id}`)
      .set(authHeader(owner.accessToken));
    expect(res.status).toBe(204);

    const reinvite = await createInviteAs(owner.accessToken, companyId, { email: 'arjun@example.com', role: 'ADMIN' });
    expect(reinvite.status).toBe(201);
  });
});

describe('GET /invites/:token', () => {
  it('404 INVITE_NOT_FOUND for an unknown token', async () => {
    const res = await request(app).get('/api/v1/invites/never-issued-token');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('INVITE_NOT_FOUND');
  });

  it('200 preview: no company id, no member list, requiresRegistration true for a new email', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken, { displayName: 'Orbit Commerce' });
    await createInviteAs(owner.accessToken, created.body.data.id, { email: 'arjun@example.com', role: 'RECRUITER' });
    const token = inviteEmails[0]!.inviteToken;

    const res = await request(app).get(`/api/v1/invites/${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.company.displayName).toBe('Orbit Commerce');
    expect(res.body.data.role).toBe('RECRUITER');
    expect(res.body.data.email).toBe('arjun@example.com');
    expect(res.body.data.requiresRegistration).toBe(true);
    expect('id' in res.body.data.company).toBe(false);
    expect(JSON.stringify(res.body.data)).not.toContain('companyId');
  });

  it('requiresRegistration is false when the invited email already has an account', async () => {
    const owner = await registerAndLogin();
    const invitee = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await createInviteAs(owner.accessToken, created.body.data.id, { email: invitee.email, role: 'RECRUITER' });
    const token = inviteEmails[0]!.inviteToken;

    const res = await request(app).get(`/api/v1/invites/${token}`);
    expect(res.body.data.requiresRegistration).toBe(false);
  });

  it('AC-5: 410 INVITE_EXPIRED for an invitation 8 days old', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await createInviteAs(owner.accessToken, created.body.data.id, { email: 'arjun@example.com', role: 'RECRUITER' });
    const token = inviteEmails[0]!.inviteToken;

    await prisma.companyInvite.updateMany({
      where: { companyId: created.body.data.id },
      data: { expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });

    const res = await request(app).get(`/api/v1/invites/${token}`);
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('INVITE_EXPIRED');
  });
});

describe('POST /invites/accept', () => {
  it('401 without a Bearer token', async () => {
    const res = await request(app).post('/api/v1/invites/accept').send({ token: 'x' });
    expect(res.status).toBe(401);
  });

  it('AC-7: 403 INVITE_EMAIL_MISMATCH when a different authenticated user accepts', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    await createInviteAs(owner.accessToken, created.body.data.id, { email: 'arjun@example.com', role: 'RECRUITER' });
    const token = inviteEmails[0]!.inviteToken;

    const impostor = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/invites/accept')
      .set(authHeader(impostor.accessToken))
      .send({ token });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INVITE_EMAIL_MISMATCH');
  });

  it('creates the membership, promotes BUILDER -> COMPANY_USER, and is single-use (AC-6 replay -> 410)', async () => {
    const owner = await registerAndLogin();
    const created = await createCompanyAs(owner.accessToken);
    const companyId = created.body.data.id;
    const inviteeEmail = uniqueEmail('invitee');
    await createInviteAs(owner.accessToken, companyId, { email: inviteeEmail, role: 'RECRUITER' });
    const token = inviteEmails[0]!.inviteToken;

    const invitee = await registerAndLogin({ email: inviteeEmail });

    const res = await request(app).post('/api/v1/invites/accept').set(authHeader(invitee.accessToken)).send({ token });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('RECRUITER');

    const user = await prisma.user.findUniqueOrThrow({ where: { id: invitee.userId } });
    expect(user.role).toBe('COMPANY_USER');

    const membership = await prisma.companyMember.findUnique({
      where: { companyId_userId: { companyId, userId: invitee.userId } },
    });
    expect(membership?.status).toBe('ACTIVE');
    expect(membership?.role).toBe('RECRUITER');

    // AC-6: replaying the same token is now a 410, not a second membership.
    const replay = await request(app)
      .post('/api/v1/invites/accept')
      .set(authHeader(invitee.accessToken))
      .send({ token });
    expect(replay.status).toBe(410);
  });

  it('404 INVITE_NOT_FOUND for a never-issued token', async () => {
    const user = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/invites/accept')
      .set(authHeader(user.accessToken))
      .send({ token: 'never-issued' });
    expect(res.status).toBe(404);
  });
});
