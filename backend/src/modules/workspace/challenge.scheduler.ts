import cron from 'node-cron';
import type { Logger } from 'pino';
import { prisma } from '@/lib/prisma.js';
import { notify, notifyChallengeOpened } from './workspace.notifications.js';

export const CHALLENGE_SCHEDULER_CRON = '* * * * *';

export async function reconcileChallenges(now = new Date()) {
  const [started, closed] = await prisma.$transaction(async tx => {
    const dueToStart = await tx.companyChallenge.findMany({
      where: { status: 'UPCOMING', startsAt: { lte: now }, deadline: { gt: now } },
      select: { id: true, title: true, companyId: true },
    });
    const dueToClose = await tx.companyChallenge.findMany({
      where: {
        OR: [
          { status: 'LIVE', deadline: { lte: now } },
          { status: 'UPCOMING', deadline: { lte: now } },
        ],
      },
      select: { id: true },
    });
    if (dueToStart.length) {
      await tx.companyChallenge.updateMany({
        where: { id: { in: dueToStart.map(c => c.id) }, status: 'UPCOMING' },
        data: { status: 'LIVE' },
      });
      for (const challenge of dueToStart) await notifyChallengeOpened(tx, challenge);
    }
    if (dueToClose.length) {
      await tx.companyChallenge.updateMany({
        where: { id: { in: dueToClose.map(c => c.id) }, status: { in: ['UPCOMING','LIVE'] } },
        data: { status: 'SUBMISSIONS_CLOSED', submissionsClosedAt: now },
      });
    }
    return [dueToStart.length, dueToClose.length];
  });
  return { started, closed };
}

/** One reminder per joined builder who has not submitted, when a live challenge is within 24 hours of its deadline. */
export async function remindDeadlines(now = new Date()) {
  const horizon = new Date(now.getTime() + 24 * 3600 * 1000);
  const closing = await prisma.companyChallenge.findMany({
    where: { status: 'LIVE', deadline: { gt: now, lte: horizon } },
    select: { id: true, title: true, companyId: true, deadline: true },
  });
  let reminded = 0;
  for (const challenge of closing) {
    const [participants, submissions] = await Promise.all([
      prisma.challengeParticipant.findMany({ where: { challengeId: challenge.id, status: 'JOINED' }, select: { builderId: true } }),
      prisma.challengeSubmission.findMany({ where: { challengeId: challenge.id }, select: { builderId: true } }),
    ]);
    const submitted = new Set(submissions.map(row => row.builderId));
    const waiting = participants.map(row => row.builderId).filter(id => !submitted.has(id));
    if (!waiting.length) continue;
    // The deadline is part of the key, so an extended deadline can remind again.
    await prisma.$transaction(tx => notify(tx, waiting, 'challenges', `24 hours left to submit to ${challenge.title}`, '/user/challenges/' + challenge.id, challenge.companyId, {
      dedupeKey: `challenge-deadline-24h:${challenge.id}:${challenge.deadline!.getTime()}`,
      email: { subject: `24 hours left: ${challenge.title}`, body: `You joined "${challenge.title}" but have not submitted yet. It closes at ${challenge.deadline!.toISOString()}. Submit at ${process.env.BUILDER_APP_URL ?? ''}/user/challenges/${challenge.id}` },
    }));
    reminded += waiting.length;
  }
  return reminded;
}

export async function remindDelayedResults(now = new Date()) {
  const due = await prisma.companyChallenge.findMany({
    where: {
      status: { in: ['SUBMISSIONS_CLOSED','JUDGING'] },
      resultsDueAt: { lt: now },
      resultsPublishedAt: null,
    },
    select: { id: true, title: true, companyId: true },
  });
  for (const challenge of due) {
    const recipients = await prisma.companyMember.findMany({
      where: { companyId: challenge.companyId, status: 'ACTIVE', role: { in: ['RECRUITER','ADMIN','OWNER'] } },
      select: { userId: true },
    });
    await prisma.$transaction(tx => notify(
      tx,
      recipients.map(member => member.userId),
      'challenges',
      `Results are overdue for ${challenge.title}`,
      '/company/challenges/' + challenge.id,
      challenge.companyId,
      { dedupeKey: `challenge-results-overdue:${challenge.id}` }
    ));
  }
  return due.length;
}

export function startChallengeScheduler(logger: Logger) {
  let running = false;
  const task = cron.schedule(CHALLENGE_SCHEDULER_CRON, async () => {
    if (running) return;
    running = true;
    try {
      const transitions = await reconcileChallenges();
      const reminders = await remindDelayedResults();
      const deadlineReminders = await remindDeadlines();
      if (transitions.started || transitions.closed || reminders || deadlineReminders) logger.info({ ...transitions, reminders, deadlineReminders }, 'challenge scheduler updated challenges');
    } catch (err) {
      logger.error({ err }, 'challenge scheduler failed');
    } finally {
      running = false;
    }
  });
  return () => task.stop();
}
