import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { CompanyRole } from '@prisma/client';
import { verifyAccessToken } from '@/lib/jwt.js';
import { ServiceUnavailableError } from '@/lib/errors.js';
import type { AuthState } from '@/modules/auth/session.repository.js';

export interface CreateAuthenticateDeps {
  jwtAccessSecret: string;
  getTokenVersion: (userId: string) => Promise<number | null>;
  getMemberships: (userId: string) => Promise<Array<{ companyId: string; role: CompanyRole }>>;
  getAuthState?: (userId: string, sessionId: string | undefined) => Promise<AuthState | null>;
}

const BEARER_PREFIX = 'Bearer ';

export function createAuthenticate({
  jwtAccessSecret,
  getTokenVersion,
  getMemberships,
  getAuthState,
}: CreateAuthenticateDeps): RequestHandler {
  return async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
    req.auth = null;

    const header = req.headers.authorization;
    if (!header || !header.startsWith(BEARER_PREFIX)) {
      next();
      return;
    }

    const token = header.slice(BEARER_PREFIX.length).trim();
    const claims = verifyAccessToken(token, jwtAccessSecret);
    if (!claims) {
      next();
      return;
    }

    try {
      if (getAuthState) {
        const state = await getAuthState(claims.sub, claims.sid);
        if (state && state.tokenVersion === claims.tv) {
          req.auth = { userId: claims.sub, platformRole: state.platformRole, memberships: state.memberships };
        }
        next();
        return;
      }
      // Loaded fresh every request, never cached in the token: revoking someone's
      // company access must take effect immediately, not at the next refresh.
      const [currentTokenVersion, memberships] = await Promise.all([
        getTokenVersion(claims.sub),
        getMemberships(claims.sub),
      ]);
      if (currentTokenVersion !== null && currentTokenVersion === claims.tv) {
        req.auth = { userId: claims.sub, platformRole: claims.role, memberships };
      }
    } catch (err) {
      req.log.warn({ err }, 'authenticate: identity lookup failed');
      next(new ServiceUnavailableError('SERVICE_UNAVAILABLE'));
      return;
    }

    next();
  };
}
