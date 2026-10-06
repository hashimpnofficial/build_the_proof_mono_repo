import type { Prisma } from '@prisma/client';
export interface InviteEmail {
  to: string;
  companyDisplayName: string;
  role: string;
  inviteToken: string;
  expiresAt: Date;
}

// Deliberately separate from lib/email/email-sender.ts's EmailSender — that
// interface is auth's own (password reset) and is constructed as an inline
// object literal in a dozen call sites; extending it would break every one
// of them for a feature they don't touch.
export interface InviteEmailSender {
  sendInvite(email: InviteEmail, tx?: Prisma.TransactionClient): Promise<void>;
}
