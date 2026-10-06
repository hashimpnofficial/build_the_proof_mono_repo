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

  const { createProofReviewService } = await import('@/modules/proof/proof-review.service.js');
  const { createProofReviewController } = await import('@/modules/proof/proof-review.controller.js');
  const { createProofReviewRoutes } = await import('@/modules/proof/proof-review.routes.js');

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

  const proofReviewController = createProofReviewController({ reviewService: createProofReviewService() });

  const NO_PRACTICAL_LIMIT = { windowMs: 60_000, limit: 100_000 };
  const apiRoutes = Router();
  apiRoutes.use(
    '/auth',
    createAuthRoutes(authController, {
      register: createRegisterRateLimiter(NO_PRACTICAL_LIMIT),
      login: createLoginRateLimiter(NO_PRACTICAL_LIMIT),
    }),
  );
  apiRoutes.use('/review/proofs', createProofReviewRoutes(proofReviewController));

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

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "proof_reviews", "proof_status_events", "proofs", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "skills", "skill_categories" RESTART IDENTITY CASCADE;');
  await prisma.skillCategory.create({
    data: { id: 'cat-1', slug: 'programming', name: 'Programming', colorToken: 'blue', sortOrder: 0 },
  });
});

function uniqueEmail(): string {
  return `-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerAndLogin(overrides: { role?: 'BUILDER' | 'ADMIN' | 'MENTOR' } = {}) {
  const email = uniqueEmail();
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });
  if (overrides.role && overrides.role !== 'BUILDER') {
    await prisma.user.update({ where: { email }, data: { role: overrides.role } });
  }
  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { email, accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

async function seedProof(ownerId: string, status: 'DRAFT' | 'VERIFIED' | 'FEATURED' | 'REJECTED' = 'VERIFIED') {
  const needsVerifiedAt = status === 'VERIFIED' || status === 'FEATURED';
  return prisma.proof.create({
    data: {
      ownerId,
      slug: `proof-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: 'A Proof',
      summary: 'A summary',
      description: 'A description',
      skillCategoryId: 'cat-1',
      status,
      verifiedAt: needsVerifiedAt ? new Date() : null,
      featuredAt: status === 'FEATURED' ? new Date() : null,
    },
  });
}

describe('POST /review/proofs/:id/takedown', () => {
  it('AC-1: ADMIN takes down a VERIFIED proof -> REJECTED, ProofReview written', async () => {
    const { accessToken: adminToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'VERIFIED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/takedown`)
      .set(authHeader(adminToken))
      .send({ reason: 'Evidence links point to a private repository.' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');

    const review = await prisma.proofReview.findFirst({ where: { proofId: proof.id } });
    expect(review?.decision).toBe('REJECTED');
    expect(review?.reason).toBe('Evidence links point to a private repository.');
  });

  it('AC-2: a non-ADMIN (BUILDER) attempting takedown -> 403', async () => {
    const { accessToken: builderToken, userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'VERIFIED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/takedown`)
      .set(authHeader(builderToken))
      .send({ reason: 'Trying to take down my own proof.' });

    expect(res.status).toBe(403);
  });

  it('AC-3: MENTOR no longer has takedown authority -> 403', async () => {
    const { accessToken: mentorToken } = await registerAndLogin({ role: 'MENTOR' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'VERIFIED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/takedown`)
      .set(authHeader(mentorToken))
      .send({ reason: 'Mentors are no longer moderators.' });

    expect(res.status).toBe(403);
  });

  it('AC-4: a reason under 20 characters -> 422', async () => {
    const { accessToken: adminToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'VERIFIED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/takedown`)
      .set(authHeader(adminToken))
      .send({ reason: 'too short' });

    expect(res.status).toBe(422);
  });

  it('AC-5: a DRAFT proof taken down -> 409 PROOF_INVALID_TRANSITION', async () => {
    const { accessToken: adminToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'DRAFT');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/takedown`)
      .set(authHeader(adminToken))
      .send({ reason: 'Not published yet, cannot take down.' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROOF_INVALID_TRANSITION');
  });
});

describe('POST /review/proofs/:id/reinstate', () => {
  it('AC-6: ADMIN reinstates a REJECTED proof -> VERIFIED, verifiedAt set', async () => {
    const { accessToken: adminToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'REJECTED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/reinstate`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('VERIFIED');
    expect(res.body.data.verifiedAt).not.toBeNull();
  });

  it('AC-7: reinstating a VERIFIED (never-taken-down) proof -> 409 PROOF_INVALID_TRANSITION', async () => {
    const { accessToken: adminToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: builderId } = await registerAndLogin();
    const proof = await seedProof(builderId, 'VERIFIED');

    const res = await request(app)
      .post(`/api/v1/review/proofs/${proof.id}/reinstate`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROOF_INVALID_TRANSITION');
  });
});
