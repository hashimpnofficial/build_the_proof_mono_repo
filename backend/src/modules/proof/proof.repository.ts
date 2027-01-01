import { prisma } from '@/lib/prisma.js';
import { Prisma, type PrismaClient, type ProofVisibility, type ProofStatus } from '@prisma/client';

type Tx = Prisma.TransactionClient | PrismaClient;

const includeRelations = {
  skillCategory: true,
  skills: {
    include: { skill: true }
  },
  files: {
    orderBy: { sortOrder: 'asc' as const },
    include: { object: { select: { id:true, key:true, status: true, sizeBytes:true, mimeType:true, originalName:true, previewStatus:true, previewPages:true, previewPageCount:true, cardStatus:true } } },
  }
};

export async function create(
  data: {
    ownerId: string;
    slug: string;
    title: string;
    summary: string;
    description: string;
    skillCategoryId?: string | null | undefined;
    skillIds: string[];
    proofType?: string | undefined;
    clientType?: string | undefined;
    clientName?: string | undefined;
    showClientName?: boolean | undefined;
    durationText?: string | undefined;
    approach?: string | undefined;
    solution?: string | undefined;
    keyOutcomes?: string | undefined;
    methods?: string | undefined;
    visibility?: ProofVisibility | undefined;
    templateId?: string | undefined;
    roleTitle?: string | undefined;
    challenge?: string | undefined;
    contribution?: string | undefined;
    outcome?: string | undefined;
    timelineStart?: Date | undefined;
    timelineEnd?: Date | undefined;
    tools?: string[] | undefined;
    contentBlocks?: Prisma.InputJsonValue | undefined;
    coverObjectId?: string | null | undefined;
    sourceChallengeId?: string | null | undefined;
    sourceChallengeTag?: string | null | undefined;
  },
  tx: Tx = prisma
) {
  return tx.proof.create({
    data: {
      proofType: data.proofType ?? 'PROJECT',
      clientType: data.clientType ?? null,
      clientName: data.clientName ?? null,
      showClientName: data.showClientName ?? false,
      durationText: data.durationText ?? null,
      approach: data.approach ?? null,
      solution: data.solution ?? null,
      keyOutcomes: data.keyOutcomes ?? null,
      methods: data.methods ?? null,
      visibility: data.visibility ?? 'PUBLIC',
      sourceChallengeId: data.sourceChallengeId ?? null,
      sourceChallengeTag: data.sourceChallengeTag ?? null,
      ownerId: data.ownerId,
      slug: data.slug,
      title: data.title,
      summary: data.summary,
      description: data.description,
      skillCategoryId: data.skillCategoryId ?? null,
      templateId: data.templateId ?? null,
      roleTitle: data.roleTitle ?? null,
      challenge: data.challenge ?? null,
      contribution: data.contribution ?? null,
      outcome: data.outcome ?? null,
      timelineStart: data.timelineStart ?? null,
      timelineEnd: data.timelineEnd ?? null,
      tools: data.tools || [],
      contentBlocks: data.contentBlocks ?? Prisma.JsonNull,
      skills: {
        createMany: {
          data: data.skillIds.map(id => ({ skillId: id })),
        }
      }
    },
    include: includeRelations,
  });
}

export async function findById(id: string, tx: Tx = prisma) {
  return tx.proof.findUnique({
    where: { id },
    include: includeRelations,
  });
}

export async function update(
  id: string,
  data: Partial<Omit<Parameters<typeof create>[0], 'ownerId' | 'skillIds'>> & { skillIds?: string[] },
  tx: Tx = prisma
) {
  // If skillIds are updated, we must delete existing ones and recreate.
  // Using an explicit transaction if skillIds is provided.
  const doUpdate = async (t: Tx) => {
    const { skillIds, ...rest } = data;

    // Nested relational writes (skills.createMany) and raw scalar FK fields
    // (skillCategoryId) can't share one ProofUpdateInput — Prisma's
    // checked/unchecked variants don't mix. Doing the skill-set replacement
    // as its own pair of calls keeps proof.update()'s data purely scalar.
    if (skillIds) {
      await t.proofSkill.deleteMany({ where: { proofId: id } });
      await t.proofSkill.createMany({
        data: skillIds.map(sid => ({ proofId: id, skillId: sid })),
      });
    }

    // Cast: `rest` is all raw scalar FK fields (never the relational
    // `skillCategory: { connect }` shape), so it's always the Unchecked
    // variant — TS's Checked/Unchecked union just can't discriminate that
    // from an object type built via Omit<>/Partial<> alone.
    return t.proof.update({
      where: { id },
      data: rest as Prisma.ProofUncheckedUpdateInput,
      include: includeRelations,
    });
  };

  if (data.skillIds && tx === prisma) {
    return prisma.$transaction(doUpdate);
  } else {
    return doUpdate(tx);
  }
}

export async function deleteProof(id: string, tx: Tx = prisma) {
  return tx.proof.delete({
    where: { id },
  });
}

