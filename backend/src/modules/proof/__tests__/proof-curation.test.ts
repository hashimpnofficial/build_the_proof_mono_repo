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
  
  const proofCurationService = await import('@/modules/proof/proof-curation.service.js');
  const { createProofCurationController } = await import('@/modules/proof/proof-curation.controller.js');
  const { createProofCurationRoutes } = await import('@/modules/proof/proof-curation.routes.js');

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

  const proofCurationController = createProofCurationController({ curationService: proofCurationService });

  // The default register/login rate limiters (3/hr, 5/15min per key) are far
  // too tight for a suite that registers a fresh user per test case.
  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };
  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use('/proofs', createProofCurationRoutes(proofCurationController));

  app = createServer({
    env,
    logger,
    checkDb: createPrismaCheckDb(prisma),
    getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
    routes: apiRoutes,
    getMemberships: async () => []
  });
}, 120_000);

afterAll(async () => {
  await stopTestDatabase(db);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "proof_status_events", "proofs", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;',
  );
  await prisma.skillCategory.create({
    data: { id: 'cat-1', slug: 'programming', name: 'Programming', colorToken: 'blue', sortOrder: 0 }
  });
});

function uniqueEmail(_label: string): string {
  return `-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin(overrides: { role?: 'BUILDER' | 'PARTNER' } = {}) {
  const email = uniqueEmail('user');
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });
  if (overrides.role && overrides.role !== 'BUILDER') {
    await prisma.user.update({ where: { email }, data: { role: overrides.role } });
  }
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

async function seedProof(ownerId: string, status: 'DRAFT' | 'PUBLISHED' | 'FEATURED' | 'ARCHIVED'  = 'PUBLISHED') {
  // proof_verified_at_present CHECK (migrations.md §4.3) requires publishedAt
  // whenever status is VERIFIED/FEATURED — and a FEATURED fixture must have
  // passed through VERIFIED first, so it needs both timestamps.
  const needsVerifiedAt = status === 'PUBLISHED' || status === 'FEATURED';
  return prisma.proof.create({
    data: {
      ownerId,
      slug: `proof-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: 'A Proof',
      summary: 'A summary',
      description: 'A description',
      skillCategoryId: 'cat-1',
      status,
      publishedAt: needsVerifiedAt ? new Date() : null,
      featuredAt: status === 'FEATURED' ? new Date() : null,
    }
  });
}

describe('POST /proofs/:id/feature', () => {
  it('AC-1: a VERIFIED proof featured -> FEATURED, featuredAt set', async () => {
    const { accessToken, userId } = await registerAndLogin();
    const proof = await seedProof(userId, 'PUBLISHED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/feature`).set(authHeader(accessToken));
    
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('FEATURED');
    expect(res.body.data.featuredAt).not.toBeNull();
  });

  it('AC-2: a builder with 6 featured proofs -> a 7th is featured -> 422 limit:6', async () => {
    const { accessToken, userId } = await registerAndLogin();
    for (let i = 0; i < 6; i++) await seedProof(userId, 'FEATURED');
    const proof = await seedProof(userId, 'PUBLISHED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/feature`).set(authHeader(accessToken));
    
    expect(res.status).toBe(422);
  });

  it('AC-3: a builder with 5 featured proofs -> two feature requests race -> one 200, one 422', async () => {
    const { accessToken, userId } = await registerAndLogin();
    for (let i = 0; i < 5; i++) await seedProof(userId, 'FEATURED');
    
    const p1 = await seedProof(userId, 'PUBLISHED');
    const p2 = await seedProof(userId, 'PUBLISHED');

    const req1 = request(app).post(`/api/v1/proofs/${p1.id}/feature`).set(authHeader(accessToken));
    const req2 = request(app).post(`/api/v1/proofs/${p2.id}/feature`).set(authHeader(accessToken));

    const responses = await Promise.all([req1, req2]);
    const statuses = responses.map(r => r.status).sort();
    
    expect(statuses).toEqual([200, 422]);
  });
});

describe('POST /proofs/:id/archive and restore', () => {
  it('AC-4: a FEATURED proof archived -> ARCHIVED, slot freed', async () => {
    const { accessToken, userId } = await registerAndLogin();
    const proof = await seedProof(userId, 'FEATURED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/archive`).set(authHeader(accessToken));
    
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ARCHIVED');
    expect(res.body.data.archivedAt).not.toBeNull();
  });

  it('AC-5: a proof archived from FEATURED with 5 of 6 slots now used -> restored -> FEATURED', async () => {
    const { accessToken, userId } = await registerAndLogin();
    for (let i = 0; i < 5; i++) await seedProof(userId, 'FEATURED');
    
    const proof = await seedProof(userId, 'FEATURED');
    await request(app).post(`/api/v1/proofs/${proof.id}/archive`).set(authHeader(accessToken));

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/restore`).set(authHeader(accessToken));
    
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('FEATURED');
  });

  it('AC-6: a proof archived from FEATURED with all 6 slots now used -> restored -> VERIFIED with meta flag', async () => {
    const { accessToken, userId } = await registerAndLogin();
    const proof = await seedProof(userId, 'FEATURED');
    await request(app).post(`/api/v1/proofs/${proof.id}/archive`).set(authHeader(accessToken));

    for (let i = 0; i < 6; i++) await seedProof(userId, 'FEATURED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/restore`).set(authHeader(accessToken));
    
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PUBLISHED');
    expect(res.body.meta.downgradedFromFeatured).toBe(true);
  });
});

describe('Role access', () => {
  it('AC-9: a non-owner features someone elses proof -> 404, not 403', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const proof = await seedProof(owner.userId, 'PUBLISHED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/feature`).set(authHeader(stranger.accessToken));
    // AC-9 (ticket 204): a 403 would confirm the proof exists to a non-owner.
    expect(res.status).toBe(404);
  });

  it('a partner cannot feature another owner?s proof', async () => {
    const owner = await registerAndLogin();
    const admin = await registerAndLogin({ role: 'PARTNER' });
    const proof = await seedProof(owner.userId, 'PUBLISHED');

    const res = await request(app).post(`/api/v1/proofs/${proof.id}/feature`).set(authHeader(admin.accessToken));
    expect(res.status).toBe(404);
  });
});
