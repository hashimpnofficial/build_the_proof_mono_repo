import { prisma } from '@/lib/prisma.js';
import type { Prisma, ProofStatus } from '@prisma/client';

export async function featureProof(id: string, ownerId: string, actorId: string) {
  // Use SERIALIZABLE to strictly guard the limit
  return prisma.$transaction(
    async (tx) => {
      const count = await tx.proof.count({
        where: { ownerId, status: 'FEATURED' },
      });

      if (count >= 6) return false;

      const updated = await tx.proof.update({
        where: { id },
        data: {
          status: 'FEATURED',
          featuredAt: new Date(),
        },
      });

      await tx.proofStatusEvent.create({
        data: {
          proofId: id,
          fromStatus: 'VERIFIED',
          toStatus: 'FEATURED',
          actorId,
        },
      });

      return updated;
    },
    { isolationLevel: 'Serializable' }
  );
}

export async function unfeatureProof(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.proof.update({
      where: { id },
      data: { status: 'VERIFIED' },
    });

    await tx.proofStatusEvent.create({
      data: {
        proofId: id,
        fromStatus: 'FEATURED',
        toStatus: 'VERIFIED',
        actorId,
      },
    });

    return updated;
  });
}

export async function archiveProof(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const proof = await tx.proof.findUniqueOrThrow({ where: { id } });
    
    const updated = await tx.proof.update({
      where: { id },
      data: {
        status: 'ARCHIVED',
        archivedAt: new Date(),
      },
    });

    await tx.proofStatusEvent.create({
      data: {
        proofId: id,
        fromStatus: proof.status,
        toStatus: 'ARCHIVED',
        actorId,
      },
    });

    return updated;
  });
}

export async function restoreProof(id: string, ownerId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    // Find the state prior to ARCHIVED
    const events = await tx.proofStatusEvent.findMany({
      where: { proofId: id },
      orderBy: { createdAt: 'desc' },
      take: 2,
    });
    
    const archiveEvent = events.find(e => e.toStatus === 'ARCHIVED');
    let targetStatus = archiveEvent?.fromStatus || 'DRAFT';
    let downgraded = false;

    // If restoring a FEATURED proof, check the slot limit
    if (targetStatus === 'FEATURED') {
      const count = await tx.proof.count({
        where: { ownerId, status: 'FEATURED' },
      });
      if (count >= 6) {
        targetStatus = 'VERIFIED';
        downgraded = true;
      }
    }

    const updated = await tx.proof.update({
      where: { id },
      data: { status: targetStatus },
    });

    await tx.proofStatusEvent.create({
      data: {
        proofId: id,
        fromStatus: 'ARCHIVED',
        toStatus: targetStatus,
        actorId,
      },
    });

    return { proof: updated, downgraded };
  });
}

export async function getHistory(proofId: string) {
  return prisma.proofStatusEvent.findMany({
    where: { proofId },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { id: true, displayName: true, role: true } } }
  });
}
