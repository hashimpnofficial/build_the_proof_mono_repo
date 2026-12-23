import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ValidationError } from '@/lib/errors.js';

export const talentProofsQuery = z.object({
  q: z.string().trim().max(100).default(''), category: z.string().max(80).default(''), skill: z.string().max(80).default(''),
  role: z.string().trim().max(100).default(''), location: z.string().trim().max(100).default(''),
  availability: z.enum(['OPEN_TO_WORK', 'OPEN_TO_OFFERS', 'NOT_AVAILABLE']).or(z.literal('')).default(''),
  sort: z.enum(['publishedAt', 'views']).default('publishedAt'),
  limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().guid().optional(),
});
export type TalentProofsQuery = z.infer<typeof talentProofsQuery>;

const PROOF_INCLUDE = {
  files: { include: { object: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, owner: { include: { builderProfile: true } },
  skillCategory: true, skills: { include: { skill: true } }, metric: true,
} satisfies Prisma.ProofInclude;

/** Published work a company may discover: the public list plus builders who are visible to companies only. */
export async function talentProofsPage(q: TalentProofsQuery) {
  const like = (value: string) => '%' + value + '%';
  // Work nobody has viewed has no metrics row, so it counts as zero and comes last.
  const order = q.sort === 'views' ? Prisma.sql`COALESCE(pm.views,0) DESC, p."publishedAt" DESC NULLS LAST` : Prisma.sql`p."publishedAt" DESC NULLS LAST`;
  const [result] = await prisma.$queryRaw<{ ids: string[]; total: number; cursorValid: boolean }[]>(Prisma.sql`
    WITH ranked AS (
      SELECT p.id, ROW_NUMBER() OVER (ORDER BY ${order}, p.id DESC) AS rownum
      FROM proofs p
      JOIN users u ON u.id = p."ownerId" AND u.status = 'ACTIVE' AND u.role = 'BUILDER'
      JOIN builder_profiles bp ON bp."userId" = u.id AND bp.visibility IN ('PUBLIC','COMPANY_ONLY')
      LEFT JOIN proof_metrics pm ON pm."proofId" = p.id
      WHERE p.status IN ('PUBLISHED','FEATURED') AND p.visibility = 'PUBLIC' AND p."archivedAt" IS NULL
        ${q.q ? Prisma.sql`AND (p.title ILIKE ${like(q.q)} OR p.summary ILIKE ${like(q.q)} OR u."displayName" ILIKE ${like(q.q)} OR bp.headline ILIKE ${like(q.q)}
          OR EXISTS (SELECT 1 FROM proof_skills ps JOIN skills s ON s.id = ps."skillId" WHERE ps."proofId" = p.id AND s.name ILIKE ${like(q.q)}))` : Prisma.empty}
        ${q.category ? Prisma.sql`AND EXISTS (SELECT 1 FROM skill_categories c WHERE c.id = p."skillCategoryId" AND c.slug = ${q.category})` : Prisma.empty}
        ${q.skill ? Prisma.sql`AND EXISTS (SELECT 1 FROM proof_skills ps JOIN skills s ON s.id = ps."skillId" WHERE ps."proofId" = p.id AND s.slug = ${q.skill})` : Prisma.empty}
        ${q.role ? Prisma.sql`AND (bp.headline ILIKE ${like(q.role)} OR p."roleTitle" ILIKE ${like(q.role)})` : Prisma.empty}
        ${q.location ? Prisma.sql`AND bp.location ILIKE ${like(q.location)}` : Prisma.empty}
        ${q.availability ? Prisma.sql`AND bp.availability = ${q.availability}::"AvailabilityStatus"` : Prisma.empty}
    ), selected AS (
      SELECT id, rownum FROM ranked WHERE rownum > ${q.cursor ? Prisma.sql`(SELECT rownum FROM ranked WHERE id = ${q.cursor})` : Prisma.sql`0`}
      ORDER BY rownum LIMIT ${q.limit + 1}
    )
    SELECT ARRAY(SELECT id FROM selected ORDER BY rownum) AS ids, (SELECT COUNT(*)::int FROM ranked) AS total,
      ${q.cursor ? Prisma.sql`EXISTS (SELECT 1 FROM ranked WHERE id = ${q.cursor})` : Prisma.sql`true`} AS "cursorValid"`);
  if (!result?.cursorValid) throw new ValidationError('INVALID_CURSOR');
  const ids = result.ids.slice(0, q.limit), hasMore = result.ids.length > q.limit;
  const found = new Map((await prisma.proof.findMany({ where: { id: { in: ids } }, include: PROOF_INCLUDE })).map(proof => [proof.id, proof]));
  return { proofs: ids.flatMap(id => found.get(id) ?? []), total: result.total, hasMore, nextCursor: hasMore ? ids.at(-1)! : null };
}
