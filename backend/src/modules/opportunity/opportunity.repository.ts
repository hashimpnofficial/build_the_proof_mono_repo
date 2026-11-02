import type {
  CompensationPeriod,
  ExperienceLevel,
  Opportunity,
  OpportunityStatus,
  OpportunityType,
  Prisma,
  PrismaClient,
  WorkMode,
} from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const OPPORTUNITY_INCLUDE = {
  office: { select: { id: true, label: true, city: true, country: true } },
  skills: { include: { skill: { select: { id: true, slug: true, name: true } } } },
  hiringManager: { select: { id: true, displayName: true } },
} satisfies Prisma.OpportunityInclude;

export type OpportunityWithRelations = Prisma.OpportunityGetPayload<{ include: typeof OPPORTUNITY_INCLUDE }>;

export interface SkillAssignment {
  skillId: string;
  isRequired: boolean;
}

export interface CreateOpportunityData {
  companyId: string;
  slug: string;
  title: string;
  description?: string;
  responsibilities?: string;
  requirements?: string;
  type: OpportunityType;
  workMode: WorkMode;
  experienceLevel: ExperienceLevel;
  officeId?: string;
  locationText?: string;
  compensationMin?: number;
  compensationMax?: number;
  compensationCurrency?: string;
  compensationPeriod?: CompensationPeriod;
  headcount: number;
  applicationDeadline?: Date;
  hiringManagerId?: string;
  skillCategoryId?: string;
  educationRequirement?: string;
  skills?: SkillAssignment[];
}

export function create(data: CreateOpportunityData, tx: Tx = prisma): Promise<OpportunityWithRelations> {
  const { skills, ...fields } = data;
  return tx.opportunity.create({
    data: {
      ...fields,
      ...(skills && skills.length > 0
        ? { skills: { create: skills.map((s) => ({ skillId: s.skillId, isRequired: s.isRequired })) } }
        : {}),
    },
    include: OPPORTUNITY_INCLUDE,
  });
}

export function findById(id: string, tx: Tx = prisma): Promise<Opportunity | null> {
  return tx.opportunity.findUnique({ where: { id } });
}

export function findByIdWithRelations(id: string, tx: Tx = prisma): Promise<OpportunityWithRelations | null> {
  return tx.opportunity.findUnique({ where: { id }, include: OPPORTUNITY_INCLUDE });
}

export interface ListOpportunitiesParams {
  companyId: string;
  status?: OpportunityStatus[];
  type?: OpportunityType[];
  workMode?: WorkMode;
  experienceLevel?: ExperienceLevel[];
  officeId?: string;
  hiringManagerId?: string;
  skillId?: string[];
  q?: string;
  cursor?: { sortValue: string; id: string };
  sort: 'createdAt' | 'publishedAt' | 'title' | 'applicationCount';
  limit: number;
}

// applicationCount has no real column yet (Application doesn't exist until 120)
// — sorting by it falls back to createdAt+id, since every value is currently 0
// and any consistent order is equally "correct" until there's real data to sort.
function orderAndCursor(
  sort: ListOpportunitiesParams['sort'],
  cursor: ListOpportunitiesParams['cursor'],
): { orderBy: Prisma.OpportunityOrderByWithRelationInput[]; where: Prisma.OpportunityWhereInput } {
  if (sort === 'title') {
    const orderBy = [{ title: 'asc' as const }, { id: 'asc' as const }];
    if (!cursor) return { orderBy, where: {} };
    return {
      orderBy,
      where: {
        OR: [{ title: { gt: cursor.sortValue } }, { title: cursor.sortValue, id: { gt: cursor.id } }],
      },
    };
  }

  const column = sort === 'publishedAt' ? 'publishedAt' : 'createdAt';
  const orderBy = [{ [column]: 'desc' as const }, { id: 'desc' as const }];
  if (!cursor) return { orderBy, where: {} };
  const date = new Date(cursor.sortValue);
  return {
    orderBy,
    where: {
      OR: [{ [column]: { lt: date } }, { [column]: date, id: { lt: cursor.id } }],
    },
  };
}

