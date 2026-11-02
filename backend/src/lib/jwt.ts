import jwt from 'jsonwebtoken';
import type { PlatformRole } from '@prisma/client';

export interface AccessTokenClaims {
  sub: string;
  role: PlatformRole;
  tv: number;
  sid?: string;
}

export interface VerifiedAccessToken extends AccessTokenClaims {
  iat: number;
  exp: number;
}

export function signAccessToken(claims: AccessTokenClaims, secret: string, ttlSeconds: number): string {
  return jwt.sign(claims, secret, { algorithm: 'HS256', expiresIn: ttlSeconds });
}

export function verifyAccessToken(token: string, secret: string): VerifiedAccessToken | null {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof decoded === 'string') return null;

    const { sub, role, tv, sid, iat, exp } = decoded;
    if (
      typeof sub !== 'string' ||
      typeof role !== 'string' || !['BUILDER','COMPANY_USER','MENTOR','PARTNER','ADMIN'].includes(role) ||
      typeof tv !== 'number' ||
      (sid !== undefined && (typeof sid !== 'string' || !sid)) ||
      typeof iat !== 'number' ||
      typeof exp !== 'number'
    ) {
      return null;
    }

    return { sub, role: role as PlatformRole, tv, iat, exp, ...(sid ? { sid } : {}) };
  } catch {
    return null;
  }
}
