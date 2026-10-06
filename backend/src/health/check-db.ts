import type { PrismaClient } from '@prisma/client';
import type { CheckDb } from '@/health/health.routes.js';

export function createPrismaCheckDb(prisma: PrismaClient): CheckDb {
  return async () => {
    await prisma.$queryRaw`SELECT s.id, r."sessionId", e."lockedBy", e."lockedUntil", t.id, c.id, m.id, n.id
      FROM auth_sessions s, refresh_tokens r, email_outbox e, saved_talent t,
        company_challenges c, conversation_messages m, workspace_notifications n LIMIT 0`;
  };
}
