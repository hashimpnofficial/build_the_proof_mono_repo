import type { CompanyRole, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface Membership {
  companyId: string;
  role: CompanyRole;
}

export function findActiveMemberships(userId: string, tx: Tx = prisma): Promise<Membership[]> {
  return tx.companyMember.findMany({
    where: { userId, status: 'ACTIVE' },
    select: { companyId: true, role: true },
  });
}
