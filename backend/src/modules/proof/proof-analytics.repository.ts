import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export async function getProofViewsCount(proofId: string, since?: Date, tx: Tx = prisma): Promise<number> {
  const where: Prisma.ProofViewWhereInput = { proofId };
  if (since) {
    where.viewedOn = { gte: since };
  }
  return tx.proofView.count({ where });
}

export async function getProofSavesCount(proofId: string, tx: Tx = prisma): Promise<number> {
  return tx.proofSave.count({ where: { proofId } });
}

export async function getProofViewsByDay(proofId: string, days: number, tx: Tx = prisma) {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setDate(since.getDate() - days + 1); // e.g. for 7 days, get today - 6 days

  // Group by day
  const result = await tx.proofView.groupBy({
    by: ['viewedOn'],
    where: {
      proofId,
      viewedOn: { gte: since }
    },
    _count: {
      id: true
    },
    orderBy: {
      viewedOn: 'asc'
    }
  });

  return result.map(r => ({
    date: r.viewedOn,
    views: r._count.id
  }));
}

export async function getBuilderProofSummary(ownerId: string, tx: Tx = prisma) {
  // Group by status
  const statusCounts = await tx.proof.groupBy({
    by: ['status'],
    where: { ownerId },
    _count: { id: true }
  });

  // Calculate top proofs by views
  const topProofs = await tx.proof.findMany({
    where: { ownerId },
    orderBy: {
      metric: { views: 'desc' }
    },
    include: { metric: true },
    take: 5
  });

  return {
    statusCounts,
    topProofs
  };
}
