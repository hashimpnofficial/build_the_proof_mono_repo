import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { CompanyRole, PlatformRole } from '@prisma/client';
import { ForbiddenError, NotFoundError, UnauthenticatedError } from '@/lib/errors.js';
import { hasCompanyRole } from '@/lib/policy.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthenticatedError('UNAUTHENTICATED'));
    return;
  }
  next();
}

export function requirePlatformRole(...roles: PlatformRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthenticatedError('UNAUTHENTICATED'));
      return;
    }
    if (!roles.includes(req.auth.platformRole)) {
      next(new ForbiddenError('FORBIDDEN'));
      return;
    }
    next();
  };
}

// ADMIN short-circuits here — this and createRequireProofOwner are the only two
// places in the codebase that check actor.platformRole === 'ADMIN' directly.
// (hasCompanyRole itself carries the check; requireCompanyRole delegates to it.)
export function requireCompanyRole(min: CompanyRole): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthenticatedError('UNAUTHENTICATED'));
      return;
    }
    const companyId = req.params.companyId;
    if (typeof companyId !== 'string' || !hasCompanyRole(req.auth, companyId, min)) {
      next(new ForbiddenError('COMPANY_FORBIDDEN'));
      return;
    }
    next();
  };
}

// The Proof module doesn't exist until ticket 200, so ownership lookup is injected —
// the real Prisma-backed implementation is wired up once that module lands.
export function createRequireProofOwner(getProofOwnerId: (proofId: string) => Promise<string | null>): RequestHandler {
  return async (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthenticatedError('UNAUTHENTICATED'));
      return;
    }
    if (req.auth.platformRole === 'ADMIN') {
      next();
      return;
    }
    const proofId = req.params.proofId;
    if (typeof proofId !== 'string') {
      next(new NotFoundError('NOT_FOUND'));
      return;
    }
    try {
      const ownerId = await getProofOwnerId(proofId);
      if (ownerId === null) {
        next(new NotFoundError('NOT_FOUND'));
        return;
      }
      if (ownerId !== req.auth.userId) {
        next(new ForbiddenError('PROOF_FORBIDDEN'));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireSelf(paramName: string): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthenticatedError('UNAUTHENTICATED'));
      return;
    }
    if (req.params[paramName] !== req.auth.userId) {
      next(new ForbiddenError('FORBIDDEN'));
      return;
    }
    next();
  };
}

// req.auth is already populated (or null) by the global authenticate middleware.
// This exists purely so a route's chain documents "anonymous or authenticated, both fine."
export function optionalAuth(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
