import { Writable } from 'node:stream';
import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/logger.js';
import { ConflictError, NotFoundError, UnauthenticatedError } from '@/lib/errors.js';
import { requestContext } from '@/middleware/request-context.js';
import { errorHandler } from '@/middleware/error-handler.js';

// Mock Sentry capture so we can assert on it without an actual DSN
vi.mock('@/lib/sentry.js', () => ({
  captureError: vi.fn(),
  shouldCapture: vi.fn().mockImplementation((err) => err.status >= 500),
}));

import { captureError } from '@/lib/sentry.js';

function prismaError(code: string, meta: Record<string, unknown> = {}) {
  return new Prisma.PrismaClientKnownRequestError('simulated prisma error', {
    code,
    clientVersion: '5.22.0',
    meta,
  });
}

function buildApp() {
  const app = express();
  app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));

  app.get('/not-found', () => {
    throw new NotFoundError('PROOF_NOT_FOUND');
  });
  app.get('/conflict-with-details', () => {
    throw new ConflictError('PROOF_ALREADY_CLAIMED', { from: 'A', to: 'B' });
  });
  app.get('/boom', () => {
    throw new Error('something broke internally: password=hunter2');
  });
  app.get('/boom-async', async () => {
    await Promise.resolve();
    throw new Error('async failure');
  });
  app.get('/prisma/unique-mapped', () => {
    throw prismaError('P2002', { target: ['email'] });
  });
  app.get('/prisma/unique-unmapped', () => {
    throw prismaError('P2002', { target: ['some_unmapped_constraint'] });
  });
  app.get('/prisma/fk', () => {
    throw prismaError('P2003');
  });
  app.get('/prisma/not-found', () => {
    throw prismaError('P2025');
  });
  app.get('/prisma/deadlock', () => {
    throw prismaError('P2034');
  });
  app.get('/token-reused', () => {
    throw new UnauthenticatedError('REFRESH_TOKEN_REUSED');
  });
  app.get('/oauth-not-configured', () => {
    throw new UnauthenticatedError('OAUTH_NOT_CONFIGURED' as never);
  });

  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  beforeEach(() => {
    vi.mocked(captureError).mockClear();
  });

  it('maps an AppError to its declared status and envelope', async () => {
    const res = await request(buildApp()).get('/not-found');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROOF_NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('returns a specific not-found message for resource-specific codes', async () => {
    const res = await request(buildApp()).get('/not-found');
    expect(res.body.error.message).toBe('The requested proof was not found.');
  });

  it('includes details on the AppError when provided', async () => {
    const res = await request(buildApp()).get('/conflict-with-details');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROOF_ALREADY_CLAIMED');
    expect(res.body.error.details).toEqual({ from: 'A', to: 'B' });
  });

  it('maps an unhandled exception to 500 with only code, message, requestId — no stack, no exception message', async () => {
    const res = await request(buildApp()).get('/boom');
    expect(res.status).toBe(500);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('hunter2');
    expect(raw).not.toContain('something broke internally');
    expect(raw.toLowerCase()).not.toContain('.ts:');
    expect(raw).not.toContain('at ');
  });

  it('maps an unhandled exception thrown from an async handler to 500 with the same safe envelope', async () => {
    const res = await request(buildApp()).get('/boom-async');
    expect(res.status).toBe(500);
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    expect(JSON.stringify(res.body)).not.toContain('async failure');
  });

  it('every error response carries the requestId from the current request', async () => {
    const res = await request(buildApp()).get('/boom');
    expect(res.body.error.requestId).toBeTruthy();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('maps P2002 on a known constraint name to its registered code and 409', async () => {
    const res = await request(buildApp()).get('/prisma/unique-mapped');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('maps P2002 on an unmapped constraint to a generic 409 CONSTRAINT_VIOLATION', async () => {
    const res = await request(buildApp()).get('/prisma/unique-unmapped');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONSTRAINT_VIOLATION');
  });

  it('maps P2003 (foreign key violation) to 422 REFERENCED_ENTITY_NOT_FOUND', async () => {
    const res = await request(buildApp()).get('/prisma/fk');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('REFERENCED_ENTITY_NOT_FOUND');
  });

  it('maps P2025 (record not found) to 404 NOT_FOUND', async () => {
    const res = await request(buildApp()).get('/prisma/not-found');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('maps P2034 (write conflict) to 409 CONCURRENT_MODIFICATION', async () => {
    const res = await request(buildApp()).get('/prisma/deadlock');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONCURRENT_MODIFICATION');
  });

  it('a mapped Prisma error response also carries only code, message, requestId (no meta leakage)', async () => {
    const res = await request(buildApp()).get('/prisma/unique-mapped');
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
  });

  describe('Sentry capture', () => {
    it('captures a 500 unhandled error to Sentry', async () => {
      await request(buildApp()).get('/boom');
      expect(captureError).toHaveBeenCalledOnce();
    });

    it('does NOT capture a 404 AppError to Sentry', async () => {
      await request(buildApp()).get('/not-found');
      expect(captureError).not.toHaveBeenCalled();
    });

    it('does NOT capture a mapped P2025 (expected not-found) to Sentry', async () => {
      await request(buildApp()).get('/prisma/not-found');
      expect(captureError).not.toHaveBeenCalled();
    });

    it('captures a REFRESH_TOKEN_REUSED security event to Sentry (security significance overrides 4xx rule)', async () => {
      // shouldCapture is mocked to return true for REFRESH_TOKEN_REUSED
      vi.mocked(captureError as ReturnType<typeof vi.fn>);
      const sentryMock = vi.mocked(captureError);

      // Re-mock shouldCapture for this test to include the security code
      const { shouldCapture: mockShouldCapture } = await import('@/lib/sentry.js');
      vi.mocked(mockShouldCapture).mockImplementation((err) => {
        if (err.code === 'REFRESH_TOKEN_REUSED') return true;
        return err.status >= 500;
      });

      await request(buildApp()).get('/token-reused');
      expect(sentryMock).toHaveBeenCalledOnce();
    });
  });

  describe('GENERIC_MESSAGES coverage', () => {
    it('REFRESH_TOKEN_REUSED has a clear security message', async () => {
      const res = await request(buildApp()).get('/token-reused');
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Your session has been invalidated for security reasons. Please log in again.');
    });

    it('OAUTH_NOT_CONFIGURED has a safe public message', async () => {
      // OAUTH_NOT_CONFIGURED is now in the registry — test it renders correctly
      const app = express();
      app.use(requestContext(createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }))));
      // Simulate throwing with this code
      const { ValidationError } = await import('@/lib/errors.js');
      app.get('/test', () => { throw new ValidationError('OAUTH_NOT_CONFIGURED'); });
      app.use(errorHandler);

      const res = await request(app).get('/test');
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('OAUTH_NOT_CONFIGURED');
      expect(res.body.error.message).toBe('Google sign-in is not available at this time.');
    });
  });
});
