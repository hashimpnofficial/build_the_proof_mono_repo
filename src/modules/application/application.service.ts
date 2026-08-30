import { ConflictError, NotFoundError, ValidationError, ForbiddenError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './application.repository.js';
import * as policy from './application.policy.js';
import { isValidTransition, STAGE_ORDINALS } from './application.state.js';
import type { ErrorCode } from '@/lib/error-codes.js';
import { getAttachableProof } from '@/modules/proof/proof.service.js';
import type { ApplicationStage } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type CreateApplicationData = {
  coverNote?: string;
  proofIds?: string[];
};

type RejectApplicationData = {
  reason: string;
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
  cursor?: string;
  companySlug?: string;
  outcome?: 'HIRED' | 'REJECTED';
};

export async function createApplication(actor: Actor, opportunityId: string, data: CreateApplicationData) {
  const opp = await prisma.opportunity.findUnique({ 
    where: { id: opportunityId },
    include: { company: true }
  });
  if (!opp || opp.status !== 'PUBLISHED') throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
  
  if (opp.company.verificationStatus !== 'VERIFIED' || opp.company.isSuspended) {
    throw new NotFoundError('OPPORTUNITY_NOT_FOUND'); // unpublishable/invisible
  }

  
  if (actor.memberships.some((m) => m.companyId === opp.companyId)) {
    throw new ForbiddenError('CANNOT_APPLY_TO_OWN_COMPANY');
  }

  // Seam: call getAttachableProof
  const proofs = [];
  if (data.proofIds) {
    for (const pid of data.proofIds) {
      const p = await getAttachableProof(pid, actor.userId);
      proofs.push({
        proofId: p.id,
        snapshotTitle: p.title,
        snapshotSummary: p.summary,
        snapshotSlug: p.slug,
        snapshotVerifiedAt: p.verifiedAt,
      });
    }
  }

  try {
    return await repo.createApplication({
      opportunityId,
      builderId: actor.userId,
      coverNote: data.coverNote,
      proofs
    });
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002') {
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

  return profile;
}

export async function updateStage(actor: Actor, id: string, toStage: ApplicationStage, note?: string, expectedUpdatedAt?: Date) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');

  if (!policy.canManageApplicationStage(actor, app)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  const transition = isValidTransition(app.stage, toStage);
  if (!transition.valid) {
    throw new ConflictError((transition.reason as ErrorCode) || 'APPLICATION_INVALID_TRANSITION');
  }

  if (transition.reason === 'APPLICATION_BACKWARD_STEP_INVALID' || (app.stage !== toStage && !transition.valid /* backwards */)) {
    // Should be handled by valid == false above if step size is wrong
  }

  // Check backward note requirement:
  if (transition.valid && app.stage !== toStage) {
    const fromOrdinal = STAGE_ORDINALS[app.stage];
    const toOrdinal = STAGE_ORDINALS[toStage];
    if (toOrdinal === fromOrdinal - 1 && (!note || note.trim().length === 0)) {
      throw new ValidationError('STAGE_NOTE_REQUIRED');
    }
  }

  try {
    return await repo.updateStage(id, app.stage, toStage, actor.userId, note, expectedUpdatedAt);
  } catch (e: unknown) {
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
    return await repo.rejectApplication(
      id, app.stage, data.reason, data.candidateMessage, actor.userId, new Date(data.expectedUpdatedAt)
    );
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
      let code = 'UNKNOWN_ERROR';
      if (e instanceof ForbiddenError) code = 'FORBIDDEN';
      else if (e instanceof ConflictError) code = 'CONFLICT';
      else if (e instanceof NotFoundError) code = 'NOT_FOUND';
      else if (e instanceof ValidationError) code = 'VALIDATION_ERROR';
      else if (typeof e === 'object' && e !== null && (e as { code?: string }).code) {
        code = (e as { code: string }).code;
      }
      
      failed.push({ id, code });
    }
  }

  return { succeeded, failed };
}

export async function getCompanyApplications(actor: Actor, companyId: string, filters: ApplicationFilters) {
  return repo.listCompanyApplications(companyId, filters);
}

export async function getBuilderApplications(actor: Actor, filters: ApplicationFilters) {
  return repo.listBuilderApplications(actor.userId, filters);
}

export async function getStageCounts(actor: Actor, companyId: string, opportunityId?: string) {
  return repo.getStageCounts(companyId, opportunityId);
}

export async function attachProofs(actor: Actor, id: string, proofIds: string[]) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  if (app.builderId !== actor.userId) throw new ForbiddenError('APPLICATION_FORBIDDEN');

  if (app.stage !== 'APPLIED' && app.stage !== 'PROOF_REVIEW') {
    throw new ConflictError('PROOF_ATTACHMENTS_FROZEN');
  }
  if (app.proofs.length + proofIds.length > 5) {
    throw new ValidationError('TOO_MANY_PROOFS_ATTACHED');
  }

  const results = [];
  for (const pid of proofIds) {
    const p = await getAttachableProof(pid, actor.userId);
    results.push(await repo.attachProof(id, {
      proofId: p.id,
      snapshotTitle: p.title,
      snapshotSummary: p.summary,
      snapshotSlug: p.slug,
      snapshotVerifiedAt: p.verifiedAt,
    }));
  }
  return results;
}

export async function detachProof(actor: Actor, id: string, proofId: string) {
  const app = await repo.findById(id);
  if (!app) throw new NotFoundError('APPLICATION_NOT_FOUND');
  if (app.builderId !== actor.userId) throw new ForbiddenError('APPLICATION_FORBIDDEN');

  if (app.stage !== 'APPLIED' && app.stage !== 'PROOF_REVIEW') {
    throw new ConflictError('PROOF_ATTACHMENTS_FROZEN');
  }

  return repo.detachProof(id, proofId);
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

  return app.stageEvents;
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