export async function list(
  ownerId: string,
  filters: {
    status?: ProofStatus | ProofStatus[] | undefined;
    skillCategoryId?: string|null;
    skillId?: string | string[];
    q?: string;
    limit: number;
    cursor?: string | undefined;
    sort?: 'createdAt' | 'updatedAt' | 'publishedAt';
    order?: 'asc' | 'desc';
  },
  tx: Tx = prisma
) {
  const where: Prisma.ProofWhereInput = {
    ownerId,
  };

  if (filters.status) {
    where.status = Array.isArray(filters.status) ? { in: filters.status } : filters.status;
  }
  
  if (filters.skillCategoryId) {
    where.skillCategoryId = filters.skillCategoryId;
  }
  
  if (filters.skillId) {
    const sIds = Array.isArray(filters.skillId) ? filters.skillId : [filters.skillId];
    where.skills = { some: { skillId: { in: sIds } } };
  }
  
  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: 'insensitive' } },
      { summary: { contains: filters.q, mode: 'insensitive' } },
    ];
  }

  return tx.proof.findMany({
    where,
    orderBy: [{[filters.sort??'createdAt']:filters.order??'desc'},{id:filters.order??'desc'}],
    ...(filters.cursor?{cursor:{id:filters.cursor},skip:1}:{}),
    take: filters.limit,
    include: { ...includeRelations, metric: { select: { views: true } } },
  });
}

export async function countEvidence(proofId: string, tx: Tx = prisma) {
  return tx.proofFile.count({ where: { proofId } });
}

export async function sumStorageBytes(proofId: string, tx: Tx = prisma) {
  const files = await tx.proofFile.findMany({
    where: { proofId, kind: 'FILE' },
    select: { objectId: true }
  });
  
  const objectIds = files.map(f => f.objectId).filter(Boolean) as string[];
  if (objectIds.length === 0) return 0;
  
  const agg = await tx.storageObject.aggregate({
    where: { id: { in: objectIds } },
    _sum: { sizeBytes: true }
  });
  
  return agg._sum.sizeBytes || 0;
}

export async function addFileEvidence(
  proofId: string,
  objectId: string,
  label?: string,
  tx: Tx = prisma,
  metadata: {description?:string;presentation?:string} = {}
) {
  const count = await countEvidence(proofId, tx);
  const existing=await tx.proofFile.findFirst({where:{proofId,objectId}});
  if(existing)return existing;
  return tx.proofFile.create({
    data: {
      proofId,
      kind: 'FILE',
      objectId,
      label: label ?? null,
      description: metadata.description ?? null,
      presentation: metadata.presentation ?? "LINK",
      sortOrder: count,
    }
  });
}

export async function addLinkEvidence(
  proofId: string,
  url: string,
  label?: string,
  tx: Tx = prisma,
  metadata: {description?:string;presentation?:string} = {}
) {
  const count = await countEvidence(proofId, tx);
  return tx.proofFile.create({
    data: {
      proofId,
      kind: 'LINK',
      url,
      label: label ?? null,
      description: metadata.description ?? null,
      presentation: metadata.presentation ?? "LINK",
      sortOrder: count,
    }
  });
}

export async function findEvidenceById(proofId: string, fileId: string, tx: Tx = prisma) {
  return tx.proofFile.findUnique({
    where: { id: fileId, proofId }
  });
}

export async function deleteEvidence(fileId: string, tx: Tx = prisma) {
  return tx.proofFile.delete({
    where: { id: fileId }
  });
}

export async function reorderEvidence(
  proofId: string,
  fileIds: string[],
  tx: Tx = prisma
) {
  const updates = fileIds.map((id, index) => 
    tx.proofFile.update({
      where: { id, proofId },
      data: { sortOrder: index }
    })
  );
  return tx === prisma ? prisma.$transaction(updates) : Promise.all(updates);
}

// Auto-publish: submitting a complete proof makes it immediately public — there
// is no pending mentor-review step. status and publishedAt are set together to
// satisfy the proof_verified_at_present CHECK constraint.
export async function submitProof(proofId: string, actorId: string, tx: Tx = prisma) {
  const doSubmit = async (t: Tx) => {
    const proof = await t.proof.findUniqueOrThrow({ where: { id: proofId } });

    const now = new Date();
    const updated = await t.proof.update({
      where: { id: proofId },
      data: {
        status: 'PUBLISHED',
        submittedAt: now,
        publishedAt: now,
        submitCount: { increment: 1 },
      },
      include: includeRelations,
    });

    await t.proofStatusEvent.create({
      data: {
        proofId,
        fromStatus: proof.status,
        toStatus: 'PUBLISHED',
        actorId,
      }
    });

    return updated;
  };

  // Prisma doesn't support nested transactions — only open one here when we
  // weren't already handed one (mirrors update()'s pattern above).
  return tx === prisma ? prisma.$transaction(doSubmit) : doSubmit(tx);
}


