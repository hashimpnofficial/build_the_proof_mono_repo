import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const PUBLIC_PROOF_INCLUDE = {
  owner: {
    include: {
      builderProfile: {
        select: {
          username: true,
          avatarObjectId: true,
          visibility: true,
        }
      }
    }
  },
  skills: {
    include: {
      skill: true
    }
  },
  files: true,
  metric: true,
} satisfies Prisma.ProofInclude;

export type PublicProofEntity = Prisma.ProofGetPayload<{ include: typeof PUBLIC_PROOF_INCLUDE }>;

export async function findPublicProofBySlug(slug: string, tx: Tx = prisma): Promise<PublicProofEntity | null> {
  return tx.proof.findFirst({
    where: {
      slug,
      status: { in: ['VERIFIED', 'FEATURED'] },
      owner: { status: 'ACTIVE' }
    },
    include: PUBLIC_PROOF_INCLUDE,
  });
}

export async function listPublicProofs(
  params: {
    q?: string | undefined;
    skillCategorySlug?: string | undefined;
    skillSlugs?: string[] | undefined;
    ownerUsername?: string | undefined;
    verifiedAfter?: Date | undefined;
    verifiedBefore?: Date | undefined;
    limit: number;
    cursorId?: string | undefined;
    cursorSortValue?: unknown;
    sort: 'verifiedAt' | 'views';
  },
  tx: Tx = prisma
) {
  const where: Prisma.ProofWhereInput = {
    status: { in: ['VERIFIED', 'FEATURED'] },
    owner: { status: 'ACTIVE' },
  };

  if (params.q) {
    // Basic text search simulation, postgres trigram would use $queryRaw
    where.OR = [
      { title: { contains: params.q, mode: 'insensitive' } },
      { summary: { contains: params.q, mode: 'insensitive' } },
    ];
  }

  if (params.skillCategorySlug) {
    where.skillCategory = { slug: params.skillCategorySlug };
  }

  if (params.skillSlugs && params.skillSlugs.length > 0) {
    where.skills = {
      some: {
        skill: { slug: { in: params.skillSlugs } }
      }
    };
  }

  if (params.ownerUsername) {
    where.owner = {
      status: 'ACTIVE',
      builderProfile: { username: params.ownerUsername }
    };
  }

  if (params.verifiedAfter || params.verifiedBefore) {
    where.verifiedAt = {};
    if (params.verifiedAfter) where.verifiedAt.gte = params.verifiedAfter;
    if (params.verifiedBefore) where.verifiedAt.lte = params.verifiedBefore;
  }

  let cursorOption = {};
  if (params.cursorId && params.cursorSortValue !== undefined) {
    if (params.sort === 'verifiedAt') {
      cursorOption = {
        cursor: {
          verifiedAt_id: {
            verifiedAt: params.cursorSortValue,
            id: params.cursorId
          }
        },
        skip: 1
      };
    } else if (params.sort === 'views') {
       // Requires raw query or complex ordering for views joined from metrics
       cursorOption = {
         cursor: { id: params.cursorId },
         skip: 1
       };
    }
  } else if (params.cursorId) {
    cursorOption = {
      cursor: { id: params.cursorId },
      skip: 1
    };
  }

  const orderBy = params.sort === 'verifiedAt' 
    ? [{ verifiedAt: 'desc' as const }, { id: 'desc' as const }]
    : [{ metric: { views: 'desc' as const } }, { id: 'desc' as const }];

  return tx.proof.findMany({
    where,
    include: PUBLIC_PROOF_INCLUDE,
    orderBy,
    take: params.limit + 1,
    ...cursorOption,
  });
}

export async function recordView(
  proofId: string, 
  viewerHash: string, 
  tx: Tx = prisma
) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  // Use upsert to handle duplicate attempts smoothly
  try {
    await tx.proofView.create({
      data: {
        proofId,
        viewerHash,
        viewedOn: today,
      }
    });

    // Increment metric
    await tx.proofMetric.upsert({
      where: { proofId },
      create: { proofId, views: 1 },
      update: { views: { increment: 1 } },
    });
  } catch (e: unknown) {
    // If unique constraint fails, we just ignore it (already viewed today)
    if (typeof e === 'object' && e !== null && (e as { code?: string }).code !== 'P2002') throw e;
  }
}

export function saveProof(proofId: string, userId: string, tx: Tx = prisma) {
  return tx.proofSave.upsert({
    where: {
      proofId_userId: { proofId, userId }
    },
    create: { proofId, userId },
    update: {},
  });
}

export function unsaveProof(proofId: string, userId: string, tx: Tx = prisma) {
  return tx.proofSave.deleteMany({
    where: { proofId, userId }
  });
}
