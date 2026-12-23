import type { AvailabilityStatus, Prisma, PrismaClient } from '@prisma/client';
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
          allowMessages: true,
          allowBuilderMessages: true,
        }
      }
    }
  },
  skills: {
    include: {
      skill: true
    }
  },
  skillCategory: true,
  files: {include:{object:true},orderBy:{sortOrder:'asc' as const}},
  metric: true,
} satisfies Prisma.ProofInclude;

export type PublicProofEntity = Prisma.ProofGetPayload<{ include: typeof PUBLIC_PROOF_INCLUDE }>;

export async function findPublicProofBySlug(slug: string, tx: Tx = prisma): Promise<PublicProofEntity | null> {
  return tx.proof.findFirst({
    where: {
      slug,
      visibility: { in: ['PUBLIC', 'UNLISTED'] },
      status: { in: ['PUBLISHED', 'FEATURED'] },
      archivedAt: null,
      owner: { status: 'ACTIVE', builderProfile: { visibility: 'PUBLIC' } }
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
    role?: string | undefined;
    location?: string | undefined;
    availability?: AvailabilityStatus | undefined;
    publishedAfter?: Date | undefined;
    publishedBefore?: Date | undefined;
    limit: number;
    cursorId?: string | undefined;
    cursorSortValue?: unknown;
    sort: 'publishedAt' | 'views';
  },
  tx: Tx = prisma
) {
  const where: Prisma.ProofWhereInput = {
    visibility: 'PUBLIC',
    status: { in: ['PUBLISHED', 'FEATURED'] },
    archivedAt: null,
    owner: {
      status: 'ACTIVE',
      builderProfile: {
        visibility: 'PUBLIC',
        ...(params.ownerUsername ? { username: params.ownerUsername } : {}),
        ...(params.location ? { location: { contains: params.location, mode: 'insensitive' } } : {}),
        ...(params.availability ? { availability: params.availability } : {}),
      },
    },
  };

  if (params.role) {
    // What the builder calls themselves, or the part they played in this piece of work.
    where.AND = [{ OR: [
      { roleTitle: { contains: params.role, mode: 'insensitive' } },
      { owner: { builderProfile: { headline: { contains: params.role, mode: 'insensitive' } } } },
    ] }];
  }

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

  if (params.publishedAfter || params.publishedBefore) {
    where.publishedAt = {};
    if (params.publishedAfter) where.publishedAt.gte = params.publishedAfter;
    if (params.publishedBefore) where.publishedAt.lte = params.publishedBefore;
  }

  const cursorOption: Pick<Prisma.ProofFindManyArgs, 'cursor' | 'skip'> = params.cursorId ? { cursor: { id: params.cursorId }, skip: 1 } : {};

  const orderBy = params.sort === 'publishedAt' 
    ? [{ publishedAt: 'desc' as const }, { id: 'desc' as const }]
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

export async function saveProof(proofId: string, userId: string, tx: Tx = prisma): Promise<unknown> {
  if(tx===prisma)return prisma.$transaction(inner=>saveProof(proofId,userId,inner));
  await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
  const result=await tx.proofSave.upsert({where:{proofId_userId:{proofId,userId}},create:{proofId,userId},update:{}});
  const count=await tx.proofSave.count({where:{proofId}});
  await tx.proofMetric.upsert({where:{proofId},create:{proofId,bookmarks:count},update:{bookmarks:count}});
  return result;
}
export async function unsaveProof(proofId: string, userId: string, tx: Tx = prisma): Promise<unknown> {
  if(tx===prisma)return prisma.$transaction(inner=>unsaveProof(proofId,userId,inner));
  await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proofId} FOR UPDATE`;
  const result=await tx.proofSave.deleteMany({where:{proofId,userId}});
  const count=await tx.proofSave.count({where:{proofId}});
  await tx.proofMetric.updateMany({where:{proofId},data:{bookmarks:count}});
  return result;
}
