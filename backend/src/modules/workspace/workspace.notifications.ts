import { Prisma } from '@prisma/client';
export async function notify(tx: Prisma.TransactionClient, users: string[], kind: string, title: string, href: string, companyId: string | null = null) {
  const recipients = await tx.user.findMany({ where: { id: { in: [...new Set(users)] }, status: 'ACTIVE' }, select: { id: true, notificationPreferences: true } });
  for (const user of recipients) {
    const prefs = user.notificationPreferences as Record<string, boolean>;
    if (prefs[kind] !== false) await tx.workspaceNotification.create({ data: { userId: user.id, kind, title, href, companyId } });
  }
}

