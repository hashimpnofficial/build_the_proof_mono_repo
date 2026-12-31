import type { ProofVisibility, Application, ApplicationStageEvent, ApplicationProof, Opportunity, Company, User, ProofStatus, InterviewSchedule } from '@prisma/client';

type BuilderProfileSnapshot = {
  username?: string | null;
  headline?: string | null;
  avatarObjectId?: string | null;
  skills?: { skill: { id: string; name: string } }[];
};

/** The proof as it is now, or null once the builder deleted it. */
type LiveProof = { status: ProofStatus; visibility: ProofVisibility };
const isLive = (proof: LiveProof | null) => proof !== null && proof.visibility !== 'PRIVATE' && (proof.status === 'PUBLISHED' || proof.status === 'FEATURED');

export type ApplicationFull = Application & {
  opportunity: Opportunity & { company: Company; office?: { city: string; region: string | null; country: string } | null };
  builder: User & { builderProfile?: BuilderProfileSnapshot | null };
  stageEvents: ApplicationStageEvent[];
  proofs: (ApplicationProof & { proof: LiveProof | null })[];
  interviews?: InterviewSchedule[];
};

export function toCompanyApplicationDto(app: ApplicationFull, avatarUrl: string | null = null) {
  return {
    id: app.id,
    opportunityId: app.opportunityId,
    builderId: app.builderId,
    coverNote: app.coverNote,
    stage: app.stage,
    stageChangedAt: app.stageChangedAt,
    rejectionReason: app.rejectionReason,
    candidateMessage: app.candidateMessage,
    internalNote: app.internalNote,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    withdrawnAt: app.withdrawnAt,
    applicant: {
      id: app.builder.id,
      username: app.builder.builderProfile?.username || 'unknown',
      displayName: app.builder.displayName,
      headline: app.builder.builderProfile?.headline || null,
      skills: app.builder.builderProfile?.skills?.map(s => s.skill) ?? [],
      avatarUrl,
      // Strictly no email or phone here, regardless of privacy settings
    },
    proofs: app.proofs.map(p => ({
      proofId: p.proofId,
      snapshot: p.snapshot,
      snapshotTitle: p.snapshotTitle,
      snapshotSummary: p.snapshotSummary,
      snapshotSlug: p.snapshotSlug,
      snapshotPublishedAt: p.snapshotPublishedAt,
      proofAvailable: isLive(p.proof),
    })),
    stageEvents: app.stageEvents.map(e => ({
      id: e.id,
      fromStage: e.fromStage,
      toStage: e.toStage,
      actorId: e.actorId,
      note: e.note, // internal note visible to company
      message: e.candidateMessage,
      createdAt: e.createdAt,
    })),
    interviews: app.interviews?.map(i => ({
      id: i.id,
      scheduledAt: i.scheduledAt,
      durationMinutes: i.durationMinutes,
      type: i.type,
      location: i.location,
      meetingUrl: i.meetingUrl,
      instructions: i.instructions,
      notes: i.notes,
      status: i.status,
      createdAt: i.createdAt,
    })) || [],
  };
}

export function toBuilderApplicationDto(app: ApplicationFull, logoUrl: string | null = null) {
  const { office } = app.opportunity;
  return {
    id: app.id,
    opportunityId: app.opportunityId,
    opportunity: {
      id: app.opportunity.id,
      title: app.opportunity.title,
      slug: app.opportunity.slug,
      type: app.opportunity.type,
      workMode: app.opportunity.workMode,
      location: office ? { city: office.city, region: office.region, country: office.country } : null,
      company: {
        id: app.opportunity.company.id,
        legalName: app.opportunity.company.legalName,
        displayName: app.opportunity.company.displayName,
        slug: app.opportunity.company.slug,
        logoObjectId: app.opportunity.company.logoObjectId,
        logoUrl,
      },
    },
    coverNote: app.coverNote,
    stage: app.stage,
    stageChangedAt: app.stageChangedAt,
    candidateMessage: app.candidateMessage,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    withdrawnAt: app.withdrawnAt,
    proofs: app.proofs.map(p => ({
      proofId: p.proofId,
      snapshot: p.snapshot,
      snapshotTitle: p.snapshotTitle,
      snapshotSummary: p.snapshotSummary,
      snapshotSlug: p.snapshotSlug,
      snapshotPublishedAt: p.snapshotPublishedAt,
      proofAvailable: isLive(p.proof),
    })),
    stageEvents: app.stageEvents.map(e => ({
      id: e.id,
      fromStage: e.fromStage,
      toStage: e.toStage,
      createdAt: e.createdAt,
      message: e.candidateMessage, // what the company chose to say
      // Note is strictly omitted here
    })),
    interviews: app.interviews?.map(i => ({
      id: i.id,
      scheduledAt: i.scheduledAt,
      durationMinutes: i.durationMinutes,
      type: i.type,
      location: i.location,
      meetingUrl: i.meetingUrl,
      instructions: i.instructions,
      status: i.status,
      // Internal notes strictly omitted for builder
    })) || [],
  };
}
