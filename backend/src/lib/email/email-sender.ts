import type { Prisma } from '@prisma/client';
export interface PasswordResetEmail {
  to: string;
  resetToken: string;
  expiresAt: Date;
}

export interface EmailChangeEmail {
  /** The NEW address; the link proves the owner controls it. */
  to: string;
  token: string;
  expiresAt: Date;
  audience: 'builder' | 'company';
}

export interface EmailSender {
  sendEmailChange(email: EmailChangeEmail, tx?: Prisma.TransactionClient): Promise<void>;
  sendPasswordReset(email: PasswordResetEmail, tx?: Prisma.TransactionClient): Promise<void>;
}
