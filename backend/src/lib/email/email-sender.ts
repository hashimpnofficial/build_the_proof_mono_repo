export interface PasswordResetEmail {
  to: string;
  resetToken: string;
  expiresAt: Date;
}

export interface EmailSender {
  sendPasswordReset(email: PasswordResetEmail): Promise<void>;
}
