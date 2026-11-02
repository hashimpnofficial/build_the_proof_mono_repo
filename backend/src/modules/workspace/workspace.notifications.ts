import { Prisma } from '@prisma/client';
import { enqueueEmail } from '@/lib/email/outbox.js';

export type NotifyOptions = {
  dedupeKey?: string;
  email?: { subject: string; body: string };
};

export async function notify(
  tx: Prisma.TransactionClient,
  users: string[],
  kind: string,
  title: string,
  href: string,
  companyId: string | null = null,
  options: NotifyOptions = {}
) {
  const recipients = await tx.user.findMany({
    where: { id: { in: [...new Set(users)] }, status: 'ACTIVE' },
    select: { id: true, email: true, notificationPreferences: true },
  });

  for (const user of recipients) {
    const prefs = user.notificationPreferences as Record<string, boolean>;
    if (prefs[kind] === false) continue;

    const created = await tx.workspaceNotification.createMany({
      data: [{
        userId: user.id,
        kind,
        title,
        href,
        companyId,
        dedupeKey: options.dedupeKey ?? null,
      }],
      skipDuplicates: true,
    });

    // A deduplicated repeat creates no row, so it must not queue another email either.
    if (created.count > 0 && options.email && prefs.email !== false) {
      await enqueueEmail(user.email, options.email.subject, options.email.body, tx);
    }
  }
}

/** Tells every builder who tapped Notify Me that a challenge has opened. Safe to call twice. */
export async function notifyChallengeOpened(tx: Prisma.TransactionClient, challenge: { id: string; title: string; companyId: string }) {
  const interested = await tx.challengeInterest.findMany({ where: { challengeId: challenge.id }, select: { builderId: true } });
  await notify(tx, interested.map(row => row.builderId), 'challenges', `${challenge.title} is now open`, '/user/challenges/' + challenge.id, challenge.companyId, {
    dedupeKey: `challenge-open:${challenge.id}`,
    email: { subject: `${challenge.title} is now open`, body: `The challenge you were waiting for, "${challenge.title}", is now open for submissions. Join it at ${process.env.BUILDER_APP_URL ?? ''}/user/challenges/${challenge.id}` },
  });
}
