import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ok } from '@/lib/response.js';
import { NotFoundError, ForbiddenError, ValidationError } from '@/lib/errors.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { proofPicture } from '@/lib/content-blocks.js';
import { websiteCard } from '@/lib/website.js';
import type { MediaResolver } from '@/lib/media.js';
import { saveProof, unsaveProof } from '@/modules/proof/proof-public.service.js';

const kind = z.enum(['proof', 'opportunity', 'challenge']);
type Kind = z.infer<typeof kind>;
const params = z.object({ type: kind, id: z.string().guid() });
const query = z.object({
  type: kind.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
}).strict();
const cursorShape = z.object({ date: z.string().datetime(), type: kind, id: z.string().guid() });

const company = { isSuspended: false };
const OPEN_CHALLENGES = ['UPCOMING', 'LIVE', 'SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED'] as const;
const visibleProof = {
  visibility: 'PUBLIC', status: { in: ['PUBLISHED', 'FEATURED'] }, archivedAt: null,
  owner: { status: 'ACTIVE', builderProfile: { visibility: 'PUBLIC' } },
} satisfies Prisma.ProofWhereInput;
const visibleOpportunity = { status: 'PUBLISHED', company } satisfies Prisma.OpportunityWhereInput;
const visibleChallenge = { status: { in: [...OPEN_CHALLENGES] }, company } satisfies Prisma.CompanyChallengeWhereInput;

type Details =
  | { views: number; saves: number; createdAt: string }
  | { type: string; workMode: string; location: { city: string; region: string | null; country: string } | null; headcount: number; applicationDeadline: string | null }
  | { startsAt: string | null; deadline: string | null; participantCount: number; coverUrl: string | null };
type Item = { type: Kind; id: string; title: string; description: string | null; author: string; href: string; imageUrl: string | null; savedAt: string; skills: string[]; status: string; details: Details };

