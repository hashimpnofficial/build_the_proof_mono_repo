import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

// Shared across modules that create a company-membership relationship for the
// first time (100's create, 103's invite-accept): a BUILDER creating or joining
// a company becomes a COMPANY_USER; MENTOR/PARTNER/ADMIN are left untouched.
// The where-clause makes this a single atomic statement — no read-then-write race.
export function promoteBuilderToCompanyUser(userId: string, tx: Tx = prisma): Promise<{ count: number }> {
  return tx.user.updateMany({
    where: { id: userId, role: 'BUILDER' },
    data: { role: 'COMPANY_USER' },
  });
}

// Shared cross-module User lookups (103's invite flow needs both — checking
// whether an invited email already has an account, and resolving the accepting
// actor's email, which the JWT/Actor never carries). Auth owns auth.repository.ts;
// these live here, not there, since a cross-module import must go through a
// service, and this is simple/generic enough not to need one.
export async function findUserIdByEmail(email: string, tx: Tx = prisma): Promise<string | null> {
  const user = await tx.user.findUnique({ where: { email }, select: { id: true } });
  return user?.id ?? null;
}

export async function findUserEmailById(userId: string, tx: Tx = prisma): Promise<string | null> {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user?.email ?? null;
}
