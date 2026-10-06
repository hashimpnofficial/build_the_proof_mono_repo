import { Writable } from 'node:stream';
import { Router, type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let prisma: PrismaClient;
let app: Express;
let record: typeof import('../../src/modules/audit/audit.service.js').record;

const VALID_PASSWORD = 'correct-horse-battery-staple';
const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const DELETED_ACTOR_ENTITY_ID = '22222222-2222-4222-8222-222222222222';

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
  const { createAuditController } = await import('@/modules/audit/audit.controller.js');
  const { createAuditRoutes } = await import('@/modules/audit/audit.routes.js');
  ({ record } = await import('@/modules/audit/audit.service.js'));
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
    emailSender: { async sendPasswordReset() {} },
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
  apiRoutes.use(createAuditRoutes(createAuditController()));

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
    'TRUNCATE TABLE "audit_logs", "refresh_tokens", "auth_credentials", "users" RESTART IDENTITY CASCADE;',
  );
});

function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

async function registerAndLogin(overrides: { role?: 'ADMIN' } = {}) {
  const email = uniqueEmail('user');
  await request(app).post('/api/v1/auth/register').send({ email, password: VALID_PASSWORD, displayName: 'Test User' });

  if (overrides.role === 'ADMIN') {
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  }

  const login = await request(app).post('/api/v1/auth/login').send({ email, password: VALID_PASSWORD });
  return { accessToken: login.body.data.accessToken as string, userId: login.body.data.user.id as string };
}

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

describe('GET /api/v1/audit-logs', () => {
  it('401 UNAUTHENTICATED with no token', async () => {
    const res = await request(app).get('/api/v1/audit-logs');
    expect(res.status).toBe(401);
  });

  it('AC-4: 403 for a non-admin', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app).get('/api/v1/audit-logs').set(authHeader(accessToken));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-5: 200 for a platform admin, newest-first', async () => {
    const { accessToken, userId } = await registerAndLogin({ role: 'ADMIN' });

    await record({ actorId: userId, action: 'company.created', entityType: 'Company', entityId: COMPANY_ID });
    await record({ actorId: userId, action: 'company.updated', entityType: 'Company', entityId: COMPANY_ID });
    await record({
      actorId: userId,
      action: 'company.verification.approved',
      entityType: 'Company',
      entityId: COMPANY_ID,
    });

    const res = await request(app)
      .get('/api/v1/audit-logs')
      .query({ entityType: 'Company', entityId: COMPANY_ID })
      .set(authHeader(accessToken));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.data.map((e: { action: string }) => e.action)).toEqual([
      'company.verification.approved',
      'company.updated',
      'company.created',
    ]);
  });

  it('AC-5: cursor-paginated', async () => {
    const { accessToken, userId } = await registerAndLogin({ role: 'ADMIN' });
    for (let i = 0; i < 5; i++) {
      await record({ actorId: userId, action: `company.step${i}`, entityType: 'Company', entityId: COMPANY_ID });
    }

    const firstPage = await request(app)
      .get('/api/v1/audit-logs')
      .query({ entityType: 'Company', entityId: COMPANY_ID, limit: 2 })
      .set(authHeader(accessToken));
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toHaveLength(2);
    expect(firstPage.body.meta.hasMore).toBe(true);
    expect(firstPage.body.meta.nextCursor).not.toBeNull();

    const secondPage = await request(app)
      .get('/api/v1/audit-logs')
      .query({ entityType: 'Company', entityId: COMPANY_ID, limit: 2, cursor: firstPage.body.meta.nextCursor })
      .set(authHeader(accessToken));
    expect(secondPage.status).toBe(200);

    const firstIds = firstPage.body.data.map((e: { id: string }) => e.id);
    const secondIds = secondPage.body.data.map((e: { id: string }) => e.id);
    expect(firstIds.filter((id: string) => secondIds.includes(id))).toEqual([]);
  });

  it('422 VALIDATION_FAILED when entityType is given without entityId', async () => {
    const { accessToken } = await registerAndLogin({ role: 'ADMIN' });
    const res = await request(app)
      .get('/api/v1/audit-logs')
      .query({ entityType: 'Company' })
      .set(authHeader(accessToken));
    expect(res.status).toBe(422);
  });

  it('AC-3: actorId is null on entries whose actor was deleted, and the entry is otherwise returned intact', async () => {
    const { accessToken } = await registerAndLogin({ role: 'ADMIN' });
    const { userId: actorId } = await registerAndLogin();

    await record({ actorId, action: 'company.created', entityType: 'Company', entityId: DELETED_ACTOR_ENTITY_ID });
    await prisma.user.delete({ where: { id: actorId } });

    const res = await request(app)
      .get('/api/v1/audit-logs')
      .query({ entityType: 'Company', entityId: DELETED_ACTOR_ENTITY_ID })
      .set(authHeader(accessToken));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].actorId).toBeNull();
    expect(res.body.data[0].action).toBe('company.created');
  });
});
