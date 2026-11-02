import cron from 'node-cron';
import type { Logger } from 'pino';
import { prisma } from '@/lib/prisma.js';
import { notify } from './workspace.notifications.js';

export const CHALLENGE_SCHEDULER_CRON = '* * * * *';

export async function reconcileChallenges(now = new Date()) {
  const [started, closed] = await prisma.$transaction(async tx => {
    const dueToStart = await tx.companyChallenge.findMany({
      where: { status: 'UPCOMING', startsAt: { lte: now }, deadline: { gt: now } },
      select: { id: true, startsAt: true },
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
      if (transitions.started || transitions.closed || reminders) logger.info({ ...transitions, reminders }, 'challenge scheduler updated challenges');
    } catch (err) {
      logger.error({ err }, 'challenge scheduler failed');
    } finally {
      running = false;
    }
  });
  return () => task.stop();
}
