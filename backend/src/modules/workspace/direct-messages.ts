/**
 * Builder-to-builder messages. A DIRECT conversation joins two builders and starts as a request:
 * the starter may send one message, which waits in the other builder's Requests until they accept
 * it (or reply). Deleting the request stops that builder from messaging again.
 */
import { Router } from 'express';
import { z } from 'zod';
import type { Conversation, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ok } from '@/lib/response.js';
import { ConflictError, ForbiddenError, NotFoundError, RateLimitError } from '@/lib/errors.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';

type Tx = Prisma.TransactionClient | PrismaClient;

/** Builders anyone can see, and so the only ones another builder can message. */
const visibleBuilder = { status: 'ACTIVE', role: 'BUILDER', builderProfile: { visibility: 'PUBLIC' } } satisfies Prisma.UserWhereInput;
export const REQUESTS_PER_DAY = 10;
const NOT_ACCEPTING = { message: 'This builder is not accepting messages from builders.' };

/** A pair is stored once, with the lower id first. */
export function directPair(a: string, b: string) {
  return a < b ? { builderId: a, peerId: b } : { builderId: b, peerId: a };
}

/** The builder on the other side of a direct conversation. */
export function otherSide(conversation: Pick<Conversation, 'builderId' | 'peerId'>, me: string) {
  return conversation.builderId === me ? conversation.peerId! : conversation.builderId;
}

/** Whether this viewer is looking at a request someone sent them, one they sent, or neither. */
export function requestState(conversation: Pick<Conversation, 'kind' | 'acceptedAt' | 'declinedAt' | 'startedById'>, me: string): 'sent' | 'received' | null {
  if (conversation.kind !== 'DIRECT' || conversation.acceptedAt || conversation.declinedAt) return null;
  return conversation.startedById === me ? 'sent' : 'received';
}

/**
 * Checks a message before it is stored, inside the transaction that holds the conversation's lock.
 * Returns whether this message is the request itself. A reply from the other builder accepts it.
 */
export async function beforeDirectMessage(tx: Tx, conversation: Conversation, senderId: string): Promise<{ isRequest: boolean }> {
  if (conversation.declinedAt) throw new ForbiddenError('FORBIDDEN', NOT_ACCEPTING);
  if (conversation.acceptedAt) return { isRequest: false };
  if (conversation.startedById !== senderId) {
    await tx.conversation.update({ where: { id: conversation.id }, data: { acceptedAt: new Date() } });
    return { isRequest: false };
  }
  const recipient = await tx.builderProfile.findUnique({ where: { userId: otherSide(conversation, senderId) }, select: { allowBuilderMessages: true } });
  if (!recipient?.allowBuilderMessages) throw new ForbiddenError('FORBIDDEN', NOT_ACCEPTING);
  if (await tx.conversationMessage.count({ where: { conversationId: conversation.id, senderId } }) > 0) throw new ConflictError('REQUEST_PENDING');
  return { isRequest: true };
}

const usernameParam = z.object({ username: z.string().min(1).max(60) });
const conversationParam = z.object({ conversationId: z.string().guid() });

export function createDirectMessageRoutes() {
  const router = Router();

  /** Opens (or finds) the chat with another builder. Messages are sent with the usual message route. */
  router.post('/builders/:username/conversation', requireAuth, requirePlatformRole('BUILDER'), validate({ params: usernameParam }), async (req, res) => {
    const me = req.auth!.userId;
    const target = await prisma.builderProfile.findFirst({ where: { username: String(req.params.username), user: visibleBuilder }, select: { userId: true, allowBuilderMessages: true } });
    if (!target) throw new NotFoundError('PROFILE_NOT_FOUND');
    if (target.userId === me) throw new ForbiddenError('CANNOT_MESSAGE_SELF');
    const pair = directPair(me, target.userId);
    const result = await prisma.$transaction(async tx => {
      const existing = await tx.conversation.findUnique({ where: { builderId_peerId: pair } });
      if (existing) {
        // They asked me first: reaching out to them accepts it, even after I had deleted it.
        if (existing.startedById !== me && !existing.acceptedAt) return tx.conversation.update({ where: { id: existing.id }, data: { acceptedAt: new Date(), declinedAt: null } });
        if (existing.declinedAt) throw new ForbiddenError('FORBIDDEN', NOT_ACCEPTING);
        return existing;
      }
      if (!target.allowBuilderMessages) throw new ForbiddenError('FORBIDDEN', NOT_ACCEPTING);
      const today = await tx.conversation.count({ where: { kind: 'DIRECT', startedById: me, createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
      if (today >= REQUESTS_PER_DAY) throw new RateLimitError('RATE_LIMITED', { message: `You can start ${REQUESTS_PER_DAY} new conversations a day. Try again tomorrow.` });
      return tx.conversation.create({ data: { kind: 'DIRECT', ...pair, startedById: me } });
    });
    res.json(ok(result));
  });

  async function pendingFor(conversationId: string, me: string) {
    const item = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!item || item.kind !== 'DIRECT' || (item.builderId !== me && item.peerId !== me)) throw new NotFoundError('NOT_FOUND');
    // Only the builder who received the request can answer it.
    if (item.startedById === me) throw new ForbiddenError('FORBIDDEN');
    return item;
  }

  router.post('/conversations/:conversationId/accept', requireAuth, requirePlatformRole('BUILDER'), validate({ params: conversationParam }), async (req, res) => {
    const item = await pendingFor(String(req.params.conversationId), req.auth!.userId);
    res.json(ok(item.acceptedAt ? item : await prisma.conversation.update({ where: { id: item.id }, data: { acceptedAt: new Date(), declinedAt: null } })));
  });

  router.post('/conversations/:conversationId/decline', requireAuth, requirePlatformRole('BUILDER'), validate({ params: conversationParam }), async (req, res) => {
    const item = await pendingFor(String(req.params.conversationId), req.auth!.userId);
    if (item.acceptedAt) throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'This conversation was already accepted.' });
    res.json(ok(await prisma.conversation.update({ where: { id: item.id }, data: { declinedAt: new Date() } })));
  });

  return router;
}
