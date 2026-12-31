import { ForbiddenError, NotFoundError, ConflictError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './interview.repository.js';
import { prisma } from '@/lib/prisma.js';
import { canManageApplicationStage, canViewApplicationCompanySide } from './application.policy.js';
import type { ApplicationStage, Prisma, InterviewType, InterviewStatus } from '@prisma/client';
import { notify } from '@/modules/workspace/workspace.notifications.js';

type InterviewNotice = 'scheduled' | 'changed' | 'cancelled';
type NotifyApp = { id: string; builderId: string; opportunity: { title: string; companyId: string; company: { displayName: string } } };

/** Tells the builder about an interview. The time is left to their page, which shows it in their own time zone. */
async function notifyBuilderOfInterview(tx: Prisma.TransactionClient, app: NotifyApp, interview: { id: string; updatedAt: Date }, what: InterviewNotice) {
  const where = `${app.opportunity.title} at ${app.opportunity.company.displayName}`, href = '/user/applications/' + app.id;
  await notify(tx, [app.builderId], 'applications', `${where}: Interview ${what}`, href, app.opportunity.companyId, {
    dedupeKey: `interview:${interview.id}:${what}:${interview.updatedAt.getTime()}`,
    email: {
      subject: `Your interview was ${what}`,
      body: `Your interview for ${where} was ${what}. ${what === 'cancelled' ? 'See your application' : 'See the date, time and how to join'}: ${process.env.BUILDER_APP_URL ?? ''}${href}`,
    },
  });
}

/** The application, locked so that two people cannot plan or change its interviews at the same moment. */
async function lockForInterview(tx: Prisma.TransactionClient, actor: Actor, applicationId: string) {
  await tx.$queryRaw`SELECT id FROM applications WHERE id = ${applicationId} FOR UPDATE`;
  const application = await tx.application.findUnique({ where: { id: applicationId }, include: { opportunity: { include: { company: true } } } });
  if (!application) throw new NotFoundError('APPLICATION_NOT_FOUND');
  if (!canManageApplicationStage(actor, application)) throw new ForbiddenError('APPLICATION_FORBIDDEN');
  return application;
}

function assertOpen(application: { withdrawnAt: Date | null; stage: ApplicationStage }) {
  if (application.withdrawnAt || application.stage === 'HIRED' || application.stage === 'REJECTED') throw new ConflictError('APPLICATION_FORBIDDEN');
}

function futureDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date <= new Date()) throw new ValidationError('VALIDATION_FAILED', { reason: 'Schedule interviews in the future.' });
  return date;
}

export async function createInterview(actor: Actor, applicationId: string, data: {
  scheduledAt: string;
  durationMinutes: number;
  type: InterviewType;
  location?: string;
  meetingUrl?: string;
  instructions?: string;
  notes?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const application = await lockForInterview(tx, actor, applicationId);
    assertOpen(application);
    const interview = await tx.interviewSchedule.create({
      data: {
        applicationId,
        scheduledAt: futureDate(data.scheduledAt),
        durationMinutes: data.durationMinutes,
        type: data.type,
        location: data.location || null,
        meetingUrl: data.meetingUrl ?? null,
        instructions: data.instructions || null,
        notes: data.notes ?? null,
        createdById: actor.userId,
      },
    });

    // An interview means the candidate reached that stage, whichever earlier stage they were in.
    if (application.stage !== 'INTERVIEW') {
      await tx.application.update({
        where: { id: applicationId },
        data: { stage: 'INTERVIEW', stageChangedAt: new Date(), candidateMessage: null },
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

    await notifyBuilderOfInterview(tx, application, interview, 'scheduled');
    return interview;
  });
}

type InterviewChanges = {
  scheduledAt?: string;
  durationMinutes?: number;
  type?: InterviewType;
  location?: string | null;
  meetingUrl?: string | null;
  instructions?: string | null;
  notes?: string | null;
  status?: InterviewStatus;
};

export async function updateInterview(actor: Actor, applicationId: string, interviewId: string, data: InterviewChanges) {
  return prisma.$transaction(async (tx) => {
    const application = await lockForInterview(tx, actor, applicationId);
    const before = await tx.interviewSchedule.findUnique({ where: { id: interviewId } });
    if (!before || before.applicationId !== applicationId) throw new NotFoundError('INTERVIEW_NOT_FOUND');

    const updateData: Prisma.InterviewScheduleUncheckedUpdateInput = {};
    if (data.durationMinutes !== undefined) updateData.durationMinutes = data.durationMinutes;
    if (data.type) updateData.type = data.type;
    if (data.location !== undefined) updateData.location = data.location || null;
    if (data.meetingUrl !== undefined) updateData.meetingUrl = data.meetingUrl;
    if (data.instructions !== undefined) updateData.instructions = data.instructions || null;
    if (data.status) updateData.status = data.status;
    const isMoved = data.scheduledAt !== undefined && new Date(data.scheduledAt).getTime() !== before.scheduledAt.getTime();
    if (isMoved) {
      updateData.scheduledAt = futureDate(data.scheduledAt!);
      updateData.status = data.status ?? 'RESCHEDULED';
    }

    // Only what the candidate can see is news to them; private notes and "completed" are not.
    const isCancelled = data.status === 'CANCELLED' && before.status !== 'CANCELLED';
    const isChanged = isMoved || (['durationMinutes', 'type', 'location', 'meetingUrl', 'instructions'] as const).some(key => updateData[key] !== undefined && updateData[key] !== before[key]);
    // A closed application can still have its interview marked as done or cancelled.
    if (isChanged) assertOpen(application);
    if (data.notes !== undefined) updateData.notes = data.notes;

    const interview = await tx.interviewSchedule.update({ where: { id: interviewId }, data: updateData });
    if (isCancelled) await notifyBuilderOfInterview(tx, application, interview, 'cancelled');
    else if (isChanged) await notifyBuilderOfInterview(tx, application, interview, 'changed');
    return interview;
  });
}

export async function cancelInterview(actor: Actor, applicationId: string, interviewId: string) {
  return updateInterview(actor, applicationId, interviewId, { status: 'CANCELLED' });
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
  return interviews.map(i=>({id:i.id,scheduledAt:i.scheduledAt,durationMinutes:i.durationMinutes,type:i.type,location:i.location,meetingUrl:i.meetingUrl,instructions:i.instructions,status:i.status,...(!isBuilder?{notes:i.notes,createdById:i.createdById}:{})}));
}
