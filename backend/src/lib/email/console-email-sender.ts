import type { Logger } from 'pino';
import type { EmailSender, PasswordResetEmail } from '@/lib/email/email-sender.js';

// No ESP is configured; logs the token instead. Swap for a real EmailSender before production.
export function createConsoleEmailSender(logger: Logger): EmailSender {
  return {
    async sendPasswordReset({ to, resetToken, expiresAt }: PasswordResetEmail): Promise<void> {
      logger.info({ to, resetToken, expiresAt }, 'password reset email (console sender — no real delivery)');
    },
  };
}
