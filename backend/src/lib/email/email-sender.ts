import type { Prisma } from '@prisma/client';
export interface PasswordResetEmail {
  to: string;
  resetToken: string;
  expiresAt: Date;
}

export interface EmailSender {
  sendPasswordReset(email: PasswordResetEmail, tx?: Prisma.TransactionClient): Promise<void>;
}
