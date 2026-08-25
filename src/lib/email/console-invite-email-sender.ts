import type { Logger } from 'pino';
import type { InviteEmail, InviteEmailSender } from '@/lib/email/invite-email-sender.js';

// No ESP is configured; logs the token instead. Swap for a real InviteEmailSender before production.
export function createConsoleInviteEmailSender(logger: Logger): InviteEmailSender {
  return {
    async sendInvite({ to, companyDisplayName, role, inviteToken, expiresAt }: InviteEmail): Promise<void> {
      logger.info(
        { to, companyDisplayName, role, inviteToken, expiresAt },
        'company invite email (console sender — no real delivery)',
      );
    },
  };
}
