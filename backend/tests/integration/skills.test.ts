import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let app: Express;
let seedSkillTaxonomy: typeof import('../../prisma/seed.js').seedSkillTaxonomy;
let validateSkillIds: typeof import('../../src/modules/skill/skill.service.js').validateSkillIds;
let deactivateSkill: typeof import('../../src/modules/skill/skill.repository.js').deactivateSkill;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
  process.env.DATABASE_URL = db.databaseUrl;

  const { loadEnv } = await import('@/config/env.js');
  const { createLogger } = await import('@/lib/logger.js');
  const { createServer } = await import('@/server.js');
  const { createPrismaCheckDb } = await import('@/health/check-db.js');
  const { createSkillController } = await import('@/modules/skill/skill.controller.js');
  const { createSkillRoutes } = await import('@/modules/skill/skill.routes.js');
  ({ seedSkillTaxonomy } = await import('../../prisma/seed.js'));
  ({ validateSkillIds } = await import('@/modules/skill/skill.service.js'));
  ({ deactivateSkill } = await import('@/modules/skill/skill.repository.js'));

  const env = loadEnv({
    DATABASE_URL: db.databaseUrl,
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: '100000',
  } as NodeJS.ProcessEnv);
  const logger = createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));

  const apiRoutes = Router();
  apiRoutes.use(createSkillRoutes(createSkillController()));

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getTokenVersion: async () => 0,
    routes: apiRoutes,
  });
}, 180_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;');
  await seedSkillTaxonomy();
});

describe('GET /api/v1/skill-categories', () => {
  it('AC-1: returns exactly 3 categories — marketing, programming, finance', async () => {
    const res = await request(app).get('/api/v1/skill-categories');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.data.map((c: { slug: string }) => c.slug)).toEqual(['marketing', 'programming', 'finance']);
    expect(res.body.meta).toEqual({ nextCursor: null, hasMore: false });
  });

  it('does not require authentication', async () => {
    const res = await request(app).get('/api/v1/skill-categories');
    expect(res.status).not.toBe(401);
  });

  it('never exposes isActive or sortOrder', async () => {
    const res = await request(app).get('/api/v1/skill-categories');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('isActive');
    expect(raw).not.toContain('sortOrder');
  });
});

