import { ForbiddenError, NotFoundError, ConflictError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './interview.repository.js';
import { prisma } from '@/lib/prisma.js';
import { canManageApplicationStage, canViewApplicationCompanySide } from './application.policy.js';
import type { Prisma, InterviewType, InterviewStatus } from '@prisma/client';

export async function createInterview(actor: Actor, applicationId: string, data: {
  scheduledAt: string;
  durationMinutes: number;
  type: InterviewType;
  location?: string;
  notes?: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId} FOR UPDATE`;
    const application=await tx.application.findUnique({where:{id:applicationId},include:{opportunity:true}});
    if(!application)throw new NotFoundError('APPLICATION_NOT_FOUND');
    if(!canManageApplicationStage(actor,application))throw new ForbiddenError('APPLICATION_FORBIDDEN');
    if(application.withdrawnAt||application.stage==='HIRED'||application.stage==='REJECTED')throw new ConflictError('APPLICATION_FORBIDDEN');
    const scheduledAt=new Date(data.scheduledAt);
    if(!Number.isFinite(scheduledAt.getTime())||scheduledAt<=new Date())throw new ValidationError('VALIDATION_FAILED',{reason:'Schedule interviews in the future.'});
    const interview = await tx.interviewSchedule.create({
      data: {
        applicationId,
        scheduledAt: new Date(data.scheduledAt),
        durationMinutes: data.durationMinutes,
        type: data.type,
        location: data.location ?? null,
        notes: data.notes ?? null,
        createdById: actor.userId,
      },
    });

    // Auto-advance to INTERVIEW stage if currently in SHORTLISTED or ASSESSMENT
    if (application.stage === 'SHORTLISTED' || application.stage === 'ASSESSMENT') {
      await tx.application.update({
        where: { id: applicationId },
        data: { 
          stage: 'INTERVIEW', 
          stageChangedAt: new Date() 
        },
      });

      await tx.applicationStageEvent.create({
        data: {
          applicationId,
          fromStage: application.stage,
          toStage: 'INTERVIEW',
          actorId: actor.userId,
          note: 'Auto-advanced by scheduling an interview',
        },
      });
    }

    return interview;
  });
}

export async function updateInterview(actor: Actor, applicationId: string, interviewId: string, data: {
  scheduledAt?: string;
  durationMinutes?: number;
  type?: InterviewType;
  location?: string | null;
  notes?: string | null;
  status?: InterviewStatus;
}) {
  const interview = await repo.findInterviewById(interviewId);
  if (!interview || interview.applicationId !== applicationId) {
    throw new NotFoundError('INTERVIEW_NOT_FOUND');
  }

  if (!canManageApplicationStage(actor, interview.application)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  const updateData: Prisma.InterviewScheduleUncheckedUpdateInput = {};
  if (data.scheduledAt) updateData.scheduledAt = new Date(data.scheduledAt);
  if (data.durationMinutes !== undefined) updateData.durationMinutes = data.durationMinutes;
  if (data.type) updateData.type = data.type;
  if (data.location !== undefined) updateData.location = data.location;
  if (data.notes !== undefined) updateData.notes = data.notes;
  if (data.status) updateData.status = data.status;

  return repo.updateInterview(interviewId, updateData);
}

export async function cancelInterview(actor: Actor, applicationId: string, interviewId: string) {
  const interview = await repo.findInterviewById(interviewId);
  if (!interview || interview.applicationId !== applicationId) {
    throw new NotFoundError('INTERVIEW_NOT_FOUND');
  }

  if (!canManageApplicationStage(actor, interview.application)) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  return repo.updateInterview(interviewId, { status: 'CANCELLED' });
}

export async function listInterviewsByApplication(actor: Actor, applicationId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { opportunity: true },
  });

  if (!application) {
    throw new NotFoundError('APPLICATION_NOT_FOUND');
  }

  // Both builder (if it's their app) and company can view
  const isBuilder = actor.userId === application.builderId;
  const isCompany = canViewApplicationCompanySide(actor, application);
  // Actually, wait, canViewApplicationCompanySide would be better, but we can just use simple check
  if (!isBuilder && !isCompany) {
    throw new ForbiddenError('APPLICATION_FORBIDDEN');
  }

  const interviews = await repo.listInterviewsByApplication(applicationId);
  return interviews.map(i=>({id:i.id,scheduledAt:i.scheduledAt,durationMinutes:i.durationMinutes,type:i.type,location:i.location,status:i.status,...(!isBuilder?{notes:i.notes,createdById:i.createdById}:{})}));
}
