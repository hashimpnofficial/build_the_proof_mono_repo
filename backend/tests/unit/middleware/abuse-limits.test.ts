import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  createChangePasswordRateLimiter,
  createProofViewRateLimiter,
  createResetPasswordRateLimiter,
} from '@/middleware/rate-limit.js';
import { computeViewerHash } from '@/modules/proof/proof-public.service.js';

function appWith(limiter: express.RequestHandler, auth?: { userId: string }) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { if (auth) (req as unknown as { auth: unknown }).auth = auth; next(); });
  app.post('/x', limiter, (_req, res) => { res.status(204).end(); });
  return app;
}

describe('limits on public and token endpoints (BTP-QA-007)', () => {
  it('caps proof view counting per IP', async () => {
    const app = appWith(createProofViewRateLimiter({ limit: 3 }));
    for (let i = 0; i < 3; i++) expect((await request(app).post('/x')).status).toBe(204);
    expect((await request(app).post('/x')).status).toBe(429);
  });

  it('caps password-reset token attempts', async () => {
    const app = appWith(createResetPasswordRateLimiter({ limit: 2 }));
    expect((await request(app).post('/x').send({ token: 'a' })).status).toBe(204);
    expect((await request(app).post('/x').send({ token: 'b' })).status).toBe(204);
    expect((await request(app).post('/x').send({ token: 'c' })).status).toBe(429);
  });

  it('caps current-password guesses per signed-in user, not per shared IP', async () => {
    const alice = appWith(createChangePasswordRateLimiter({ limit: 1 }), { userId: 'alice' });
    expect((await request(alice).post('/x')).status).toBe(204);
    expect((await request(alice).post('/x')).status).toBe(429);
    // A different user from the same address is not affected by alice's attempts.
    const bob = appWith(createChangePasswordRateLimiter({ limit: 1 }), { userId: 'bob' });
    expect((await request(bob).post('/x')).status).toBe(204);
  });
});

describe('viewer de-duplication (BTP-QA-007)', () => {
  it('an anonymous visitor cannot become a new viewer by changing the user agent', () => {
    expect(computeViewerHash('1.2.3.4', 'Chrome', null)).toBe(computeViewerHash('1.2.3.4', 'Firefox', null));
  });
  it('different addresses are different viewers', () => {
    expect(computeViewerHash('1.2.3.4', 'Chrome', null)).not.toBe(computeViewerHash('5.6.7.8', 'Chrome', null));
  });
  it('a signed-in viewer counts once wherever they connect from', () => {
    expect(computeViewerHash('1.2.3.4', 'Chrome', 'u1')).toBe(computeViewerHash('9.9.9.9', 'Safari', 'u1'));
  });
});
