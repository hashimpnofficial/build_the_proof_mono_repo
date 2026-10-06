import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export async function getBuilderPublishedProofCountsBySkill(ownerId: string, tx: Tx = prisma) {
  // Join Proof -> ProofSkill -> Skill to get counts per skill for verified/featured proofs
  // We can do this via Prisma fluent API or raw query
  // Since we need to group by skill ID across all proofs for an owner:
  const proofs = await tx.proof.findMany({
    where: {
      ownerId,
      visibility:'PUBLIC',
      archivedAt:null,
      status: { in: ['PUBLISHED', 'FEATURED'] }
    },
    include: {
      skills: {
        include: { skill: true }
      }
    }
  });

  const skillCounts: Record<string, { count: number; name: string; slug: string }> = {};
  
  for (const proof of proofs) {
    for (const ps of proof.skills) {
      if (!skillCounts[ps.skillId]) {
        skillCounts[ps.skillId] = { count: 0, name: ps.skill.name, slug: ps.skill.slug };
      }
      skillCounts[ps.skillId]!.count++;
    }
  }

  return Object.values(skillCounts).sort((a, b) => b.count - a.count);
}
