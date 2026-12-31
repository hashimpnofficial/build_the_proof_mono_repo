import { prisma } from '@/lib/prisma.js';
import type { Actor } from '@/types/actor.js';
import type { Prisma, PrismaClient, ApplicationStage, OpportunityStatus } from '@prisma/client';

type Tx = Prisma.TransactionClient | PrismaClient;

const includeRelations = {
  opportunity: {
    include: { company: true, office: { select: { city: true, region: true, country: true } } },
  },
  builder: {
    // Avatar, headline and the skills shown beside the name.
    include: { builderProfile: { include: { skills: { select: { skill: { select: { id: true, name: true } } } } } } },
  },
  stageEvents: { orderBy: { createdAt: 'desc' as const } },
  proofs: { include: { proof: { select: { status: true, visibility:true } } } },
  interviews: { orderBy: { scheduledAt: 'asc' as const } },
};

export async function createApplication(
  data: {
    opportunityId: string;
    builderId: string;
    coverNote?: string | undefined;
    proofs: AttachProofData[];
  },
  tx: Tx = prisma
) {
  return tx.application.create({
    data: {
      opportunityId: data.opportunityId,
      builderId: data.builderId,
      coverNote: data.coverNote ?? null,
      stage: 'APPLIED',
      stageEvents: {
        create: {
          toStage: 'APPLIED',
          actorId: data.builderId,
        }
      },
      proofs: {
        createMany: {
          data: data.proofs.map(proof => ({ ...proof, liveProofId: proof.proofId })),
        }
      }
    },
    include: includeRelations,
  });
}

export async function findById(id: string, tx: Tx = prisma) {
  return tx.application.findUnique({
    where: { id },
    include: includeRelations,
  });
}

/** A builder's own application to a job, for the public job page. One per job, so a withdrawn one counts too. */
export async function viewerContext(opportunityId: string, actor: Actor | null) {
  if (actor?.platformRole !== 'BUILDER') return null;
  const own = await prisma.application.findUnique({
    where: { opportunityId_builderId: { opportunityId, builderId: actor.userId } },
    select: { id: true, stage: true },
  });
  return own ? { hasApplied: true, applicationId: own.id, applicationStage: own.stage } : null;
}

export type AttachProofData = {
  proofId: string;
  snapshotTitle: string;
  snapshotSummary: string;
  snapshotSlug: string;
  snapshotPublishedAt: Date | null;
  snapshot: Prisma.InputJsonValue;
  evidenceObjectIds: string[];
  consentedAt: Date;
};

export async function attachProof(applicationId: string, proofData: AttachProofData, tx: Tx = prisma) {
  return tx.applicationProof.create({
    data: {
      applicationId,
      ...proofData,
      liveProofId: proofData.proofId,
    }
  });
}

export async function detachProof(applicationId: string, proofId: string, tx: Tx = prisma) {
  return tx.applicationProof.delete({
    where: {
      applicationId_proofId: { applicationId, proofId }
    }
  });
}

export async function updateStage(
  id: string,
  fromStage: ApplicationStage,
  toStage: ApplicationStage,
  actorId: string,
  note?: string,
  expectedUpdatedAt?: Date,
  tx: Tx = prisma,
  candidateMessage?: string
) {
  return tx.application.update({
    where: expectedUpdatedAt ? { id, updatedAt: expectedUpdatedAt } : { id },
    data: {
      stage: toStage,
      stageChangedAt: new Date(),
      // The application keeps the latest message; every move keeps its own in the history.
      candidateMessage: candidateMessage || null,
      stageEvents: {
        create: {
          fromStage,
          toStage,
          actorId,
          note: note ?? null,
          candidateMessage: candidateMessage || null,
        }
      }
    },
    include: includeRelations,
  });
}

export async function rejectApplication(
  id: string,
  fromStage: ApplicationStage,
  reason?: string,
  candidateMessage?: string,
  actorId?: string,
  expectedUpdatedAt?: Date,
  tx: Tx = prisma
) {
  return tx.application.update({
    where: expectedUpdatedAt ? { id, updatedAt: expectedUpdatedAt } : { id },
    data: {
      stage: 'REJECTED',
      stageChangedAt: new Date(),
      rejectionReason: reason || null,
      candidateMessage: candidateMessage || null,
      stageEvents: {
        create: {
          fromStage,
          toStage: 'REJECTED',
          actorId: actorId ?? null,
          note: reason || null, // Rejection reason is logged as a note on the event internally
          candidateMessage: candidateMessage || null,
        }
      }
    },
    include: includeRelations,
  });
}

export async function updateNotes(
  id: string,
  internalNote?: string,
  tx: Tx = prisma
) {
  return tx.application.update({
    where: { id },
    data: { internalNote: internalNote ?? null },
    include: includeRelations,
  });
}

export async function withdrawApplication(id: string, tx: Tx = prisma) {
  return tx.application.update({
    where: { id },
    data: { withdrawnAt: new Date() },
    include: includeRelations,
  });
}

