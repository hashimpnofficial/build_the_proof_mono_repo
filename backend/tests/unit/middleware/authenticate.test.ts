import {errorHandler} from '@/middleware/error-handler.js';
import { Writable } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { CompanyRole } from '@prisma/client';
import { createLogger } from '@/lib/logger.js';
import { signAccessToken } from '@/lib/jwt.js';
import { requestContext } from '@/middleware/request-context.js';
import { createAuthenticate } from '@/middleware/authenticate.js';

const SECRET = 'a'.repeat(32);

function buildApp(
  getTokenVersion: (userId: string) => Promise<number | null>,
  getMemberships: (userId: string) => Promise<Array<{ companyId: string; role: CompanyRole }>> = async () => [],
) {
  const app = express();
  app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));
  app.use(createAuthenticate({ jwtAccessSecret: SECRET, getTokenVersion, getMemberships }));
  app.get('/whoami', (req, res) => {
    res.json({ auth: req.auth });
  });
  app.use(errorHandler);
  return app;
}

describe('createAuthenticate', () => {
  it('sets req.auth to null and does not reject when no Authorization header is present', async () => {
    const app = buildApp(async () => 0);
    const res = await request(app).get('/whoami');
    expect(res.status).toBe(200);
    expect(res.body.auth).toBeNull();
  });

  it('sets req.auth to null for a malformed Authorization header', async () => {
    const app = buildApp(async () => 0);
    const res = await request(app).get('/whoami').set('Authorization', 'NotBearer xyz');
    expect(res.status).toBe(200);
    expect(res.body.auth).toBeNull();
  });

  it('sets req.auth to null for a garbage token', async () => {
    const app = buildApp(async () => 0);
    const res = await request(app).get('/whoami').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(200);
    expect(res.body.auth).toBeNull();
  });

  it('populates req.auth with userId, platformRole and empty memberships for a valid token', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const app = buildApp(async () => 0);
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.auth).toEqual({ userId: 'user-1', platformRole: 'BUILDER', memberships: [] });
  });

  it('populates req.auth.memberships with whatever getMemberships returns, fresh per request', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'COMPANY_USER', tv: 0 }, SECRET, 900);
    const app = buildApp(
      async () => 0,
      async () => [{ companyId: 'company-1', role: 'RECRUITER' as CompanyRole }],
    );
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.auth.memberships).toEqual([{ companyId: 'company-1', role: 'RECRUITER' }]);
  });

  it('sets req.auth to null when the token version is stale (password changed since issue)', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 1 }, SECRET, 900);
    const app = buildApp(async () => 2); // current tv has moved on
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.auth).toBeNull();
  });

  it('sets req.auth to null when the user no longer exists', async () => {
    const token = signAccessToken({ sub: 'ghost-user', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const app = buildApp(async () => null);
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.auth).toBeNull();
  });

  it('returns service unavailable when getTokenVersion throws', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const app = buildApp(async () => {
      throw new Error('db unreachable');
    });
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('returns service unavailable when getMemberships throws — fails closed to unauthenticated', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const app = buildApp(
      async () => 0,
      async () => {
        throw new Error('db unreachable');
      },
    );
    const res = await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('looks up the token version exactly once per request', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const getTokenVersion = vi.fn().mockResolvedValue(0);
    const app = buildApp(getTokenVersion);
    await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(getTokenVersion).toHaveBeenCalledTimes(1);
    expect(getTokenVersion).toHaveBeenCalledWith('user-1');
  });

  it('looks up memberships exactly once per request, for the token subject', async () => {
    const token = signAccessToken({ sub: 'user-1', role: 'BUILDER', tv: 0 }, SECRET, 900);
    const getMemberships = vi.fn().mockResolvedValue([]);
    const app = buildApp(async () => 0, getMemberships);
    await request(app).get('/whoami').set('Authorization', `Bearer ${token}`);
    expect(getMemberships).toHaveBeenCalledTimes(1);
    expect(getMemberships).toHaveBeenCalledWith('user-1');
  });

  it('does not look up memberships when the token itself is invalid (no wasted query)', async () => {
    const getMemberships = vi.fn().mockResolvedValue([]);
    const app = buildApp(async () => 0, getMemberships);
    await request(app).get('/whoami').set('Authorization', 'Bearer garbage');
    expect(getMemberships).not.toHaveBeenCalled();
  });
});
