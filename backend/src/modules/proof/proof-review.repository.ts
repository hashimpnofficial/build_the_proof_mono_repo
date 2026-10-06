import { prisma } from '@/lib/prisma.js';

// Takedown preserves the historical verifiedAt (it *was* verified, then an
// admin pulled it) rather than clearing it — that timestamp is the audit
// trail of when it first went public.
export async function takedownProof(id: string, adminId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const proof = await tx.proof.findUniqueOrThrow({ where: { id } });

    const updated = await tx.proof.update({
      where: { id },
      data: { status: 'REJECTED', reviewerId: adminId },
    });

    await tx.proofReview.create({
      data: { proofId: id, reviewerId: adminId, decision: 'REJECTED', reason },
    });

    await tx.proofStatusEvent.create({
      data: { proofId: id, fromStatus: proof.status, toStatus: 'REJECTED', actorId: adminId },
    });

    return updated;
  });
}

export async function reinstateProof(id: string, adminId: string) {
  return prisma.$transaction(async (tx) => {
    const proof = await tx.proof.findUniqueOrThrow({ where: { id } });

    const updated = await tx.proof.update({
      where: { id },
      data: { status: 'VERIFIED', verifiedAt: new Date(), reviewerId: adminId },
    });

    await tx.proofReview.create({
      data: { proofId: id, reviewerId: adminId, decision: 'VERIFIED' },
    });

    await tx.proofStatusEvent.create({
      data: { proofId: id, fromStatus: proof.status, toStatus: 'VERIFIED', actorId: adminId },
    });

    return updated;
  });
}
