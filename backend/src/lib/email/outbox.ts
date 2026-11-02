import { randomUUID } from 'node:crypto';
import type { Prisma, EmailOutbox } from '@prisma/client';
import nodemailer from 'nodemailer';
import type { Logger } from 'pino';
import { prisma } from '@/lib/prisma.js';
import type { Env } from '@/config/env.js';
import type { EmailSender } from './email-sender.js';
import type { InviteEmailSender } from './invite-email-sender.js';

export async function enqueueEmail(recipient: string, subject: string, body: string, tx: Prisma.TransactionClient = prisma) {
  await tx.emailOutbox.create({ data: { recipient, subject, body } });
}

export function createOutboxSenders(env: Env): { emailSender: EmailSender; inviteEmailSender: InviteEmailSender } {
  return {
    emailSender: {
      async sendEmailChange({ to, token, expiresAt, audience }, tx) {
        const url = new URL('/confirm-email', audience === 'company' ? env.COMPANY_APP_URL : env.BUILDER_APP_URL);
        url.searchParams.set('token', token);
        await enqueueEmail(to, 'Confirm your new Build The Proof email', `Confirm this email address: ${url}\nThis link expires at ${expiresAt.toISOString()}. If you did not request this, ignore this email.`, tx);
      },
      async sendPasswordReset({ to, resetToken, expiresAt }, tx) {
      const url = new URL('/reset-password', env.BUILDER_APP_URL);
      url.searchParams.set('token', resetToken);
      await enqueueEmail(to, 'Reset your Build Proof password', `Reset your password: ${url}\nThis link expires at ${expiresAt.toISOString()}. If you did not request this, ignore this email.`, tx);
    } },
    inviteEmailSender: { async sendInvite({ to, companyDisplayName, role, inviteToken, expiresAt }, tx) {
      const url = new URL('/invite', env.COMPANY_APP_URL);
      url.searchParams.set('token', inviteToken);
      await enqueueEmail(to, `Join ${companyDisplayName} on Build Proof`, `You have been invited as ${role}. Accept your invitation: ${url}\nExpires at ${expiresAt.toISOString()}.`, tx);
    } },
  };
}

export async function deliverNextEmail(send: (row: EmailOutbox) => Promise<unknown>, logger: Logger): Promise<boolean> {
  const worker = randomUUID();
  // Claim and commit before touching the network. Expired leases recover crashes.
  const rows = await prisma.$queryRaw<EmailOutbox[]>`
    UPDATE email_outbox SET "lockedBy" = ${worker}, "lockedUntil" = CURRENT_TIMESTAMP + INTERVAL '2 minutes'
    WHERE id = (SELECT id FROM email_outbox WHERE "sentAt" IS NULL AND attempts < 10
      AND "availableAt" <= CURRENT_TIMESTAMP AND ("lockedUntil" IS NULL OR "lockedUntil" < CURRENT_TIMESTAMP)
      ORDER BY "createdAt", id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`;
  const row = rows[0];
  if (!row) return false;
  try {
    await send(row);
    await prisma.emailOutbox.updateMany({where: {id: row.id, lockedBy: worker}, data: {
      sentAt: new Date(), body: '', lastError: null, lockedBy: null, lockedUntil: null,
    }});
  } catch {
    await prisma.emailOutbox.updateMany({where: {id: row.id, lockedBy: worker}, data: {
      attempts: {increment: 1}, availableAt: new Date(Date.now() + Math.min(3600000, 30000 * 2 ** row.attempts)),
      lastError: 'SMTP delivery failed', lockedBy: null, lockedUntil: null,
    }});
    logger.error({emailId: row.id, attempts: row.attempts + 1, exhausted: row.attempts + 1 >= 10}, 'SMTP delivery failed');
  }
  return true;
}

export function startEmailWorker(env: Env, logger: Logger) {
  const transport = env.SMTP_HOST ? nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE,
    ...(env.SMTP_USER ? {auth: {user: env.SMTP_USER, pass: env.SMTP_PASSWORD}} : {}),
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000,
  }) : null;
  let running = false, stopped = false;
  async function deliver() {
    if (running || stopped || !transport) return;
    running = true;
    try {
      for (let i = 0; i < 5 && !stopped; i++) {
        const sent = await deliverNextEmail(row => transport.sendMail({
          from: env.SMTP_FROM, to: row.recipient, subject: row.subject, text: row.body,
          messageId: `<${row.id}@build-proof>`,
        }), logger);
        if (!sent) break;
      }
      const [metrics] = await prisma.$queryRaw<{pending: number; exhausted: number; oldestSeconds: number | null}[]>`
        SELECT COUNT(*) FILTER (WHERE attempts < 10)::int AS pending,
          COUNT(*) FILTER (WHERE attempts >= 10)::int AS exhausted,
          EXTRACT(EPOCH FROM CURRENT_TIMESTAMP - MIN("createdAt"))::int AS "oldestSeconds"
        FROM email_outbox WHERE "sentAt" IS NULL`;
      logger.info({outbox: metrics}, 'email backlog');
    } catch (err) { logger.error({err}, 'Email worker failed'); }
    finally { running = false; }
  }
  const timer = setInterval(() => { void deliver(); }, 15000);
  timer.unref();
  void deliver();
  return () => { stopped = true; clearInterval(timer); transport?.close(); };
}
