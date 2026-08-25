import type { CompanyMember, CompanyRole, MemberStatus, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const MEMBER_USER_SELECT = { id: true, displayName: true, email: true } as const;

export type MemberWithUser = CompanyMember & { user: { id: string; displayName: string; email: string } };

export interface ListMembersParams {
  companyId: string;
  role?: CompanyRole;
  status: MemberStatus;
}

export function findManyByCompanyId(params: ListMembersParams, tx: Tx = prisma): Promise<MemberWithUser[]> {
  const { companyId, role, status } = params;
  return tx.companyMember.findMany({
    where: { companyId, status, ...(role ? { role } : {}) },
    include: { user: { select: MEMBER_USER_SELECT } },
    orderBy: [{ joinedAt: 'asc' }],
  });
}

export function findById(id: string, tx: Tx = prisma): Promise<MemberWithUser | null> {
  return tx.companyMember.findUnique({
    where: { id },
    include: { user: { select: MEMBER_USER_SELECT } },
  });
}

export function findActiveByCompanyAndUser(companyId: string, userId: string, tx: Tx = prisma): Promise<CompanyMember | null> {
  return tx.companyMember.findFirst({ where: { companyId, userId, status: 'ACTIVE' } });
}

export function findActiveOwner(companyId: string, tx: Tx = prisma): Promise<CompanyMember | null> {
  return tx.companyMember.findFirst({ where: { companyId, role: 'OWNER', status: 'ACTIVE' } });
}

export function updateRole(id: string, role: CompanyRole, tx: Tx = prisma): Promise<MemberWithUser> {
  return tx.companyMember.update({
    where: { id },
    data: { role },
    include: { user: { select: MEMBER_USER_SELECT } },
  });
}

export function softRemove(id: string, tx: Tx = prisma): Promise<CompanyMember> {
  return tx.companyMember.update({ where: { id }, data: { status: 'REMOVED', removedAt: new Date() } });
}

// Conditional UPDATE, not a read-then-write: matches only whichever row is
// CURRENTLY the active owner. Under concurrent transfer attempts this either
// serializes via row locking (same target) or, once the first commits, matches
// zero rows for a stale second attempt (architecture/technical-design.md §8).
export function demoteCurrentOwner(companyId: string, tx: Tx = prisma): Promise<Prisma.BatchPayload> {
  return tx.companyMember.updateMany({
    where: { companyId, role: 'OWNER', status: 'ACTIVE' },
    data: { role: 'ADMIN' },
  });
}

export function promoteToOwner(id: string, tx: Tx = prisma): Promise<MemberWithUser> {
  return tx.companyMember.update({
    where: { id },
    data: { role: 'OWNER' },
    include: { user: { select: MEMBER_USER_SELECT } },
  });
}

export interface ActivateMembershipData {
  companyId: string;
  userId: string;
  role: CompanyRole;
}

// Reactivates a previously REMOVED row (same id, so FK-safe references to it
// survive) rather than inserting a new one — company_members' (companyId, userId)
// unique constraint would otherwise collide on rejoin after removal.
export function upsertActiveMembership(data: ActivateMembershipData, tx: Tx = prisma): Promise<MemberWithUser> {
  return tx.companyMember.upsert({
    where: { companyId_userId: { companyId: data.companyId, userId: data.userId } },
    create: { companyId: data.companyId, userId: data.userId, role: data.role, status: 'ACTIVE' },
    update: { role: data.role, status: 'ACTIVE', removedAt: null, joinedAt: new Date() },
    include: { user: { select: MEMBER_USER_SELECT } },
  });
}
