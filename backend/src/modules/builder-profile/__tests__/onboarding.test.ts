import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../../tests/fixtures/test-db.js';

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
  const { createRegisterRateLimiter, createLoginRateLimiter } = await import('@/middleware/rate-limit.js');
  const authRepo = await import('@/modules/auth/auth.repository.js');
  const { parseDurationSeconds } = await import('@/lib/duration.js');
  const { prisma: prismaSingleton } = await import('@/lib/prisma.js');

  const { createBuilderProfileController } = await import('@/modules/builder-profile/builder-profile.controller.js');
  const { createBuilderProfileRoutes } = await import('@/modules/builder-profile/builder-profile.routes.js');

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

  const builderProfileController = createBuilderProfileController();

  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };
  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use('/builder-profile', createBuilderProfileRoutes(builderProfileController));

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
    routes: apiRoutes,
    getMemberships: async () => [],
  });
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

const CAT_1 = '11111111-1111-1111-1111-111111111111';
const SKILL_1 = '22222222-2222-2222-2222-222222222222';

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "education_entries", "experience_entries", "builder_skills", "builder_profiles", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;');
  await prisma.skillCategory.create({
    data: { id: CAT_1, slug: 'programming', name: 'Programming', colorToken: 'blue', sortOrder: 0 },
  });
  await prisma.skill.create({
    data: { id: SKILL_1, slug: 'typescript', name: 'TypeScript', categoryId: CAT_1 },
  });
});

function uniqueEmail(): string {
  return `-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin(role: 'BUILDER' | 'COMPANY_USER' = 'BUILDER') {
  const email = uniqueEmail();
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User', role });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

describe('POST /builder-profile/onboarding', () => {
  it('AC-1: a STUDENT completes onboarding with an education entry -> profile + education created, onboardingCompletedAt set', async () => {
    const { accessToken, userId } = await registerAndLogin();

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({
        username: 'aisha-k',
        headline: 'CS Student',
        primarySkillCategoryId: CAT_1,
        skillIds: [SKILL_1],
        builderType: 'STUDENT',
        education: { institution: 'MIT', degree: 'BSc', field: 'Computer Science', isCurrent: true },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.username).toBe('aisha-k');
    expect(res.body.data.builderType).toBe('STUDENT');
    expect(res.body.data.education).toHaveLength(1);
    expect(res.body.data.education[0].institution).toBe('MIT');
    expect(res.body.data.skills).toHaveLength(1);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.onboardingCompletedAt).not.toBeNull();
  });

  it('AC-2: an EXPERIENCED builder completes onboarding with an experience entry -> profile + experience created', async () => {
    const { accessToken } = await registerAndLogin();

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({
        username: 'jordan-dev',
        primarySkillCategoryId: CAT_1,
        builderType: 'EXPERIENCED',
        experience: { company: 'Acme Corp', role: 'Engineer', startDate: '2022-01-01', isCurrent: true },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.builderType).toBe('EXPERIENCED');
    expect(res.body.data.experience).toHaveLength(1);
    expect(res.body.data.experience[0].company).toBe('Acme Corp');
  });

  it('AC-3: STUDENT without an education entry -> 422', async () => {
    const { accessToken } = await registerAndLogin();

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'no-edu', primarySkillCategoryId: CAT_1, builderType: 'STUDENT' });

    expect(res.status).toBe(422);
  });

  it('AC-4: a COMPANY_USER attempting builder onboarding -> 403', async () => {
    const { accessToken } = await registerAndLogin('COMPANY_USER');

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({
        username: 'wrong-role',
        primarySkillCategoryId: CAT_1,
        builderType: 'EXPERIENCED',
        experience: { company: 'Acme', role: 'Eng', startDate: '2022-01-01' },
      });

    expect(res.status).toBe(403);
  });

  it('AC-5: onboarding twice for the same user -> 409 PROFILE_ALREADY_EXISTS', async () => {
    const { accessToken } = await registerAndLogin();
    const payload = {
      username: 'dup-user',
      primarySkillCategoryId: CAT_1,
      builderType: 'EXPERIENCED' as const,
      experience: { company: 'Acme', role: 'Eng', startDate: '2022-01-01' },
    };

    await request(app).post('/api/v1/builder-profile/onboarding').set(authHeader(accessToken)).send(payload);
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ ...payload, username: 'dup-user-2' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROFILE_ALREADY_EXISTS');
  });

  it('AC-6: an unknown skillId -> 422 REFERENCED_ENTITY_NOT_FOUND', async () => {
    const { accessToken } = await registerAndLogin();

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({
        username: 'bad-skill',
        primarySkillCategoryId: CAT_1,
        skillIds: ['00000000-0000-0000-0000-000000000000'],
        builderType: 'EXPERIENCED',
        experience: { company: 'Acme', role: 'Eng', startDate: '2022-01-01' },
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('REFERENCED_ENTITY_NOT_FOUND');
  });
});

describe('POST /builder-profile/onboarding with a typed field ("Other")', () => {
  const experienced = {
    builderType: 'EXPERIENCED' as const,
    experience: { company: 'Acme', role: 'Eng', startDate: '2022-01-01' },
  };

  it('creates the field, links the profile to it, and lists it for the next builder', async () => {
    const { accessToken } = await registerAndLogin();

    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'other-field', customSkillCategory: '  UI/UX   Design ', ...experienced });

    expect(res.status).toBe(201);
    const created = await prisma.skillCategory.findUniqueOrThrow({ where: { slug: 'ui-ux-design' } });
    expect(created).toMatchObject({ name: 'UI/UX Design', isActive: true });
    expect(res.body.data.primarySkillCategoryId).toBe(created.id);

    const listed = await prisma.skillCategory.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
    expect(listed.map((c) => c.name)).toEqual(['Programming', 'UI/UX Design']);
  });

  it('reuses an existing field when the typed name differs only in case or punctuation', async () => {
    const first = await registerAndLogin();
    await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(first.accessToken))
      .send({ username: 'first-typed', customSkillCategory: 'Data Science', ...experienced });

    const second = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(second.accessToken))
      .send({ username: 'second-typed', customSkillCategory: 'data-science', ...experienced });

    expect(res.status).toBe(201);
    expect(await prisma.skillCategory.count({ where: { slug: 'data-science' } })).toBe(1);
    const existing = await prisma.skillCategory.findUniqueOrThrow({ where: { slug: 'data-science' } });
    expect(existing.name).toBe('Data Science');
    expect(res.body.data.primarySkillCategoryId).toBe(existing.id);
  });

  it('typing a listed field by name joins that field instead of creating a copy', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'typed-listed', customSkillCategory: 'programming', ...experienced });

    expect(res.status).toBe(201);
    expect(res.body.data.primarySkillCategoryId).toBe(CAT_1);
    expect(await prisma.skillCategory.count()).toBe(1);
  });

  it('a field and a typed field together -> 422', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'both-fields', primarySkillCategoryId: CAT_1, customSkillCategory: 'Design', ...experienced });

    expect(res.status).toBe(422);
  });

  it('neither a field nor a typed field -> 422', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'no-field', ...experienced });

    expect(res.status).toBe(422);
  });

  it('a typed field with markup characters -> 422 and nothing is created', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app)
      .post('/api/v1/builder-profile/onboarding')
      .set(authHeader(accessToken))
      .send({ username: 'bad-field', customSkillCategory: '<script>x</script>', ...experienced });

    expect(res.status).toBe(422);
    expect(await prisma.skillCategory.count()).toBe(1);
  });
});
