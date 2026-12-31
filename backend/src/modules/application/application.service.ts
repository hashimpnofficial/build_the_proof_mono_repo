import { ConflictError, NotFoundError, ValidationError, ForbiddenError, isUniqueConstraintOn } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './application.repository.js';
import * as policy from './application.policy.js';
import { isValidTransition, STAGE_ORDINALS } from './application.state.js';
import type { ErrorCode } from '@/lib/error-codes.js';
import { getAttachableProof } from '@/modules/proof/proof.service.js';
import type { ApplicationStage, OpportunityStatus } from '@prisma/client';
import { notify } from '@/modules/workspace/workspace.notifications.js';
import { prisma } from '@/lib/prisma.js';

type CreateApplicationData = {
  coverNote?: string;
  proofIds?: string[];
  shareConsent?: boolean;
};

type RejectApplicationData = {
  reason?: string;
  candidateMessage?: string;
  expectedUpdatedAt: string;
};

type ApplicationFilters = {
  opportunityId?: string;
  stage?: ApplicationStage | ApplicationStage[];
  hasProofs?: boolean;
  appliedAfter?: string;
  appliedBefore?: string;
  q?: string;
  skillId?: string | string[];
  includeWithdrawn?: boolean;
  limit?: number;
  page?: number;
  cursor?: string;
  companySlug?: string;
  outcome?: 'HIRED' | 'REJECTED';
};

