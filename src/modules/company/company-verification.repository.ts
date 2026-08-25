import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export function findDocuments(companyId: string, tx: Tx = prisma) {
  return tx.companyVerificationDocument.findMany({
    where: { companyId },
    include: { object: true },
    orderBy: { createdAt: 'desc' },
  });
}

export function addDocument(companyId: string, objectId: string, label?: string, tx: Tx = prisma) {
  return tx.companyVerificationDocument.create({
    data: { companyId, objectId, label: label ?? null },
  });
}

export function countDocuments(companyId: string, tx: Tx = prisma) {
  return tx.companyVerificationDocument.count({ where: { companyId } });
}

export function updateStatus(
  companyId: string,
  data: {
    verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
    verificationReason?: string | null;
    verifiedAt?: Date | null;
    isSuspended?: boolean;
    suspendedAt?: Date | null;
    suspensionReason?: string | null;
  },
  tx: Tx = prisma
) {
  return tx.company.update({
    where: { id: companyId },
    data,
  });
}