export function findManyByCompanyId(
  params: ListOpportunitiesParams,
  tx: Tx = prisma,
): Promise<OpportunityWithRelations[]> {
  const { orderBy, where: cursorWhere } = orderAndCursor(params.sort, params.cursor);

  return tx.opportunity.findMany({
    where: {
      companyId: params.companyId,
      status: params.status ? { in: params.status } : { not: 'ARCHIVED' },
      ...(params.type ? { type: { in: params.type } } : {}),
      ...(params.workMode ? { workMode: params.workMode } : {}),
      ...(params.experienceLevel ? { experienceLevel: { in: params.experienceLevel } } : {}),
      ...(params.officeId ? { officeId: params.officeId } : {}),
      ...(params.hiringManagerId ? { hiringManagerId: params.hiringManagerId } : {}),
      ...(params.skillId ? { skills: { some: { skillId: { in: params.skillId } } } } : {}),
      ...(params.q ? { title: { contains: params.q, mode: 'insensitive' } } : {}),
      ...cursorWhere,
    },
    include: OPPORTUNITY_INCLUDE,
    orderBy,
    take: params.limit,
  });
}

export interface UpdateOpportunityData {
  slug?: string;
  title?: string;
  description?: string;
  responsibilities?: string;
  requirements?: string;
  type?: OpportunityType;
  workMode?: WorkMode;
  experienceLevel?: ExperienceLevel;
  officeId?: string | null;
  locationText?: string | null;
  compensationMin?: number | null;
  compensationMax?: number | null;
  compensationCurrency?: string | null;
  compensationPeriod?: CompensationPeriod | null;
  headcount?: number;
  applicationDeadline?: Date | null;
  hiringManagerId?: string;
  skillCategoryId?: string | null;
  educationRequirement?: string | null;
}

export function update(id: string, data: UpdateOpportunityData, tx: Tx = prisma): Promise<OpportunityWithRelations> {
  return tx.opportunity.update({ where: { id }, data, include: OPPORTUNITY_INCLUDE });
}

export function remove(id: string, tx: Tx = prisma): Promise<Opportunity> {
  return tx.opportunity.delete({ where: { id } });
}

// Separate from update(): lifecycle transitions touch status + exactly one
// timestamp, never the editable fields PATCH governs.
export interface TransitionData {
  status: OpportunityStatus;
  publishedAt?: Date;
  closedAt?: Date;
  archivedAt?: Date;
}

export function transition(id: string, data: TransitionData, tx: Tx = prisma): Promise<OpportunityWithRelations> {
  return tx.opportunity.update({ where: { id }, data, include: OPPORTUNITY_INCLUDE });
}

export function countByOfficeId(officeId: string, tx: Tx = prisma): Promise<number> {
  return tx.opportunity.count({ where: { officeId } });
}

// BR-45: the company slug freezes once it has EVER published — publishedAt is
// never cleared by close/archive, so this reads history, not current status.
export async function existsEverPublished(companyId: string, tx: Tx = prisma): Promise<boolean> {
  const found = await tx.opportunity.findFirst({ where: { companyId, publishedAt: { not: null } }, select: { id: true } });
  return found !== null;
}

export function groupByCompanyAndStatus(companyIds: string[], tx: Tx = prisma) {
  return tx.opportunity.groupBy({
    by: ['companyId', 'status'],
    where: { companyId: { in: companyIds } },
    _count: { _all: true },
  });
}

// A distinct include from OPPORTUNITY_INCLUDE — the public read path needs the
// owning company (for eligibility + display) and a narrower office/skill field
// set (no ids, no street address); the internal path needs neither.
const PUBLIC_INCLUDE = {
  company: { select: { slug: true, displayName: true, logoObjectId: true, isSuspended: true } },
  office: { select: { city: true, region: true, country: true } },
  skills: { include: { skill: { select: { slug: true, name: true } } } },
  skillCategory: { select: { slug: true, name: true } },
} satisfies Prisma.OpportunityInclude;