export async function createApplication(actor: Actor, opportunityId: string, data: CreateApplicationData) {
  if (!policy.canApply(actor)) throw new ForbiddenError('FORBIDDEN');
  const opp = await prisma.opportunity.findUnique({ 
    where: { id: opportunityId },
    include: { company: true }
  });
  if (!opp || opp.status !== 'PUBLISHED') throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
  
  if (opp.company.isSuspended) {
    throw new NotFoundError('OPPORTUNITY_NOT_FOUND'); // unpublishable/invisible
  }

  
  if (opp.applicationDeadline && opp.applicationDeadline <= new Date()) throw new ConflictError('CONCURRENT_MODIFICATION', { reason: 'Opportunity deadline has passed' });
  if (actor.memberships.some((m) => m.companyId === opp.companyId)) {
    throw new ForbiddenError('CANNOT_APPLY_TO_OWN_COMPANY');
  }

  if (data.proofIds?.length && data.shareConsent !== true) throw new ValidationError('PROOF_NOT_ATTACHABLE', { reason: 'Consent is required to share a proof snapshot' });
  try {
    return await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM opportunities WHERE id = ${opportunityId} FOR SHARE`;
      const current = await tx.opportunity.findUnique({where:{id:opportunityId},include:{company:true}});
      if (!current || current.status !== 'PUBLISHED' || current.company.isSuspended || (current.applicationDeadline && current.applicationDeadline <= new Date())) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      const proofs = [];
      for (const pid of [...(data.proofIds ?? [])].sort()) proofs.push(await getAttachableProof(pid,actor.userId,tx));
      const application = await repo.createApplication({opportunityId,builderId:actor.userId,coverNote:data.coverNote,proofs},tx);
      const members = await tx.companyMember.findMany({where:{companyId:opp.companyId,status:'ACTIVE',OR:[{role:{in:['RECRUITER','ADMIN','OWNER']}},{userId:opp.hiringManagerId??''}]},select:{userId:true}});
      await notify(tx,members.map(m=>m.userId),'applications','New application for '+opp.title,'/company/applications',opp.companyId);
      return application;
    });
  } catch (e: unknown) {
    if (isUniqueConstraintOn(e, 'builderId')) {
      throw new ConflictError('APPLICATION_ALREADY_EXISTS');
    }
    throw e;
  }
}

export async function getApplicantProfile(actor: Actor, applicationId: string) {
  const application = await repo.findById(applicationId);
  if (!application) {
    throw new NotFoundError('APPLICATION_NOT_FOUND');
  }

  // Allow either the applicant themselves or a company member who can manage/view applications
  if (actor.userId !== application.builderId && !policy.canViewApplicationCompanySide(actor, application)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  const profile = await prisma.builderProfile.findUnique({
    where: { userId: application.builderId },
    include: {
      skills: { include: { skill: true } },
      experience: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      education: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      socialLinks: true,
      user: {
        select: {
          email: true,
          displayName: true,
        }
      }
    }
  });

  if (!profile) {
    throw new NotFoundError('PROFILE_NOT_FOUND');
  }

  // If the profile is private, and it's not the owner, hide sensitive info
  // Even if they applied, we respect privacy settings
  if (actor.userId !== application.builderId) {
    if (!profile.showEmail) (profile.user as { email: string | null }).email = null;
    if (!profile.showPhone) profile.phone = null;
  }

  return {
    username:profile.username,headline:profile.headline,bio:profile.bio,location:profile.location,
    phone:profile.phone,user:{email:profile.user.email,displayName:profile.user.displayName},
    skills:profile.skills.map(s=>({skill:{id:s.skill.id,name:s.skill.name,slug:s.skill.slug}})),
    experience:profile.experience.map(e=>({id:e.id,company:e.company,role:e.role,startDate:e.startDate,endDate:e.endDate,isCurrent:e.isCurrent,description:e.description})),
    education:profile.education.map(e=>({id:e.id,institution:e.institution,degree:e.degree,field:e.field,startDate:e.startDate,endDate:e.endDate,isCurrent:e.isCurrent,description:e.description})),
    socialLinks:profile.socialLinks.map(l=>({id:l.id,label:l.label,url:l.url})),
  };
}

const STAGE_LABELS: Record<ApplicationStage, string> = {
  APPLIED: 'Applied',
  UNDER_REVIEW: 'Under review',
  SHORTLISTED: 'Shortlisted',
  INTERVIEW: 'Interview',
  HIRED: 'Hired',
  REJECTED: 'Not selected',
};

type StageNotifyApp = { id: string; builderId: string; opportunity: { title: string; companyId: string; company: { displayName: string } } };

/** Tells the builder their application moved; runs in the same transaction as the stage change. */
async function notifyBuilderOfStage(tx: Parameters<typeof notify>[0], app: StageNotifyApp, toStage: ApplicationStage, changedAt: Date | null, extra?: string | null) {
  const label = STAGE_LABELS[toStage];
  const where = `${app.opportunity.title} at ${app.opportunity.company.displayName}`;
  await notify(tx, [app.builderId], 'applications', `${where}: ${label}`, '/user/applications/' + app.id, app.opportunity.companyId, {
    dedupeKey: `stage:${app.id}:${toStage}:${changedAt?.getTime() ?? Date.now()}`,
    email: { subject: `Your application update: ${label}`, body: `Your application for ${where} is now "${label}".${extra ? `

Message from the company: ${extra}` : ''}` },
  });
}

export async function updateStage(actor: Actor, id: string, toStage: ApplicationStage, note?: string, expectedUpdatedAt?: Date, candidateMessage?: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');

  if (!policy.canManageApplicationStage(actor, app)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  const transition = isValidTransition(app.stage, toStage);
  if (!transition.valid) {
    throw new ConflictError((transition.reason as ErrorCode) || 'APPLICATION_INVALID_TRANSITION');
  }

  // Check backward note requirement:
  if (app.stage !== toStage) {
    const fromOrdinal = STAGE_ORDINALS[app.stage];
    const toOrdinal = STAGE_ORDINALS[toStage];
    if (toOrdinal === fromOrdinal - 1 && (!note || note.trim().length === 0)) {
      throw new ValidationError('STAGE_NOTE_REQUIRED');
    }
  }

  try {
    return await prisma.$transaction(async tx => {
      const updated = await repo.updateStage(id, app.stage, toStage, actor.userId, note, expectedUpdatedAt, tx, candidateMessage);
      if (app.stage !== toStage) await notifyBuilderOfStage(tx, app, toStage, updated.stageChangedAt, candidateMessage);
      return updated;
    });
  } catch (e: unknown) {
    // P2025 here means the optimistic-lock WHERE clause matched no row —
    // another request already advanced the stage.
    if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2025') {
      throw new ConflictError('CONCURRENT_MODIFICATION');
    }
    throw e;
  }
}

export async function rejectApplication(actor: Actor, id: string, data: RejectApplicationData) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  
  if (!policy.canManageApplicationStage(actor, app)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  try {
    return await prisma.$transaction(async tx => {
      const updated = await repo.rejectApplication(
        id, app.stage, data.reason, data.candidateMessage, actor.userId, new Date(data.expectedUpdatedAt), tx,
      );
      await notifyBuilderOfStage(tx, app, 'REJECTED', updated.stageChangedAt, data.candidateMessage);
      return updated;
    });
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2025') {
      throw new ConflictError('CONCURRENT_MODIFICATION');
    }
    throw e;
  }
}

export async function bulkStage(actor: Actor, applicationIds: string[], toStage: ApplicationStage) {
  const succeeded = [];
  const failed = [];

  for (const id of applicationIds) {
    try {
      await updateStage(actor, id, toStage);
      succeeded.push(id);
    } catch (e: unknown) {
      // Use registered ErrorCode values so callers can handle these programmatically.
      let code: ErrorCode = 'INTERNAL_ERROR';
      if (e instanceof ForbiddenError) code = e.code;
      else if (e instanceof ConflictError) code = e.code;
      else if (e instanceof NotFoundError) code = e.code;
      else if (e instanceof ValidationError) code = e.code;

      failed.push({ id, code });
    }
  }

  return { succeeded, failed };
}

export async function getCompanyApplications(actor: Actor, companyId: string, filters: ApplicationFilters) {
  return repo.listCompanyApplications(companyId, filters);
}

export async function countCompanyApplications(actor: Actor, companyId: string, filters: ApplicationFilters) {
  return repo.countCompanyApplications(companyId, filters);
}

export async function getBuilderApplications(actor: Actor, filters: ApplicationFilters) {
  return repo.listBuilderApplications(actor.userId, filters);
}

export async function getStageCounts(actor: Actor, companyId: string, opportunityId?: string, jobStatus?: OpportunityStatus | OpportunityStatus[]) {
  return repo.getStageCounts(companyId, opportunityId, jobStatus);
}

export async function getStageCountsByRole(actor: Actor, companyId: string) {
  return repo.getStageCountsByOpportunity(companyId);
}

export async function attachProofs(actor: Actor, id: string, proofIds: string[], shareConsent = false) {
  if (!shareConsent) throw new ValidationError('PROOF_NOT_ATTACHABLE', { reason: 'Consent is required to share a proof snapshot' });
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${id} FOR UPDATE`;
    const app = await repo.findById(id, tx);
    if (!app || app.builderId !== actor.userId) throw new NotFoundError('APPLICATION_NOT_FOUND');
    if (app.withdrawnAt || !['APPLIED','UNDER_REVIEW'].includes(app.stage)) throw new ConflictError('PROOF_ATTACHMENTS_FROZEN');
    if (app.proofs.length + proofIds.length > 5 || new Set(proofIds).size !== proofIds.length) throw new ValidationError('TOO_MANY_PROOFS_ATTACHED');
    const results = [];
    for (const pid of [...proofIds].sort()) results.push(await repo.attachProof(id, await getAttachableProof(pid, actor.userId, tx), tx));
    return results;
  });
}