describe('GET /api/v1/skills', () => {
  it('AC-4: q=next matches Next.js via trigram-backed search, without needing the exact case', async () => {
    const res = await request(app).get('/api/v1/skills').query({ q: 'next' });
    expect(res.status).toBe(200);
    expect(res.body.data.map((s: { name: string }) => s.name)).toEqual(['Next.js']);
  });

  it('filters by categoryId', async () => {
    const categories = await request(app).get('/api/v1/skill-categories');
    const finance = categories.body.data.find((c: { slug: string }) => c.slug === 'finance');

    const res = await request(app).get('/api/v1/skills').query({ categoryId: finance.id, limit: 100 });
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const skill of res.body.data) {
      expect(skill.categoryId).toBe(finance.id);
    }
  });

  it('paginates via cursor, with a total order that never repeats or skips a row', async () => {
    const firstPage = await request(app).get('/api/v1/skills').query({ limit: 5 });
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toHaveLength(5);
    expect(firstPage.body.meta.hasMore).toBe(true);
    expect(firstPage.body.meta.nextCursor).not.toBeNull();

    const secondPage = await request(app)
      .get('/api/v1/skills')
      .query({ limit: 5, cursor: firstPage.body.meta.nextCursor });
    expect(secondPage.status).toBe(200);

    const firstIds = firstPage.body.data.map((s: { id: string }) => s.id);
    const secondIds = secondPage.body.data.map((s: { id: string }) => s.id);
    expect(firstIds.filter((id: string) => secondIds.includes(id))).toEqual([]);
  });

  it('422 VALIDATION_FAILED when q is a single character', async () => {
    const res = await request(app).get('/api/v1/skills').query({ q: 'x' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('422 VALIDATION_FAILED for an unrecognized query parameter', async () => {
    const res = await request(app).get('/api/v1/skills').query({ sort: 'name' });
    expect(res.status).toBe(422);
  });

  it('400 INVALID_CURSOR for a garbage cursor', async () => {
    const res = await request(app).get('/api/v1/skills').query({ cursor: '!!!not-a-cursor!!!' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CURSOR');
  });

  it('does not require authentication', async () => {
    const res = await request(app).get('/api/v1/skills');
    expect(res.status).not.toBe(401);
  });
});

describe('validateSkillIds (cross-module function, no HTTP route)', () => {
  it('AC-2: throws 422 REFERENCED_ENTITY_NOT_FOUND with details.unknownIds for an id that does not resolve', async () => {
    const skillsRes = await request(app).get('/api/v1/skills').query({ limit: 1 });
    const validId = skillsRes.body.data[0].id;

    await expect(validateSkillIds([validId, 'nonexistent-id'])).rejects.toMatchObject({
      code: 'REFERENCED_ENTITY_NOT_FOUND',
      status: 422,
      details: { unknownIds: ['nonexistent-id'] },
    });
  });
});

describe('AC-3: deactivating a skill', () => {
  it('removes it from GET /skills but leaves the row intact', async () => {
    const before = await request(app).get('/api/v1/skills').query({ q: 'next' });
    const nextJs = before.body.data[0];
    expect(nextJs).toBeDefined();

    await deactivateSkill(nextJs.id, prisma);

    const after = await request(app).get('/api/v1/skills').query({ q: 'next' });
    expect(after.body.data).toEqual([]);

    const row = await prisma.skill.findUnique({ where: { id: nextJs.id } });
    expect(row).not.toBeNull();
    expect(row?.isActive).toBe(false);
  });
});

describe('AC-5: seed idempotency observed at the HTTP layer', () => {
  it('re-running the seed does not change the category or skill counts', async () => {
    await seedSkillTaxonomy();
    await seedSkillTaxonomy();

    const categories = await request(app).get('/api/v1/skill-categories');
    expect(categories.body.data).toHaveLength(3);

    const skills = await request(app).get('/api/v1/skills').query({ limit: 100 });
    expect(skills.body.data).toHaveLength(21);
  });
});

describe('POST /api/v1/skills (add a skill the list lacks)', () => {
  let token: string;
  let programmingId: string;

  beforeEach(async () => {
    const { signAccessToken } = await import('@/lib/jwt.js');
    token = signAccessToken({ sub: 'builder-1', role: 'BUILDER', tv: 0 }, 'a'.repeat(32), 900);
    const categories = await request(app).get('/api/v1/skill-categories');
    programmingId = categories.body.data.find((c: { slug: string }) => c.slug === 'programming').id;
  });

  const post = (body: unknown) =>
    request(app).post('/api/v1/skills').set('Authorization', `Bearer ${token}`).send(body as object);

  it('creates a new skill in the given category, then lists it', async () => {
    const res = await post({ name: '  Docker   Compose ', categoryId: programmingId });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Docker Compose', slug: 'docker-compose', categoryId: programmingId });

    const listed = await request(app).get('/api/v1/skills').query({ q: 'docker' });
    expect(listed.body.data.map((s: { name: string }) => s.name)).toEqual(['Docker Compose']);
  });

  it('returns the existing skill for the same name in another case, never a duplicate', async () => {
    const res = await post({ name: 'react', categoryId: programmingId });
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('React');
    expect(await prisma.skill.count({ where: { name: { equals: 'react', mode: 'insensitive' } } })).toBe(1);
  });

  it('keeps C, C++ and C# apart', async () => {
    const slugs: string[] = [];
    for (const name of ['C', 'C++', 'C#']) {
      const res = await post({ name, categoryId: programmingId });
      expect(res.status).toBe(201);
      slugs.push(res.body.data.slug);
    }
    expect(slugs).toEqual(['c', 'c-plus-plus', 'c-sharp']);
  });

  it('409 SKILL_NOT_AVAILABLE for a retired skill', async () => {
    const nextJs = await prisma.skill.findFirstOrThrow({ where: { name: 'Next.js' } });
    await deactivateSkill(nextJs.id, prisma);
    const res = await post({ name: 'next.js', categoryId: programmingId });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SKILL_NOT_AVAILABLE');
  });

  it('422 INVALID_SKILL_CATEGORY for an unknown category', async () => {
    const res = await post({ name: 'Kubernetes', categoryId: '00000000-0000-4000-8000-000000000000' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_SKILL_CATEGORY');
  });

  it('422 for a blank or over-long name', async () => {
    expect((await post({ name: '   ', categoryId: programmingId })).status).toBe(422);
    expect((await post({ name: 'x'.repeat(61), categoryId: programmingId })).status).toBe(422);
  });

  it('401 without a signed-in user', async () => {
    const res = await request(app).post('/api/v1/skills').send({ name: 'Kubernetes', categoryId: programmingId });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/skill-categories (add a field the list lacks)', () => {
  let token: string;

  beforeEach(async () => {
    const { signAccessToken } = await import('@/lib/jwt.js');
    token = signAccessToken({ sub: 'builder-1', role: 'BUILDER', tv: 0 }, 'a'.repeat(32), 900);
  });

  const post = (body: unknown) =>
    request(app).post('/api/v1/skill-categories').set('Authorization', `Bearer ${token}`).send(body as object);

  it('creates a new field with a tidied name, then lists it after the curated ones', async () => {
    const res = await post({ name: '  Data   Science ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Data Science', slug: 'data-science' });

    const listed = await request(app).get('/api/v1/skill-categories');
    expect(listed.body.data.map((c: { slug: string }) => c.slug)).toEqual(['marketing', 'programming', 'finance', 'data-science']);
  });

  it('returns the existing field for the same name in another case or spacing, never a duplicate', async () => {
    const res = await post({ name: 'PROGRAMMING' });
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('programming');
    expect(await prisma.skillCategory.count()).toBe(3);
  });

  it('409 CATEGORY_NOT_AVAILABLE for a retired field', async () => {
    await prisma.skillCategory.update({ where: { slug: 'finance' }, data: { isActive: false } });
    const res = await post({ name: 'Finance' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATEGORY_NOT_AVAILABLE');
  });

  it('422 for a blank, too short, over-long or unsluggable name', async () => {
    expect((await post({ name: '   ' })).status).toBe(422);
    expect((await post({ name: 'x' })).status).toBe(422);
    expect((await post({ name: 'x'.repeat(41) })).status).toBe(422);
    expect((await post({ name: '***' })).status).toBe(422);
  });

  it('401 without a signed-in user', async () => {
    const res = await request(app).post('/api/v1/skill-categories').send({ name: 'Data Science' });
    expect(res.status).toBe(401);
  });
});