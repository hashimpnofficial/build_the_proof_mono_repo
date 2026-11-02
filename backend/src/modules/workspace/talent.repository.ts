import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ValidationError } from '@/lib/errors.js';

export interface TalentQuery {
  q: string; skill: string; category: string; role: string; location: string;
  minYears: number; sort: 'relevance' | 'publishedAt' | 'views' | 'savedAt'; saved: 'true' | 'false';
  profileType?: '' | 'STUDENT' | 'EXPERIENCED'; education?: string; availability?: '' | 'OPEN_TO_WORK' | 'OPEN_TO_OFFERS' | 'NOT_AVAILABLE'; maxRate?: number;
  limit: number; cursor?: string | undefined;
}
type Candidate = { id: string; eligible: boolean; proofCount: number; years: number };

export async function talentPage(companyId: string, q: TalentQuery) {
  const hasFilters = Boolean(q.q || q.skill || q.category || q.role || q.location || q.minYears || q.profileType || q.education || q.availability || q.maxRate);
  const ordering = q.sort === 'relevance' ? Prisma.sql`relevance DESC, "publishedAt" DESC NULLS LAST` : q.sort === 'views' ? Prisma.sql`views DESC` : q.sort === 'savedAt' ? Prisma.sql`"savedAt" DESC NULLS LAST` : Prisma.sql`"publishedAt" DESC NULLS LAST`;
  const eligible = Prisma.sql`u.status = 'ACTIVE' AND u.role = 'BUILDER' AND bp.visibility IN ('PUBLIC','COMPANY_ONLY') AND ps.count > 0`;
  const cte = Prisma.sql`
    WITH proof_stats AS (
      SELECT p."ownerId", COUNT(*)::int AS count, MAX(p."publishedAt") AS published,
        ${q.sort === 'views' ? Prisma.sql`COALESCE(SUM(pm.views),0)` : Prisma.sql`0::bigint`} AS views,
        ${q.q ? Prisma.sql`BOOL_OR(p.title ILIKE ${'%' + q.q + '%'} OR matched_skill."proofId" IS NOT NULL)` : Prisma.sql`false`} AS "matchesSearch"
      FROM proofs p ${q.sort === 'views' ? Prisma.sql`LEFT JOIN proof_metrics pm ON pm."proofId" = p.id` : Prisma.empty}
      ${q.q ? Prisma.sql`LEFT JOIN (SELECT DISTINCT ps."proofId" FROM proof_skills ps JOIN skills sk ON sk.id=ps."skillId" WHERE sk.name ILIKE ${'%' + q.q + '%'}) matched_skill ON matched_skill."proofId"=p.id` : Prisma.empty}
      WHERE p.status IN ('PUBLISHED','FEATURED') AND p.visibility = 'PUBLIC' AND p."archivedAt" IS NULL
      GROUP BY p."ownerId"
    ), merged_experience AS (
      SELECT "profileId", range_agg(tsrange("startDate", LEAST(COALESCE("endDate",localtimestamp),localtimestamp),'[)')) AS periods
      FROM experience_entries WHERE "startDate" < LEAST(COALESCE("endDate",localtimestamp),localtimestamp)
      GROUP BY "profileId"
    ), years AS (
      SELECT "profileId", FLOOR(SUM(EXTRACT(EPOCH FROM upper(period)-lower(period))) / 31557600)::int AS value
      FROM merged_experience CROSS JOIN LATERAL unnest(periods) AS period GROUP BY "profileId"
    ), candidates AS (
      SELECT u.id, COALESCE((${eligible}),false) AS eligible, COALESCE(ps.count,0)::int AS "proofCount",
        COALESCE(y.value,0)::int AS years,
        /* Most relevant: a search hit counts most, then breadth of published work, then experience (each capped). */
        ((CASE WHEN COALESCE(ps."matchesSearch",false) THEN 10 ELSE 0 END) + LEAST(COALESCE(ps.count,0),10) + LEAST(COALESCE(y.value,0),10))::int AS relevance,
        ps.published AS "publishedAt", COALESCE(ps.views,0) AS views, st."createdAt" AS "savedAt"
      FROM users u LEFT JOIN builder_profiles bp ON bp."userId" = u.id
      LEFT JOIN proof_stats ps ON ps."ownerId" = u.id LEFT JOIN years y ON y."profileId" = bp.id
      LEFT JOIN saved_talent st ON st."builderId" = u.id AND st."companyId" = ${companyId}
      WHERE ${q.saved === 'true' && !hasFilters ? Prisma.sql`st.id IS NOT NULL` : eligible}
        ${q.saved === 'true' ? Prisma.sql`AND st.id IS NOT NULL` : Prisma.empty}
        ${q.q ? Prisma.sql`AND (u."displayName" ILIKE ${'%' + q.q + '%'} OR bp.headline ILIKE ${'%' + q.q + '%'} OR ps."matchesSearch")` : Prisma.empty}
        ${q.skill ? Prisma.sql`AND EXISTS (SELECT 1 FROM builder_skills bs JOIN skills s ON s.id=bs."skillId" WHERE bs."profileId"=bp.id AND s.slug=${q.skill})` : Prisma.empty}
        ${q.category ? Prisma.sql`AND EXISTS (SELECT 1 FROM proofs p JOIN skill_categories c ON c.id=p."skillCategoryId" WHERE p."ownerId"=u.id AND p.status IN ('PUBLISHED','FEATURED') AND p.visibility='PUBLIC' AND p."archivedAt" IS NULL AND c.slug=${q.category})` : Prisma.empty}
        ${q.role ? Prisma.sql`AND bp.headline ILIKE ${'%' + q.role + '%'}` : Prisma.empty}
        ${q.location ? Prisma.sql`AND bp.location ILIKE ${'%' + q.location + '%'}` : Prisma.empty}
        ${q.profileType ? Prisma.sql`AND bp."builderType" = ${q.profileType}::"BuilderType"` : Prisma.empty}
        ${q.availability ? Prisma.sql`AND bp.availability = ${q.availability}::"AvailabilityStatus"` : Prisma.empty}
        ${q.maxRate ? Prisma.sql`AND bp."hourlyRate" IS NOT NULL AND bp."hourlyRate" <= ${q.maxRate}` : Prisma.empty}
        ${q.education ? Prisma.sql`AND EXISTS (SELECT 1 FROM education_entries ee WHERE ee."profileId" = bp.id AND (ee.institution ILIKE ${'%' + q.education + '%'} OR ee.degree ILIKE ${'%' + q.education + '%'} OR ee.field ILIKE ${'%' + q.education + '%'}))` : Prisma.empty}
        AND COALESCE(y.value,0) >= ${q.minYears}
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY eligible DESC, ${ordering}, id DESC) AS rownum FROM candidates
    )`;
  const [result] = await prisma.$queryRaw<{rows: Candidate[]; total: number; cursorValid: boolean}[]>(Prisma.sql`${cte},
    selected AS (SELECT id, eligible, "proofCount", years, rownum FROM ranked
      WHERE rownum > ${q.cursor ? Prisma.sql`(SELECT rownum FROM ranked WHERE id=${q.cursor})` : Prisma.sql`0`}
      ORDER BY rownum LIMIT ${q.limit + 1})
    SELECT COALESCE((SELECT jsonb_agg(to_jsonb(selected) ORDER BY rownum) FROM selected), '[]'::jsonb) AS rows,
      (SELECT COUNT(*)::int FROM candidates) AS total,
      ${q.cursor ? Prisma.sql`EXISTS (SELECT 1 FROM ranked WHERE id=${q.cursor})` : Prisma.sql`true`} AS "cursorValid"`);
  if (!result?.cursorValid) throw new ValidationError('INVALID_CURSOR');
  return {rows: result.rows.slice(0, q.limit), total: result.total, hasMore: result.rows.length > q.limit};
}
