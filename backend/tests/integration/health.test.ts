import { Writable } from 'node:stream';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '@/config/env.js';
import { createLogger } from '@/lib/logger.js';
import { createPrismaCheckDb } from '@/health/check-db.js';
import { createServer } from '@/server.js';

function silentLogger() {
  return createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));
}

function envFor(databaseUrl: string) {
  return loadEnv({
    DATABASE_URL: databaseUrl,
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  } as NodeJS.ProcessEnv);
}

describe('health endpoints against a real Postgres container', () => {
  let container: StartedPostgreSqlContainer;
  let prisma: PrismaClient;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:15-alpine').start();
    prisma = new PrismaClient({ datasources: { db: { url: container.getConnectionUri() } } });
    await prisma.$connect();
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
    await container.stop();
  });

  it('AC-2: GET /health returns 200 { status: "ok" } while Postgres is reachable', async () => {
    const app = createServer({
      env: envFor(container.getConnectionUri()),
      logger: silentLogger(),
      checkDb: createPrismaCheckDb(prisma),
    });

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('AC-3: GET /health/ready returns 200 with a postgres: ok check when Postgres is reachable', async () => {
    const app = createServer({
      env: envFor(container.getConnectionUri()),
      logger: silentLogger(),
      checkDb: createPrismaCheckDb(prisma),
    });

    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.postgres).toBe('ok');
  });

  it('AC-4: GET /health/ready returns 503 when Postgres is unreachable', async () => {
    const deadPrisma = new PrismaClient({
      datasources: { db: { url: 'postgresql://user:pass@127.0.0.1:1/nonexistent?connect_timeout=1' } },
    });
    const app = createServer({
      env: envFor(container.getConnectionUri()),
      logger: silentLogger(),
      checkDb: createPrismaCheckDb(deadPrisma),
    });

    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(503);

    await deadPrisma.$disconnect();
  }, 20_000);
});
