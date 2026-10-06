import type { RequestHandler } from 'express';
import { ForbiddenError } from '@/lib/errors.js';

export function sessionOrigin(allowed: string[]): RequestHandler {
  return (req, _res, next) => {
    // Body-token clients without cookies do not rely on browser ambient authority.
    if (!req.cookies?.refreshToken) return next();
    let origin = req.get('origin');
    if (!origin && req.get('referer')) {
      try { origin = new URL(req.get('referer')!).origin; } catch { /* rejected below */ }
    }
    if (!origin || !allowed.includes(origin)) return next(new ForbiddenError('FORBIDDEN'));
    next();
  };
}
