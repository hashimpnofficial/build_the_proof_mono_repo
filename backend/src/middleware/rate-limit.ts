import type { Request, RequestHandler } from 'express';
import { rateLimit, type RateLimitExceededEventHandler } from 'express-rate-limit';
import { hashRefreshToken } from '@/lib/refresh-token.js';
import { RateLimitError } from '@/lib/errors.js';

export interface RateLimitOverrides {
  windowMs?: number;
  limit?: number;
}

export interface CreateRateLimiterOptions {
  windowMs: number;
  limit: number;
  keyGenerator?: (req: Request) => string | Promise<string>;
}

function emailFromBody(body: unknown): string {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.toLowerCase() : '';
}

const rejectWithRateLimited: RateLimitExceededEventHandler = (_req, _res, next) => {
  next(new RateLimitError('RATE_LIMITED'));
};

// Generic factory per validation-and-errors.md §8: configurable window/max/key.
// Every specific limiter below is a thin, named configuration of this one.
export function createRateLimiter(options: CreateRateLimiterOptions): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: false,
    legacyHeaders: true, // X-RateLimit-{Limit,Remaining,Reset} + Retry-After, per §8
    ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
    handler: rejectWithRateLimited,
  });
}

export function createGlobalRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 1000,
    limit: overrides.limit ?? 300,
  });
}

export function createRegisterRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 60 * 1000,
    limit: overrides.limit ?? 100,
  });
}

export function createLoginRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 15 * 60 * 1000,
    limit: overrides.limit ?? 5,
    keyGenerator: (req) => `${req.ip ?? 'unknown'}:${emailFromBody(req.body)}`,
  });
}

export function createRefreshRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 1000,
    limit: overrides.limit ?? 10,
    keyGenerator: async (req) => {
      const token = req.cookies?.refreshToken || (req.body as {refreshToken?: unknown} | undefined)?.refreshToken;
      if (typeof token !== 'string' || !token) return `ip:${req.ip ?? 'unknown'}`;
      const {prisma} = await import('@/lib/prisma.js');
      const row = await prisma.refreshToken.findUnique({where: {tokenHash: hashRefreshToken(token)}, select: {sessionId: true}});
      return row?.sessionId ? `session:${row.sessionId}` : `ip:${req.ip ?? 'unknown'}`;
    },
  });
}

export function createPasswordResetRequestRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 60 * 1000,
    limit: overrides.limit ?? 3,
    keyGenerator: (req) => emailFromBody(req.body),
  });
}

/** Proof view counter: 60/min per IP (it is public and unauthenticated, so it is trivial to spam). */
export function createProofViewRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 1000,
    limit: overrides.limit ?? 60,
  });
}

/** Password-reset token attempts: tokens are long, but nothing else bounded guessing them. */
export function createResetPasswordRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 15 * 60 * 1000,
    limit: overrides.limit ?? 10,
  });
}

/** Current-password guesses while changing a password, counted per signed-in user. */
export function createChangePasswordRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 15 * 60 * 1000,
    limit: overrides.limit ?? 5,
    keyGenerator: (req) => (req as { auth?: { userId?: string } }).auth?.userId ?? `ip:${req.ip ?? 'unknown'}`,
  });
}

export function createInviteRateLimiter(overrides: RateLimitOverrides = {}): RequestHandler {
  return createRateLimiter({
    windowMs: overrides.windowMs ?? 60 * 60 * 1000,
    limit: overrides.limit ?? 50,
    // Per company, not per caller — api/company.md §5: "> 50 per hour per company".
    keyGenerator: (req) => {
      const companyId = req.params.companyId;
      return typeof companyId === 'string' ? companyId : (req.ip ?? 'unknown');
    },
  });
}
