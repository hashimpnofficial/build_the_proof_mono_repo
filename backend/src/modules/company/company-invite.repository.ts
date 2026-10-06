import type { CompanyInvite, CompanyRole, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const INVITER_SELECT = { id: true, displayName: true } as const;

export type InviteWithInviter = CompanyInvite & { invitedBy: { id: string; displayName: string } };

export interface CreateInviteData {
  companyId: string;
  email: string;
  role: CompanyRole;
  tokenHash: string;
  invitedById: string;
  expiresAt: Date;
}

export function create(data: CreateInviteData, tx: Tx = prisma): Promise<InviteWithInviter> {
  return tx.companyInvite.create({ data, include: { invitedBy: { select: INVITER_SELECT } } });
}

export function findByTokenHash(tokenHash: string, tx: Tx = prisma): Promise<CompanyInvite | null> {
  return tx.companyInvite.findUnique({ where: { tokenHash } });
}

export function findById(id: string, tx: Tx = prisma): Promise<InviteWithInviter | null> {
  return tx.companyInvite.findUnique({ where: { id }, include: { invitedBy: { select: INVITER_SELECT } } });
}

export function findManyByCompanyId(companyId: string, tx: Tx = prisma): Promise<InviteWithInviter[]> {
  return tx.companyInvite.findMany({
    where: { companyId },
    include: { invitedBy: { select: INVITER_SELECT } },
    orderBy: [{ createdAt: 'desc' }],
  });
}

// Conditional UPDATE guarding single-use (BR-56): only succeeds while still
// PENDING, so a replayed/concurrent accept of the same token affects zero rows
// instead of racing a second CompanyMember creation.
export function markAccepted(id: string, tx: Tx = prisma): Promise<Prisma.BatchPayload> {
  return tx.companyInvite.updateMany({
    where: { id, status: 'PENDING' },
    data: { status: 'ACCEPTED', acceptedAt: new Date() },
  });
}

export function markRevoked(id: string, tx: Tx = prisma): Promise<Prisma.BatchPayload> {
  return tx.companyInvite.updateMany({
    where: { id, status: 'PENDING' },
    data: { status: 'REVOKED', revokedAt: new Date() },
  });
}
