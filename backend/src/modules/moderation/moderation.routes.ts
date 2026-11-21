import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { ConflictError, NotFoundError, RateLimitError, ValidationError } from '@/lib/errors.js';
import { hasCompanyRole } from '@/lib/policy.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { CHALLENGE_VISIBLE_STATUSES } from '@/modules/workspace/workspace.policy.js';

const REPORTS_PER_HOUR = 10;

const reportBody = z.object({
  targetType: z.enum(['PROOF', 'CHALLENGE', 'MESSAGE']),
  targetId: z.string().guid(),
  reason: z.enum(['SPAM', 'COPIED_WORK', 'INAPPROPRIATE', 'MISLEADING', 'HARASSMENT', 'OTHER']),
  details: z.string().trim().max(1000).optional(),
}).strict();

const listQuery = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED', 'ALL']).default('OPEN'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().guid().optional(),
});

const resolveBody = z.object({ action: z.enum(['DISMISS', 'REMOVE_CONTENT']), note: z.string().trim().max(1000).optional() }).strict();

/**
 * Reports from signed-in users, and the internal admin tools that act on them.
 * Reporters can only report what they could legitimately see and never their own content,
 * so a report never reveals that hidden content exists.
 */
export function createModerationRoutes() {
  const router = Router();

  router.post('/reports', requireAuth, validate({ body: reportBody }), async (req, res) => {
    const input = reportBody.parse(req.body), actor = req.auth!;
    if (await prisma.report.count({ where: { reporterId: actor.userId, createdAt: { gt: new Date(Date.now() - 3600_000) } } }) >= REPORTS_PER_HOUR) throw new RateLimitError('RATE_LIMITED');

    if (input.targetType === 'PROOF') {
      const proof = await prisma.proof.findFirst({ where: { id: input.targetId, status: { in: ['PUBLISHED', 'FEATURED'] }, visibility: { in: ['PUBLIC', 'UNLISTED'] }, archivedAt: null }, select: { ownerId: true } });
      if (!proof) throw new NotFoundError('NOT_FOUND');
      if (proof.ownerId === actor.userId) throw new ValidationError('VALIDATION_FAILED', { message: 'You cannot report your own work.' });
    } else if (input.targetType === 'CHALLENGE') {
      const challenge = await prisma.companyChallenge.findFirst({ where: { id: input.targetId, visibility: 'PUBLIC', status: { in: CHALLENGE_VISIBLE_STATUSES } }, select: { companyId: true } });
      if (!challenge) throw new NotFoundError('NOT_FOUND');
      if (hasCompanyRole(actor, challenge.companyId, 'VIEWER')) throw new ValidationError('VALIDATION_FAILED', { message: 'You cannot report your own company\'s challenge.' });
    } else {
      const message = await prisma.conversationMessage.findUnique({ where: { id: input.targetId }, select: { senderId: true, conversation: { select: { builderId: true, companyId: true } } } });
      const mayRead = message && (message.conversation.builderId === actor.userId || hasCompanyRole(actor, message.conversation.companyId, 'RECRUITER'));
      if (!message || !mayRead) throw new NotFoundError('NOT_FOUND');
      if (message.senderId === actor.userId) throw new ValidationError('VALIDATION_FAILED', { message: 'You cannot report your own message.' });
    }

    const report = await prisma.report.upsert({
      where: { reporterId_targetType_targetId: { reporterId: actor.userId, targetType: input.targetType, targetId: input.targetId } },
      create: { reporterId: actor.userId, targetType: input.targetType, targetId: input.targetId, reason: input.reason, details: input.details ?? null },
      update: {},
    });
    res.status(201).json(ok({ id: report.id, status: report.status }));
  });

  router.get('/admin/reports', requireAuth, requirePlatformRole('ADMIN'), async (req, res) => {
    const q = listQuery.parse(req.query);
    const rows = await prisma.report.findMany({
      where: q.status === 'ALL' ? {} : { status: q.status },
      include: { reporter: { select: { id: true, displayName: true, email: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const items = rows.slice(0, q.limit);
    const ids = (type: string) => items.filter(r => r.targetType === type).map(r => r.targetId);
    const [proofs, challenges, messages] = await Promise.all([
      prisma.proof.findMany({ where: { id: { in: ids('PROOF') } }, select: { id: true, title: true, slug: true, ownerId: true, status: true } }),
      prisma.companyChallenge.findMany({ where: { id: { in: ids('CHALLENGE') } }, select: { id: true, title: true, companyId: true, status: true } }),
      prisma.conversationMessage.findMany({ where: { id: { in: ids('MESSAGE') } }, select: { id: true, text: true, senderId: true, conversationId: true } }),
    ]);
    const targets = new Map<string, unknown>([
      ...proofs.map(p => [p.id, p] as const),
      ...challenges.map(c => [c.id, c] as const),
      ...messages.map(m => [m.id, { ...m, text: m.text.slice(0, 300) }] as const),
    ]);
    res.json(okList(items.map(r => ({ ...r, target: targets.get(r.targetId) ?? null })), { nextCursor: rows.length > q.limit ? items.at(-1)!.id : null, hasMore: rows.length > q.limit }));
  });

  router.post('/admin/reports/:reportId/resolve', requireAuth, requirePlatformRole('ADMIN'), validate({ body: resolveBody }), async (req, res) => {
    const input = resolveBody.parse(req.body), reportId = z.string().guid().parse(req.params.reportId), adminId = req.auth!.userId;
    const result = await prisma.$transaction(async tx => {
      const report = await tx.report.findUnique({ where: { id: reportId } });
      if (!report) throw new NotFoundError('NOT_FOUND');
      if (report.status !== 'OPEN') throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'This report has already been handled.' });
      if (input.action === 'REMOVE_CONTENT') {
        const now = new Date();
        if (report.targetType === 'PROOF') await tx.proof.updateMany({ where: { id: report.targetId }, data: { status: 'ARCHIVED', archivedAt: now } });
        else if (report.targetType === 'CHALLENGE') await tx.companyChallenge.updateMany({ where: { id: report.targetId }, data: { status: 'ARCHIVED' } });
        else await tx.conversationMessage.deleteMany({ where: { id: report.targetId } });
      }
      const status = input.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED';
      const handled = { status, resolution: input.note ?? null, resolvedById: adminId, resolvedAt: new Date() } as const;
      // Every other open report about the same item is closed with it.
      await tx.report.updateMany({ where: { targetType: report.targetType, targetId: report.targetId, status: 'OPEN' }, data: handled });
      await tx.auditLog.create({ data: { actorId: adminId, action: 'report.' + input.action.toLowerCase(), entityType: 'Report', entityId: report.id, metadata: { targetType: report.targetType, targetId: report.targetId, note: input.note ?? null } } });
      return tx.report.findUniqueOrThrow({ where: { id: report.id } });
    });
    res.json(ok(result));
  });

  return router;
}
