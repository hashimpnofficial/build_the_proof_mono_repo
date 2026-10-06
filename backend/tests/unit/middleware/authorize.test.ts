import { Writable } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/types/actor.js';
import { createLogger } from '@/lib/logger.js';
import { errorHandler } from '@/middleware/error-handler.js';
import { requestContext } from '@/middleware/request-context.js';
import {
  createRequireProofOwner,
  optionalAuth,
  requireAuth,
  requireCompanyRole,
  requirePlatformRole,
  requireSelf,
} from '@/middleware/authorize.js';

function buildApp(auth: Actor | null, middleware: express.RequestHandler, routePath = '/x') {
  const app = express();
  app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));
  app.use((req, _res, next) => {
    req.auth = auth;
    next();
  });
  app.get(routePath, middleware, (_req, res) => res.status(200).json({ ok: true }));
  app.use(errorHandler);
  return app;
}

function anActor(overrides: Partial<Actor> = {}): Actor {
  return { userId: 'user-1', platformRole: 'BUILDER', memberships: [], ...overrides };
}

describe('requireAuth', () => {
  it('AC-1: 401 UNAUTHENTICATED with no auth', async () => {
    const res = await request(buildApp(null, requireAuth)).get('/x');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('passes through when authenticated', async () => {
    const res = await request(buildApp(anActor(), requireAuth)).get('/x');
    expect(res.status).toBe(200);
  });
});

describe('requirePlatformRole', () => {
  it('401 UNAUTHENTICATED with no auth', async () => {
    const res = await request(buildApp(null, requirePlatformRole('ADMIN'))).get('/x');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('AC-2: 403 FORBIDDEN for the wrong platform role', async () => {
    const res = await request(buildApp(anActor({ platformRole: 'BUILDER' }), requirePlatformRole('ADMIN'))).get(
      '/x',
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('passes for the exact matching role', async () => {
    const res = await request(buildApp(anActor({ platformRole: 'ADMIN' }), requirePlatformRole('ADMIN'))).get(
      '/x',
    );
    expect(res.status).toBe(200);
  });

  it('accepts multiple allowed roles', async () => {
    const guard = requirePlatformRole('MENTOR', 'ADMIN');
    const asMentor = await request(buildApp(anActor({ platformRole: 'MENTOR' }), guard)).get('/x');
    const asAdmin = await request(buildApp(anActor({ platformRole: 'ADMIN' }), guard)).get('/x');
    const asBuilder = await request(buildApp(anActor({ platformRole: 'BUILDER' }), guard)).get('/x');
    expect(asMentor.status).toBe(200);
    expect(asAdmin.status).toBe(200);
    expect(asBuilder.status).toBe(403);
  });
});

describe('requireCompanyRole', () => {
  const routePath = '/companies/:companyId/x';

  it('401 UNAUTHENTICATED with no auth', async () => {
    const res = await request(buildApp(null, requireCompanyRole('VIEWER'), routePath)).get('/companies/c1/x');
    expect(res.status).toBe(401);
  });

  it('AC-3: 403 COMPANY_FORBIDDEN when the actor has no membership in the company', async () => {
    const res = await request(
      buildApp(anActor({ memberships: [] }), requireCompanyRole('VIEWER'), routePath),
    ).get('/companies/c1/x');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('AC-4: a platform ADMIN with no company membership anywhere still passes', async () => {
    const res = await request(
      buildApp(anActor({ platformRole: 'ADMIN', memberships: [] }), requireCompanyRole('OWNER'), routePath),
    ).get('/companies/c1/x');
    expect(res.status).toBe(200);
  });

  it('passes when the member meets the rank floor', async () => {
    const actor = anActor({ memberships: [{ companyId: 'c1', role: 'RECRUITER' }] });
    const res = await request(buildApp(actor, requireCompanyRole('VIEWER'), routePath)).get('/companies/c1/x');
    expect(res.status).toBe(200);
  });

  it('403 COMPANY_FORBIDDEN when the member is below the rank floor', async () => {
    const actor = anActor({ memberships: [{ companyId: 'c1', role: 'VIEWER' }] });
    const res = await request(buildApp(actor, requireCompanyRole('RECRUITER'), routePath)).get(
      '/companies/c1/x',
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('COMPANY_FORBIDDEN');
  });

  it('checks membership in the specific :companyId from the route, not any company', async () => {
    const actor = anActor({ memberships: [{ companyId: 'other-company', role: 'OWNER' }] });
    const res = await request(buildApp(actor, requireCompanyRole('VIEWER'), routePath)).get('/companies/c1/x');
    expect(res.status).toBe(403);
  });
});

describe('createRequireProofOwner', () => {
  const routePath = '/proofs/:proofId/x';

  it('401 UNAUTHENTICATED with no auth', async () => {
    const guard = createRequireProofOwner(async () => 'owner-1');
    const res = await request(buildApp(null, guard, routePath)).get('/proofs/p1/x');
    expect(res.status).toBe(401);
  });

  it('403 PROOF_FORBIDDEN when the actor is not the owner', async () => {
    const guard = createRequireProofOwner(async () => 'someone-else');
    const res = await request(buildApp(anActor({ userId: 'user-1' }), guard, routePath)).get('/proofs/p1/x');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROOF_FORBIDDEN');
  });

  it('passes when the actor is the owner', async () => {
    const guard = createRequireProofOwner(async () => 'user-1');
    const res = await request(buildApp(anActor({ userId: 'user-1' }), guard, routePath)).get('/proofs/p1/x');
    expect(res.status).toBe(200);
  });

  it('ADMIN bypasses ownership entirely, without even calling the lookup', async () => {
    const getOwner = vi.fn().mockResolvedValue('someone-else');
    const guard = createRequireProofOwner(getOwner);
    const res = await request(
      buildApp(anActor({ userId: 'user-1', platformRole: 'ADMIN' }), guard, routePath),
    ).get('/proofs/p1/x');
    expect(res.status).toBe(200);
    expect(getOwner).not.toHaveBeenCalled();
  });

  it('404 NOT_FOUND when the proof does not exist', async () => {
    const guard = createRequireProofOwner(async () => null);
    const res = await request(buildApp(anActor({ userId: 'user-1' }), guard, routePath)).get('/proofs/p1/x');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('requireSelf', () => {
  const routePath = '/users/:userId/x';

  it('401 UNAUTHENTICATED with no auth', async () => {
    const res = await request(buildApp(null, requireSelf('userId'), routePath)).get('/users/u1/x');
    expect(res.status).toBe(401);
  });

  it('403 FORBIDDEN when acting on someone else\'s record', async () => {
    const res = await request(
      buildApp(anActor({ userId: 'u1' }), requireSelf('userId'), routePath),
    ).get('/users/u2/x');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('passes when acting on your own record', async () => {
    const res = await request(
      buildApp(anActor({ userId: 'u1' }), requireSelf('userId'), routePath),
    ).get('/users/u1/x');
    expect(res.status).toBe(200);
  });

  it('an ADMIN does NOT bypass requireSelf — the short-circuit lives in exactly two places, not here', async () => {
    const res = await request(
      buildApp(anActor({ userId: 'admin-1', platformRole: 'ADMIN' }), requireSelf('userId'), routePath),
    ).get('/users/u2/x');
    expect(res.status).toBe(403);
  });
});

describe('optionalAuth', () => {
  it('passes through with no auth', async () => {
    const res = await request(buildApp(null, optionalAuth)).get('/x');
    expect(res.status).toBe(200);
  });

  it('passes through when authenticated, leaving req.auth untouched', async () => {
    const res = await request(buildApp(anActor(), optionalAuth)).get('/x');
    expect(res.status).toBe(200);
  });
});
