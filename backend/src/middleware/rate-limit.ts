import type { Request, RequestHandler } from 'express';
import { rateLimit, type RateLimitExceededEventHandler } from 'express-rate-limit';
import { RateLimitError } from '@/lib/errors.js';

export interface RateLimitOverrides {
  windowMs?: number;
  limit?: number;
}

export interface CreateRateLimiterOptions {
  windowMs: number;
  limit: number;
  keyGenerator?: (req: Request) => string;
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
    // No JWT identifies the caller at this public endpoint; the presented refresh
    // token is itself a stable per-holder key until it rotates.
    keyGenerator: (req) => {
      const token = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
      return typeof token === 'string' && token.length > 0 ? token : (req.ip ?? 'unknown');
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