export async function getStageCounts(companyId: string, opportunityId?: string, jobStatus?: OpportunityStatus | OpportunityStatus[], tx: Tx = prisma) {
  const counts = await tx.application.groupBy({
    by: ['stage'],
    where: { 
      opportunity: { companyId, ...(jobStatus && { status: { in: [jobStatus].flat() } }) },
      ...(opportunityId && { opportunityId }),
      withdrawnAt: null 
    },
    _count: { stage: true }
  });
  
  const result: Record<ApplicationStage, number> = {
    APPLIED: 0, UNDER_REVIEW: 0, SHORTLISTED: 0, INTERVIEW: 0, HIRED: 0, REJECTED: 0
  };
  
  for (const c of counts) {
    result[c.stage] = c._count.stage;
  }
  
  return result;
}

/** Per-role stage counts for a whole company in one grouped query (withdrawn applications excluded). */
export async function getStageCountsByOpportunity(companyId: string, tx: Tx = prisma) {
  const rows = await tx.application.groupBy({
    by: ['opportunityId', 'stage'],
    where: { opportunity: { companyId }, withdrawnAt: null },
    _count: { stage: true },
  });
  const byRole: Record<string, Record<ApplicationStage, number>> = {};
  for (const row of rows) {
    byRole[row.opportunityId] ??= { APPLIED: 0, UNDER_REVIEW: 0, SHORTLISTED: 0, INTERVIEW: 0, HIRED: 0, REJECTED: 0 };
    byRole[row.opportunityId]![row.stage] = row._count.stage;
  }
  return byRole;
}

type CompanyApplicationFilters = {
  opportunityId?: string;
  stage?: string | string[];
  hasProofs?: boolean;
  appliedAfter?: string;
  appliedBefore?: string;
  q?: string;
  skillId?: string | string[];
  includeWithdrawn?: boolean;
  limit?: number;
  page?: number;
  cursor?: string;
};

function companyApplicationsWhere(companyId: string, filters: CompanyApplicationFilters): Prisma.ApplicationWhereInput {
  const where: Prisma.ApplicationWhereInput = {
    opportunity: { companyId },
  };

  if (filters.opportunityId) {
    where.opportunityId = filters.opportunityId;
  }
  
  if (filters.stage) {
    where.stage = { in: (Array.isArray(filters.stage) ? filters.stage : [filters.stage]) as ApplicationStage[] };
  }

  if (filters.hasProofs === true) {
    where.proofs = { some: {} };
  } else if (filters.hasProofs === false) {
    where.proofs = { none: {} };
  }

  if (filters.appliedAfter || filters.appliedBefore) {
    where.createdAt = {};
    if (filters.appliedAfter) where.createdAt.gte = new Date(filters.appliedAfter);
    if (filters.appliedBefore) where.createdAt.lte = new Date(filters.appliedBefore);
  }

  if (filters.q) {
    where.builder = {
      OR: [
        { displayName: { contains: filters.q, mode: 'insensitive' } },
        { builderProfile: { skills: { some: { skill: { name: { contains: filters.q, mode: 'insensitive' } } } } } },
      ]
    };
  }

  // Not implemented strictly because skillId mapping depends on builder profile skills
  // if (filters.skillId) { ... }

  if (filters.includeWithdrawn !== true) {
    where.withdrawnAt = null;
  }

  return where;
}

export async function countCompanyApplications(companyId: string, filters: CompanyApplicationFilters, tx: Tx = prisma) {
  return tx.application.count({ where: companyApplicationsWhere(companyId, filters) });
}

export async function listCompanyApplications(companyId: string, filters: CompanyApplicationFilters, tx: Tx = prisma) {
  return tx.application.findMany({
    where: companyApplicationsWhere(companyId, filters),
    orderBy: [{createdAt:'desc'},{id:'desc'}],
    ...(filters.page?{skip:(filters.page-1)*(filters.limit??20)}:filters.cursor?{cursor:{id:filters.cursor},skip:1}:{}),
    ...(filters.limit !== undefined ? { take: filters.limit } : {}),
    include: includeRelations,
  });
}

export async function listBuilderApplications(builderId: string, filters: {
  stage?: string | string[];
  outcome?: 'HIRED' | 'REJECTED';
  companySlug?: string;
  includeWithdrawn?: boolean;
  limit?: number;
  cursor?: string;
}, tx: Tx = prisma) {
  const where: Prisma.ApplicationWhereInput = {
    builderId,
  };

  if (filters.outcome) {
    if (filters.outcome === 'HIRED') where.stage = 'HIRED';
    else if (filters.outcome === 'REJECTED') where.stage = 'REJECTED';
  } else if (filters.stage) {
    where.stage = { in: (Array.isArray(filters.stage) ? filters.stage : [filters.stage]) as ApplicationStage[] };
  }

  if (filters.companySlug) {
    where.opportunity = { company: { slug: filters.companySlug } };
  }

  if (filters.includeWithdrawn !== true) {
    where.withdrawnAt = null;
  }

  return tx.application.findMany({
    where,
    orderBy: [{createdAt:'desc'},{id:'desc'}],
    ...(filters.cursor?{cursor:{id:filters.cursor},skip:1}:{}),
    ...(filters.limit !== undefined ? { take: filters.limit } : {}),
    include: includeRelations,
  });
}
