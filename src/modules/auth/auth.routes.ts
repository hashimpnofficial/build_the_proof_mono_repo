import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { UnauthenticatedError } from '@/lib/errors.js';
import { validate } from '@/middleware/validate.js';
import {
  createLoginRateLimiter,
  createPasswordResetRequestRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
} from '@/middleware/rate-limit.js';
import type { AuthController } from './auth.controller.js';
import * as s from './auth.schema.js';

// Ticket 002 owns the shared requireAuth/requireRole middleware suite. Until it lands,
// this is the narrow local gate these four endpoints need to function at all.
function requireAuthenticated(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthenticatedError('UNAUTHENTICATED'));
    return;
  }
  next();
}

export interface AuthRateLimiters {
  register?: RequestHandler;
  login?: RequestHandler;
  refresh?: RequestHandler;
  passwordResetRequest?: RequestHandler;
}

export function createAuthRoutes(controller: AuthController, rateLimiters: AuthRateLimiters = {}): Router {
  const router = Router();

  router.post(
    '/register',
    rateLimiters.register ?? createRegisterRateLimiter(),
    validate({ body: s.registerBody }),
    controller.register,
  );

  router.post(
    '/login',
    rateLimiters.login ?? createLoginRateLimiter(),
    validate({ body: s.loginBody }),
    controller.login,
  );

  router.post(
    '/refresh',
    rateLimiters.refresh ?? createRefreshRateLimiter(),
    validate({ body: s.refreshBody }),
    controller.refresh,
  );

  router.post('/logout', requireAuthenticated, validate({ body: s.logoutBody }), controller.logout);

  router.post('/logout-all', requireAuthenticated, controller.logoutAll);

  router.get('/me', requireAuthenticated, controller.me);

  router.post(
    '/change-password',
    requireAuthenticated,
    validate({ body: s.changePasswordBody }),
    controller.changePassword,
  );

  router.post(
    '/request-password-reset',
    rateLimiters.passwordResetRequest ?? createPasswordResetRequestRateLimiter(),
    validate({ body: s.requestPasswordResetBody }),
    controller.requestPasswordReset,
  );

  router.post('/google', validate({ body: s.googleLoginBody }), controller.googleLogin);

  router.post('/reset-password', validate({ body: s.resetPasswordBody }), controller.resetPassword);

  router.post('/survey', requireAuthenticated, validate({ body: s.surveyBody }), controller.submitSurvey);

  router.post('/onboarding', requireAuthenticated, validate({ body: s.updateOnboardingBody }), controller.updateOnboardingProgress);

  return router;
}