export function createBookmarkRoutes(resolve: MediaResolver) {
  const router = Router();
  const url = async (objectId: string | null | undefined) => (objectId ? await resolve(objectId) : null);
  router.use('/bookmarks', requireAuth, requirePlatformRole('BUILDER'));

  router.get('/bookmarks', validate({ query }), async (req, res) => {
    const input = query.parse(req.query), userId = req.auth!.userId;
    const oldest = input.sort === 'oldest', dir = oldest ? 'asc' as const : 'desc' as const;
    let cursor: z.infer<typeof cursorShape> | undefined;
    if (input.cursor) {
      try { cursor = cursorShape.parse(JSON.parse(Buffer.from(input.cursor, 'base64url').toString())); }
      catch { throw new ValidationError('INVALID_CURSOR'); }
    }
    // Rows strictly after the cursor in (savedAt, type, id) order, in whichever direction the list runs.
    const seek = (type: Kind, field: string) => {
      if (!cursor) return {};
      const after = oldest ? 'gt' : 'lt', at = new Date(cursor.date);
      const typeAfter = oldest ? type > cursor.type : type < cursor.type;
      return { OR: [
        { createdAt: { [after]: at } },
        ...(typeAfter ? [{ createdAt: at }] : type === cursor.type ? [{ createdAt: at, [field]: { [after]: cursor.id } }] : []),
      ] };
    };
    const title = input.q ? { title: { contains: input.q, mode: 'insensitive' as const } } : {};
    // One definition per type, shared by the list and its count, so tab numbers always match what is listed.
    const proofWhere: Prisma.ProofSaveWhereInput = { userId, proof: { ...visibleProof, ...title } };
    const opportunityWhere: Prisma.OpportunitySaveWhereInput = { userId, opportunity: { ...visibleOpportunity, ...title } };
    const challengeWhere: Prisma.ChallengeSaveWhereInput = { userId, challenge: { ...visibleChallenge, ...title } };
    // Challenges are not in the menu for now, so they are listed only when asked for by name.
    const wants = (type: Kind) => (input.type ? input.type === type : type !== 'challenge');
    const take = input.limit + 1;

    const [proofs, opportunities, challenges, proof, opportunity] = await Promise.all([
      wants('proof') ? prisma.proofSave.findMany({ where: { ...proofWhere, ...seek('proof', 'proofId') }, include: { proof: { include: { owner: true, files: { include: { object: true } }, metric: true, skills: { include: { skill: true } } } } }, orderBy: [{ createdAt: dir }, { proofId: dir }], take }) : [],
      wants('opportunity') ? prisma.opportunitySave.findMany({ where: { ...opportunityWhere, ...seek('opportunity', 'opportunityId') }, include: { opportunity: { include: { company: true, office: true, skills: { include: { skill: true } } } } }, orderBy: [{ createdAt: dir }, { opportunityId: dir }], take }) : [],
      wants('challenge') ? prisma.challengeSave.findMany({ where: { ...challengeWhere, ...seek('challenge', 'challengeId') }, include: { challenge: { include: { company: true, _count: { select: { participants: true } } } } }, orderBy: [{ createdAt: dir }, { challengeId: dir }], take }) : [],
      prisma.proofSave.count({ where: proofWhere }),
      prisma.opportunitySave.count({ where: opportunityWhere }),
    ]);

    const rows: Item[] = await Promise.all([
      ...proofs.map(async ({ proof: p, createdAt }): Promise<Item> => ({
        type: 'proof', id: p.id, title: p.title, description: p.summary, author: p.owner.displayName, href: '/proofs/' + p.slug,
        imageUrl: await resolve.fromObject?.(proofPicture(p)) ?? await websiteCard(p.contentBlocks, resolve.website), savedAt: createdAt.toISOString(), skills: p.skills.map(s => s.skill.name), status: p.status,
        details: { views: p.metric?.views ?? 0, saves: p.metric?.bookmarks ?? 0, createdAt: p.createdAt.toISOString() },
      })),
      ...opportunities.map(async ({ opportunity: o, createdAt }): Promise<Item> => ({
        type: 'opportunity', id: o.id, title: o.title, description: o.description, author: o.company.displayName, href: '/opportunities/' + o.company.slug + '/' + o.slug,
        imageUrl: await url(o.company.logoObjectId), savedAt: createdAt.toISOString(), skills: o.skills.map(s => s.skill.name), status: o.status,
        details: { type: o.type, workMode: o.workMode, location: o.office ? { city: o.office.city, region: o.office.region, country: o.office.country } : null, headcount: o.headcount, applicationDeadline: o.applicationDeadline?.toISOString() ?? null },
      })),
      ...challenges.map(async ({ challenge: c, createdAt }): Promise<Item> => ({
        type: 'challenge', id: c.id, title: c.title, description: null, author: c.company.displayName, href: '/challenges/' + c.id,
        imageUrl: await url(c.company.logoObjectId), savedAt: createdAt.toISOString(), skills: [], status: c.status,
        details: { startsAt: c.startsAt?.toISOString() ?? null, deadline: c.deadline?.toISOString() ?? null, participantCount: c._count.participants, coverUrl: await url(c.coverObjectId) },
      })),
    ]);
    rows.sort((a, b) => (b.savedAt.localeCompare(a.savedAt) || b.type.localeCompare(a.type) || b.id.localeCompare(a.id)) * (oldest ? -1 : 1));

    const hasMore = rows.length > input.limit, items = rows.slice(0, input.limit), last = items.at(-1);
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({ date: last.savedAt, type: last.type, id: last.id })).toString('base64url') : null;
    res.json({ data: items, meta: { hasMore, nextCursor, counts: { proof, opportunity } } });
  });

  router.put('/bookmarks/:type/:id', validate({ params }), async (req, res) => {
    const { type, id } = params.parse(req.params), userId = req.auth!.userId;
    if (type === 'proof') await saveProof(req.auth!, id);
    else if (type === 'opportunity') {
      if (!await prisma.opportunity.findFirst({ where: { id, ...visibleOpportunity } })) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      await prisma.opportunitySave.createMany({ data: { userId, opportunityId: id }, skipDuplicates: true });
    } else {
      if (!await prisma.companyChallenge.findFirst({ where: { id, ...visibleChallenge } })) throw new NotFoundError('NOT_FOUND');
      await prisma.challengeSave.createMany({ data: { userId, challengeId: id }, skipDuplicates: true });
    }
    res.json(ok({ saved: true }));
  });
  router.delete('/bookmarks/:type/:id', validate({ params }), async (req, res) => {
    const { type, id } = params.parse(req.params), userId = req.auth!.userId;
    if (!userId) throw new ForbiddenError('UNAUTHENTICATED');
    if (type === 'proof') await unsaveProof(req.auth!, id);
    else if (type === 'opportunity') await prisma.opportunitySave.deleteMany({ where: { userId, opportunityId: id } });
    else await prisma.challengeSave.deleteMany({ where: { userId, challengeId: id } });
    res.json(ok({ saved: false }));
  });
  return router;
}
