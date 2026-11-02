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

    await tx.workspaceNotification.createMany({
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

    if (options.email && prefs.email !== false) {
      await enqueueEmail(user.email, options.email.subject, options.email.body, tx);
    }
  }
}
