import { NotFoundError, ForbiddenError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './proof-analytics.repository.js';
import { prisma } from '@/lib/prisma.js';
import type { ProofStatus } from '@prisma/client';

export async function getProofAnalytics(actor: Actor, proofId: string) {
  const proof = await prisma.proof.findUnique({ where: { id: proofId } });
  if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
  if (proof.ownerId !== actor.userId) throw new ForbiddenError('PROOF_ANALYTICS_FORBIDDEN');

  const now = new Date();
  
  const d7 = new Date(now);
  d7.setDate(d7.getDate() - 7);
  
  const d30 = new Date(now);
  d30.setDate(d30.getDate() - 30);

  const [totalViews, views7d, views30d, saves, viewsByDayRaw] = await Promise.all([
    repo.getProofViewsCount(proofId),
    repo.getProofViewsCount(proofId, d7),
    repo.getProofViewsCount(proofId, d30),
    repo.getProofSavesCount(proofId),
    repo.getProofViewsByDay(proofId, 30)
  ]);

  return {
    views: {
      total: totalViews,
      last7Days: views7d,
      last30Days: views30d
    },
    saves,
    viewsByDay: viewsByDayRaw.map(v => ({
      date: v.date.toISOString().split('T')[0],
      count: v.views
    }))
  };
}

export async function getAnalyticsSummary(actor: Actor) {
  const { statusCounts, topProofs } = await repo.getBuilderProofSummary(actor.userId);

  let everSubmitted = 0;
  let verified = 0;

  const counts: Record<ProofStatus, number> = {
    DRAFT: 0,
    SUBMITTED: 0,
    UNDER_REVIEW: 0,
    REVISION_REQUESTED: 0,
    VERIFIED: 0,
    REJECTED: 0,
    FEATURED: 0,
    ARCHIVED: 0
  };

  for (const row of statusCounts) {
    counts[row.status] = row._count.id;
    if (row.status !== 'DRAFT') {
      everSubmitted += row._count.id;
    }
    if (row.status === 'VERIFIED' || row.status === 'FEATURED') {
      verified += row._count.id;
    }
  }

  const verificationRate = everSubmitted > 0 ? (verified / everSubmitted) : null;

  return {
    statusCounts: counts,
    verificationRate,
    topProofs: topProofs.map(p => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      views: p.metric?.views ?? 0
    }))
  };
}