export async function detachProof(actor: Actor, id: string, attachmentId: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${id} FOR UPDATE`;
    const app=await repo.findById(id,tx);
    if(!app||app.builderId!==actor.userId)throw new NotFoundError('APPLICATION_NOT_FOUND');
    if(app.withdrawnAt||!['APPLIED','UNDER_REVIEW'].includes(app.stage))throw new ConflictError('PROOF_ATTACHMENTS_FROZEN');
    const attachment=app.proofs.find(p=>p.proofId===attachmentId);
    if(!attachment)throw new NotFoundError('PROOF_NOT_FOUND');
    return repo.detachProof(id,attachment.proofId,tx);
  });
}

export async function withdrawApplication(actor: Actor, id: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  if (app.builderId !== actor.userId) throw new ForbiddenError('APPLICATION_FORBIDDEN');

  if (app.stage === 'HIRED' || app.stage === 'REJECTED') {
    throw new ConflictError('CANNOT_WITHDRAW_TERMINAL_APPLICATION');
  }

  return repo.withdrawApplication(id);
}

export async function updateNotes(actor: Actor, id: string, internalNote?: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  
  if (!policy.canManageApplicationStage(actor, app)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  return repo.updateNotes(id, internalNote);
}

export async function getHistory(actor: Actor, id: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  
  // Either the builder themselves, or a company user with view access
  if (app.builderId !== actor.userId && !policy.canViewApplicationCompanySide(actor, app)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  return app.stageEvents.map(event => actor.userId === app.builderId
    ? {id:event.id,fromStage:event.fromStage,toStage:event.toStage,createdAt:event.createdAt,message:event.candidateMessage}
    : {id:event.id,fromStage:event.fromStage,toStage:event.toStage,createdAt:event.createdAt,message:event.candidateMessage,note:event.note,actorId:event.actorId});
}

export async function getApplicationById(actor: Actor, id: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');

  if (app.builderId === actor.userId) {
    return { application: app, viewAs: 'BUILDER' };
  }

  if (policy.canViewApplicationCompanySide(actor, app)) {
    return { application: app, viewAs: 'COMPANY' };
  }

  // Not the builder, and not an authorized company user -> Forbidden/Not Found
  // Spec AC-4: builder A requests GET /applications/:id for builder B's -> 404
  throw new NotFoundError('APPLICATION_NOT_FOUND');
}
