import { hashRefreshToken } from '@/lib/refresh-token.js';
import { Writable } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { errorHandler } from '@/middleware/error-handler.js';
import { requestContext } from '@/middleware/request-context.js';
import {
  createGlobalRateLimiter,
  createLoginRateLimiter,
  createPasswordResetRequestRateLimiter,
  createRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
} from '@/middleware/rate-limit.js';

function buildApp(limiter: express.RequestHandler) {
  const app = express();
  app.use(express.json());
  app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));
  app.post('/x', limiter, (_req, res) => res.status(204).end());
  app.use(errorHandler);
  return app;
}

describe('createRateLimiter (generic factory, validation-and-errors.md §8)', () => {
  it('applies the configured window/limit and rejects over budget with 429 RATE_LIMITED', async () => {
    const app = buildApp(createRateLimiter({ windowMs: 60_000, limit: 2 }));

    expect((await request(app).post('/x').send({})).status).toBe(204);
    expect((await request(app).post('/x').send({})).status).toBe(204);

    const res = await request(app).post('/x').send({});
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('AC-8: a 429 response carries Retry-After and X-RateLimit-* headers', async () => {
    const app = buildApp(createRateLimiter({ windowMs: 60_000, limit: 1 }));

    await request(app).post('/x').send({});
    const res = await request(app).post('/x').send({});

    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBeDefined();
    expect(res.headers['x-ratelimit-limit']).toBeDefined();
    expect(res.headers['x-ratelimit-remaining']).toBeDefined();
    expect(res.headers['x-ratelimit-reset']).toBeDefined();
  });

  it('accepts a custom keyGenerator', async () => {
    const app = buildApp(
      createRateLimiter({
        windowMs: 60_000,
        limit: 1,
        keyGenerator: (req) => (req.body as { key?: string }).key ?? 'default',
      }),
    );

    expect((await request(app).post('/x').send({ key: 'a' })).status).toBe(204);
    expect((await request(app).post('/x').send({ key: 'a' })).status).toBe(429);
    expect((await request(app).post('/x').send({ key: 'b' })).status).toBe(204);
  });
});

describe('createGlobalRateLimiter', () => {
  it('does not trust spoofed forwarded IPs for a short IPv4-mapped IPv6 subnet', async () => {
    const app = buildApp(createGlobalRateLimiter({ windowMs: 60_000, limit: 1 }));
    app.set('trust proxy', '::ffff:10.0.0.0/8');
    expect((await request(app).post('/x').set('X-Forwarded-For', '203.0.113.1')).status).toBe(204);
    expect((await request(app).post('/x').set('X-Forwarded-For', '203.0.113.2')).status).toBe(429);
  });
  it('applies a single IP-keyed budget across all routes, per backend-overview.md §4 step 4', async () => {
    const app = buildApp(createGlobalRateLimiter({ windowMs: 60_000, limit: 2 }));

    expect((await request(app).post('/x').send({})).status).toBe(204);
    expect((await request(app).post('/x').send({})).status).toBe(204);

    const res = await request(app).post('/x').send({});
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('createRegisterRateLimiter', () => {
  it('allows up to the limit, then rejects with 429 RATE_LIMITED', async () => {
    const app = buildApp(createRegisterRateLimiter({ windowMs: 60_000, limit: 2 }));

    expect((await request(app).post('/x').send({})).status).toBe(204);
    expect((await request(app).post('/x').send({})).status).toBe(204);

    const res = await request(app).post('/x').send({});
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
  });
});

describe('createLoginRateLimiter', () => {
  it('keys on IP + email: different emails from the same IP get independent budgets', async () => {
    const app = buildApp(createLoginRateLimiter({ windowMs: 60_000, limit: 1 }));

    expect((await request(app).post('/x').send({ email: 'a@example.com' })).status).toBe(204);
    // a@example.com is now over budget...
    expect((await request(app).post('/x').send({ email: 'a@example.com' })).status).toBe(429);
    // ...but b@example.com, same IP, has its own budget.
    expect((await request(app).post('/x').send({ email: 'b@example.com' })).status).toBe(204);
  });
});

vi.mock('@/lib/prisma.js',()=>({prisma:{refreshToken:{findUnique:vi.fn(async ({where}:{where:{tokenHash:string}})=>({sessionId:where.tokenHash===hashRefreshToken('token-a')?'session-a':'session-b'}))}}}));

describe('createRefreshRateLimiter', () => {
  it('keys on the resolved session', async () => {
    const app = buildApp(createRefreshRateLimiter({ windowMs: 60_000, limit: 1 }));

    expect((await request(app).post('/x').send({ refreshToken: 'token-a' })).status).toBe(204);
    expect((await request(app).post('/x').send({ refreshToken: 'token-a' })).status).toBe(429);
    expect((await request(app).post('/x').send({ refreshToken: 'token-b' })).status).toBe(204);
  });
});

describe('createPasswordResetRequestRateLimiter', () => {
  it('keys on email', async () => {
    const app = buildApp(createPasswordResetRequestRateLimiter({ windowMs: 60_000, limit: 1 }));

    expect((await request(app).post('/x').send({ email: 'a@example.com' })).status).toBe(204);
    expect((await request(app).post('/x').send({ email: 'a@example.com' })).status).toBe(429);
  });
});
