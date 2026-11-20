import type { Prisma, PrismaClient, CompanyRole, PlatformRole } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
type Tx = Prisma.TransactionClient | PrismaClient;

export function createSession(userId: string, expiresAt: Date, tx: Tx) {
  return tx.authSession.create({ data: { userId, expiresAt } });
}

/** Sliding expiry: activity keeps the session alive; it ends only on logout or after the full TTL idle. */
export function extendSession(id: string, expiresAt: Date, tx: Tx) {
  return tx.authSession.update({ where: { id }, data: { expiresAt } });
}

export async function lockSession(id: string, tx: Tx) {
  await tx.$queryRaw`SELECT id FROM auth_sessions WHERE id = ${id} FOR UPDATE`;
  return tx.authSession.findUnique({ where: { id } });
}

export async function revokeSession(id: string, tx: Tx) {
  await tx.authSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
  await tx.refreshToken.updateMany({ where: { sessionId: id, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeUserSessions(userId: string, tx: Tx) {
  await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export interface AuthState {
  tokenVersion: number;
  platformRole: PlatformRole;
  memberships: Array<{ companyId: string; role: CompanyRole }>;
}

// One statement, one database snapshot; no cached authorization state.
export async function findAuthState(userId: string, sessionId: string | undefined): Promise<AuthState | null> {
  if (!sessionId) return null;
  const rows = await prisma.$queryRaw<AuthState[]>`
    SELECT ac."tokenVersion", u.role AS "platformRole",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('companyId', cm."companyId", 'role', cm.role))
        FROM company_members cm WHERE cm."userId" = u.id AND cm.status = 'ACTIVE'), '[]'::jsonb) AS memberships
    FROM users u JOIN auth_credentials ac ON ac."userId" = u.id
    JOIN auth_sessions s ON s."userId" = u.id
    WHERE u.id = ${userId} AND u.status = 'ACTIVE' AND s.id = ${sessionId}
      AND s."revokedAt" IS NULL AND s."expiresAt" > CURRENT_TIMESTAMP`;
  return rows[0] ?? null;
}
