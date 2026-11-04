import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { UnauthenticatedError } from '@/lib/errors.js';
import { validate } from '@/middleware/validate.js';
import {
  createLoginRateLimiter,
  createPasswordResetRequestRateLimiter,
  createChangePasswordRateLimiter,
  createResetPasswordRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
  createRateLimiter,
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
  sessionOrigin?: RequestHandler;
  google?: RequestHandler;
  twoFactor?: RequestHandler;
}

export function createAuthRoutes(controller: AuthController, rateLimiters: AuthRateLimiters = {}): Router {
  const router = Router();
  if (rateLimiters.sessionOrigin) router.use(rateLimiters.sessionOrigin);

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

  router.post('/logout', validate({ body: s.logoutBody }), controller.logout);

  router.post('/logout-all', requireAuthenticated, controller.logoutAll);

  router.get('/me', requireAuthenticated, controller.me);
  const twoFactorLimit = rateLimiters.twoFactor ?? createRateLimiter({ windowMs: 60000, limit: 10 });
  router.post('/2fa/setup', requireAuthenticated, twoFactorLimit, validate({ body: s.twoFactorSetupBody }), controller.startTwoFactor);
  router.post('/2fa/enable', requireAuthenticated, twoFactorLimit, validate({ body: s.twoFactorEnableBody }), controller.enableTwoFactor);
  router.post('/2fa/disable', requireAuthenticated, twoFactorLimit, validate({ body: s.twoFactorDisableBody }), controller.disableTwoFactor);
  router.post('/request-email-change', requireAuthenticated, createRateLimiter({ windowMs: 60000, limit: 5 }), validate({ body: s.requestEmailChangeBody }), controller.requestEmailChange);
  router.post('/confirm-email-change', createRateLimiter({ windowMs: 60000, limit: 20 }), validate({ body: s.confirmEmailChangeBody }), controller.confirmEmailChange);
  router.patch('/me', requireAuthenticated, validate({ body: s.updateMeBody }), controller.updateMe);
  router.post('/deactivate', requireAuthenticated, createRateLimiter({ windowMs: 60000, limit: 5 }), validate({ body: s.deactivateAccountBody }), controller.deactivateAccount);
  router.delete('/me', requireAuthenticated, createRateLimiter({ windowMs: 60000, limit: 5 }), validate({ body: s.deleteAccountBody }), controller.deleteAccount);

  router.post(
    '/change-password',
    requireAuthenticated,
    createChangePasswordRateLimiter(),
    validate({ body: s.changePasswordBody }),
    controller.changePassword,
  );

  router.post(
    '/request-password-reset',
    rateLimiters.passwordResetRequest ?? createPasswordResetRequestRateLimiter(),
    validate({ body: s.requestPasswordResetBody }),
    controller.requestPasswordReset,
  );

  router.post('/google', rateLimiters.google ?? createRateLimiter({windowMs: 60000, limit: 20}), validate({ body: s.googleLoginBody }), controller.googleLogin);

  router.post('/reset-password', createResetPasswordRateLimiter(), validate({ body: s.resetPasswordBody }), controller.resetPassword);

  router.post('/survey', requireAuthenticated, validate({ body: s.surveyBody }), controller.submitSurvey);

  router.post('/onboarding', requireAuthenticated, validate({ body: s.updateOnboardingBody }), controller.updateOnboardingProgress);

  return router;
}
