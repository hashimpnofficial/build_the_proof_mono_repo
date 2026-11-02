/**
 * Auth controller — integration-style unit tests.
 *
 * Focuses on the HTTP layer contract: correct status codes, safe response
 * envelopes, and cookie behaviour. Business logic is covered in
 * auth.service.test.ts; this file validates the controller's translation of
 * service outcomes to HTTP responses.
 */
import { Writable } from 'node:stream';
import 'express-async-errors';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/lib/logger.js';
import { requestContext } from '@/middleware/request-context.js';
import { errorHandler } from '@/middleware/error-handler.js';

// Sentry is mocked so tests don't require a DSN.
vi.mock('@/lib/sentry.js', () => ({
  captureError: vi.fn(),
  shouldCapture: vi.fn().mockReturnValue(false),
}));

// Stub auth service to isolate the controller.
vi.mock('@/modules/auth/auth.service.js', () => ({
  register: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  me: vi.fn(),
  changePassword: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  submitSurvey: vi.fn(),
  updateOnboardingProgress: vi.fn(),
  googleLogin: vi.fn(),
}));

import * as authService from '@/modules/auth/auth.service.js';
import { createAuthController } from '@/modules/auth/auth.controller.js';
import type { EmailSender } from '@/lib/email/email-sender.js';

const silentLogger = createLogger({}, new Writable({ write(_c, _e, cb) { cb(); } }));

const stubEmailSender: EmailSender = {
  sendPasswordReset: vi.fn(),
  sendEmailChange: vi.fn(),
};

function buildApp() {
  const controller = createAuthController({
    tokenConfig: {
      jwtAccessSecret: 'a'.repeat(32),
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 2592000,
    },
    emailSender: stubEmailSender,
  });

  const app = express();
  app.use(requestContext(silentLogger));
  app.use(cookieParser());
  app.use(express.json());

  // Minimal auth routes for the tests we care about.
  app.post('/auth/refresh', controller.refresh);
  app.post('/auth/logout', controller.logout);

  app.use(errorHandler);
  return app;
}

describe('auth controller — refresh endpoint', () => {
  it('missing refresh token produces a standard error envelope with code and requestId', async () => {
    const res = await request(buildApp()).post('/auth/refresh').send({});

    expect(res.status).toBe(401);
    // Must include all three standard envelope fields.
    expect(res.body.error.code).toBe('REFRESH_TOKEN_INVALID');
    expect(typeof res.body.error.message).toBe('string');
    expect(res.body.error.requestId).toBeTruthy();
    // Must NOT be the old non-standard shape.
    expect(res.body.error.message).not.toBe('Refresh token missing');
  });

  it('missing refresh token response does not leak internal details', async () => {
    const res = await request(buildApp()).post('/auth/refresh').send({});
    const raw = JSON.stringify(res.body);
    // Should not contain any stack trace markers.
    expect(raw).not.toContain('at ');
    expect(raw.toLowerCase()).not.toContain('.ts:');
  });

  it('a service error during refresh propagates through the standard error handler', async () => {
    const { UnauthenticatedError } = await import('@/lib/errors.js');
    vi.mocked(authService.refresh).mockRejectedValueOnce(new UnauthenticatedError('REFRESH_TOKEN_REUSED'));

    const res = await request(buildApp())
      .post('/auth/refresh')
      .send({ refreshToken: 'some-token' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    expect(res.body.error.requestId).toBeTruthy();
  });
});