export type PublicOpportunity = Prisma.OpportunityGetPayload<{ include: typeof PUBLIC_INCLUDE }>;

export interface ListPublicOpportunitiesParams {
  type?: OpportunityType[];
  workMode?: WorkMode[];
  experienceLevel?: ExperienceLevel[];
  skillSlug?: string[];
  companySlug?: string;
  country?: string;
  city?: string;
  q?: string;
  sort: 'publishedAt' | 'applicationDeadline';
  cursor?: { sortValue: string | null; id: string };
  limit: number;
}

// publishedAt is never null in this filtered result set (status=PUBLISHED
// always sets it); applicationDeadline can be — sorted last via `nulls: 'last'`
// so evergreen postings fall predictably to the end rather than Postgres's
// NULLS-FIRST default for DESC.
function publicOrderAndCursor(
  sort: ListPublicOpportunitiesParams['sort'],
  cursor: ListPublicOpportunitiesParams['cursor'],
): { orderBy: Prisma.OpportunityOrderByWithRelationInput[]; where: Prisma.OpportunityWhereInput } {
  const orderBy = [{ [sort]: { sort: 'desc' as const, nulls: 'last' as const } }, { id: 'desc' as const }];
  if (!cursor) return { orderBy, where: {} };

  if (cursor.sortValue === null) {
    return { orderBy, where: { [sort]: null, id: { lt: cursor.id } } };
  }
  const date = new Date(cursor.sortValue);
  return {
    orderBy,
    where: {
      OR: [{ [sort]: { lt: date } }, { [sort]: date, id: { lt: cursor.id } }, { [sort]: null }],
    },
  };
}

// api/opportunities.md §3: PUBLISHED, company VERIFIED and not suspended,
// deadline in the future or absent.
export function findManyPublic(params: ListPublicOpportunitiesParams, tx: Tx = prisma): Promise<PublicOpportunity[]> {
  const { orderBy, where: cursorWhere } = publicOrderAndCursor(params.sort, params.cursor);

  return tx.opportunity.findMany({
    where: {
      status: 'PUBLISHED',
      company: {
        isSuspended: false,
        ...(params.companySlug ? { slug: params.companySlug } : {}),
      },
      OR: [{ applicationDeadline: null }, { applicationDeadline: { gt: new Date() } }],
      ...(params.type ? { type: { in: params.type } } : {}),
      ...(params.workMode ? { workMode: { in: params.workMode } } : {}),
      ...(params.experienceLevel ? { experienceLevel: { in: params.experienceLevel } } : {}),
      ...(params.skillSlug ? { skills: { some: { skill: { slug: { in: params.skillSlug } } } } } : {}),
      ...(params.country ? { office: { country: params.country } } : {}),
      ...(params.city ? { office: { city: params.city } } : {}),
      ...(params.q ? { title: { contains: params.q, mode: 'insensitive' } } : {}),
      ...cursorWhere,
    },
    include: PUBLIC_INCLUDE,
    orderBy,
    take: params.limit,
  });
}

export function findPublicBySlug(companySlug: string, slug: string, tx: Tx = prisma): Promise<PublicOpportunity | null> {
  return tx.opportunity.findFirst({
    where: {
      slug,
      status: 'PUBLISHED',
      company: { slug: companySlug, isSuspended: false },
      OR: [{ applicationDeadline: null }, { applicationDeadline: { gt: new Date() } }],
    },
    include: PUBLIC_INCLUDE,
  });
}

export async function replaceSkills(
  opportunityId: string,
  skills: SkillAssignment[],
  tx: Tx = prisma,
): Promise<OpportunityWithRelations> {
  await tx.opportunitySkill.deleteMany({ where: { opportunityId } });
  if (skills.length > 0) {
    await tx.opportunitySkill.createMany({
      data: skills.map((s) => ({ opportunityId, skillId: s.skillId, isRequired: s.isRequired })),
    });
  }
  return (await tx.opportunity.findUnique({ where: { id: opportunityId }, include: OPPORTUNITY_INCLUDE }))!;
}
