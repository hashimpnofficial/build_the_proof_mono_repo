import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import type { MediaResolver } from '@/lib/media.js';
import { notify } from '@/modules/workspace/workspace.notifications.js';

/** Builders anyone can see, and so the only ones that can be followed or listed. */
const visibleBuilder = { status: 'ACTIVE', role: 'BUILDER', builderProfile: { visibility: 'PUBLIC' } } satisfies Prisma.UserWhereInput;

const usernameParam = z.object({ username: z.string().min(1).max(60) });
const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(24),
  cursor: z.string().max(500).optional(),
}).strict();
const cursorShape = z.object({ date: z.string().datetime(), id: z.string().guid() });

/** How many follow a builder, and whether the viewer (if signed in) is one of them. */
export async function followState(builderId: string, viewerId?: string | null) {
  const [followers, mine] = await Promise.all([
    prisma.builderFollow.count({ where: { builderId, follower: { status: 'ACTIVE' } } }),
    viewerId && viewerId !== builderId
      ? prisma.builderFollow.findUnique({ where: { builderId_followerId: { builderId, followerId: viewerId } }, select: { id: true } })
      : null,
  ]);
  return { followers, followed: Boolean(mine) };
}

export function createBuilderFollowRoutes(resolve: MediaResolver) {
  const router = Router();

  async function target(username: string) {
    const profile = await prisma.builderProfile.findFirst({ where: { username, user: visibleBuilder }, select: { userId: true } });
    if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');
    return profile.userId;
  }

  router.put('/builders/:username/follow', requireAuth, requirePlatformRole('BUILDER'), validate({ params: usernameParam }), async (req, res) => {
    const followerId = req.auth!.userId, builderId = await target(String(req.params.username));
    if (builderId === followerId) throw new ForbiddenError('CANNOT_FOLLOW_SELF');
    await prisma.$transaction(async tx => {
      const existing = await tx.builderFollow.findUnique({ where: { builderId_followerId: { builderId, followerId } }, select: { id: true } });
      if (existing) return;
      await tx.builderFollow.create({ data: { builderId, followerId } });
      const follower = await tx.user.findUnique({ where: { id: followerId }, select: { displayName: true, builderProfile: { select: { username: true } } } });
      const href = follower?.builderProfile?.username ? '/user/builders/' + encodeURIComponent(follower.builderProfile.username) : '/user/profile';
      // One notice per pair, however often someone follows and unfollows.
      await notify(tx, [builderId], 'followers', `${follower?.displayName ?? 'A builder'} followed you`, href, null, { dedupeKey: `follow:${followerId}:${builderId}` });
    });
    res.json(ok(await followState(builderId, followerId)));
  });

  router.delete('/builders/:username/follow', requireAuth, requirePlatformRole('BUILDER'), validate({ params: usernameParam }), async (req, res) => {
    const followerId = req.auth!.userId, builderId = await target(String(req.params.username));
    await prisma.builderFollow.deleteMany({ where: { builderId, followerId } });
    res.json(ok(await followState(builderId, followerId)));
  });

  /** The builders I follow, newest first. Hidden or closed accounts drop out. */
  router.get('/me/following', requireAuth, requirePlatformRole('BUILDER'), validate({ query: listQuery }), async (req, res) => {
    const input = listQuery.parse(req.query);
    let cursor: z.infer<typeof cursorShape> | undefined;
    if (input.cursor) {
      try { cursor = cursorShape.parse(JSON.parse(Buffer.from(input.cursor, 'base64url').toString())); }
      catch { throw new ValidationError('INVALID_CURSOR'); }
    }
    const rows = await prisma.builderFollow.findMany({
      where: {
        followerId: req.auth!.userId, builder: visibleBuilder,
        ...(cursor ? { OR: [{ createdAt: { lt: new Date(cursor.date) } }, { createdAt: new Date(cursor.date), id: { lt: cursor.id } }] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: input.limit + 1,
      select: { id: true, createdAt: true, builder: { select: { displayName: true, builderProfile: { select: { username: true, headline: true, avatarObjectId: true } } } } },
    });
    const hasMore = rows.length > input.limit, shown = rows.slice(0, input.limit), last = shown.at(-1);
    const items = await Promise.all(shown.map(async row => ({
      username: row.builder.builderProfile!.username,
      displayName: row.builder.displayName,
      headline: row.builder.builderProfile!.headline,
      avatarUrl: row.builder.builderProfile!.avatarObjectId ? await resolve(row.builder.builderProfile!.avatarObjectId) : null,
      followedAt: row.createdAt.toISOString(),
    })));
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({ date: last.createdAt.toISOString(), id: last.id })).toString('base64url') : null;
    res.json(okList(items, { nextCursor, hasMore }));
  });

  return router;
}
