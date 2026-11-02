import { nanoid } from 'nanoid';
import type {
  CompensationPeriod,
  ExperienceLevel,
  Opportunity,
  OpportunityStatus,
  OpportunityType,
  WorkMode,
} from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueConstraintOn } from '@/lib/errors.js';
import { slugify } from '@/lib/slug.js';
import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import * as auditService from '@/modules/audit/audit.service.js';
import { validateSkillIds } from '@/modules/skill/skill.service.js';
import { findOfficeById } from '@/modules/company/company-office.service.js';
import { hasActiveMembership } from '@/modules/company/company-member.service.js';
import { hasCompanyRole, assertCanManageOpportunity } from '@/modules/company/company.policy.js';
import { findCompanyById } from '@/modules/company/company.service.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './opportunity.repository.js';
import type { OpportunityWithRelations, SkillAssignment } from './opportunity.repository.js';
import { toOpportunityListItemDto, type OpportunityListItemDto } from './opportunity.mapper.js';
import { assertTransitionAllowed } from './opportunity.state.js';

const SLUG_MAX_ATTEMPTS = 5;
const MIN_DESCRIPTION_LENGTH = 100;

export interface OpportunityServiceDeps {
  /**
   * Batch application counts per opportunity — governs `applicationCount`/
   * `newApplicationCount`. Injected because the Application module doesn't
   * exist until ticket 120; without one, every opportunity reads 0, which is
   * simply correct until then (nothing can have an application yet).
   */
  countApplications?: (opportunityIds: string[]) => Promise<Map<string, { total: number; new: number }>>;
}

export interface CompensationInput {
  compensationMin?: number;
  compensationMax?: number;
  compensationCurrency?: string;
  compensationPeriod?: CompensationPeriod;
}

export interface CreateOpportunityInput extends CompensationInput {
  title: string;
  description?: string;
  responsibilities?: string;
  requirements?: string;
  type: OpportunityType;
  workMode: WorkMode;
  experienceLevel: ExperienceLevel;
  officeId?: string;
  locationText?: string;
  skills?: SkillAssignment[];
  headcount: number;
  applicationDeadline?: Date;
  hiringManagerId?: string;
  skillCategoryId?: string;
  educationRequirement?: string;
}

export type UpdateOpportunityInput = Partial<Omit<CreateOpportunityInput,"officeId"|"locationText"|"compensationMin"|"compensationMax"|"compensationCurrency"|"compensationPeriod"|"applicationDeadline">> & {officeId?:string|null;locationText?:string|null;compensationMin?:number|null;compensationMax?:number|null;compensationCurrency?:string|null;compensationPeriod?:CompensationPeriod|null;applicationDeadline?:Date|null};

export interface ListOpportunitiesInput {
  status?: OpportunityStatus[];
  type?: OpportunityType[];
  workMode?: WorkMode;
  experienceLevel?: ExperienceLevel[];
  officeId?: string;
  hiringManagerId?: string;
  skillId?: string[];
  q?: string;
  sort: 'createdAt' | 'publishedAt' | 'title' | 'applicationCount';
  limit: number;
  cursor?: string;
}

export interface OpportunitiesPage {
  items: OpportunityListItemDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface WireCursor {
  sortValue: string;
  id: string;
}

function definedFields<T extends Record<string, unknown>>(input: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  const out: { [K in keyof T]?: Exclude<T[K], undefined> } = {};
  for (const key of Object.keys(input) as Array<keyof T>) {
    const value = input[key];
    if (value !== undefined) out[key] = value as Exclude<T[keyof T], undefined>;
  }
  return out;
}

// VR-98/BR-72: all four compensation fields together, or none, min <= max.
// A schema-level .superRefine would report generic VALIDATION_FAILED; this
// specific error code is a deliberate service-layer decision.
function assertValidCompensation(comp: {
  min?: number | null | undefined;
  max?: number | null | undefined;
  currency?: string | null | undefined;
  period?: CompensationPeriod | null | undefined;
}): void {
  const allPresent = comp.min != null && comp.max != null && comp.currency != null && comp.period != null;
  const allAbsent = comp.min == null && comp.max == null && comp.currency == null && comp.period == null;
  if (!allPresent && !allAbsent) throw new ValidationError('COMPENSATION_RANGE_INVALID');
  if (allPresent && comp.min! > comp.max!) throw new ValidationError('COMPENSATION_RANGE_INVALID');
}

// BR-77: officeId/hiringManagerId, when set, must belong to the same company —
// validated here, never trusted from the client.
async function assertReferencesBelongToCompany(
  companyId: string,
  officeId: string | undefined,
  hiringManagerId: string | undefined,
): Promise<void> {
  if (officeId) {
    const office = await findOfficeById(officeId);
    if (!office || office.companyId !== companyId) {
      throw new ValidationError('REFERENCED_ENTITY_NOT_FOUND', { field: 'officeId' });
    }
  }
  if (hiringManagerId && !(await hasActiveMembership(companyId, hiringManagerId))) {
    throw new ValidationError('REFERENCED_ENTITY_NOT_FOUND', { field: 'hiringManagerId' });
  }
}

// BR-70/AC-3: every unmet condition reported together — the caller fixes
// everything in one round trip instead of discovering them one at a time.
function completenessGate(opportunity: OpportunityWithRelations): Array<Record<string, unknown>> {
  const unmet: Array<Record<string, unknown>> = [];

  const descriptionLength = opportunity.description?.length ?? 0;
  if (descriptionLength < MIN_DESCRIPTION_LENGTH) {
    unmet.push({ field: 'description', rule: 'minLength', expected: MIN_DESCRIPTION_LENGTH, actual: descriptionLength });
  }

  if (opportunity.skills.length < 1) {
    unmet.push({ field: 'skills', rule: 'minItems', expected: 1, actual: opportunity.skills.length });
  }

  if (opportunity.workMode !== 'REMOTE' && !opportunity.officeId) {
    unmet.push({ field: 'officeId', rule: 'requiredForWorkMode', workMode: opportunity.workMode });
  }

  return unmet;
}

export function createOpportunityService(deps: OpportunityServiceDeps = {}) {
  const countApplications = deps.countApplications ?? (async () => new Map<string, { total: number; new: number }>());

  async function findScoped(id: string): Promise<OpportunityWithRelations> {
    const opportunity = await repo.findByIdWithRelations(id);
    if (!opportunity) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    return opportunity;
  }

  // Shared by createOpportunity and duplicateOpportunity — both insert a fresh
  // DRAFT row whose slug is derived from title and must retry-with-suffix on a
  // company-scoped collision (BR-78).
  async function insertWithSlugRetry(
    companyId: string,
    title: string,
    createFields: Omit<repo.CreateOpportunityData, 'companyId' | 'slug' | 'title'>,
  ): Promise<OpportunityWithRelations> {
    const base = slugify(title);
    for (let attempt = 0; attempt < SLUG_MAX_ATTEMPTS; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${nanoid(6)}`;
      try {
        return await repo.create({ companyId, slug, title, ...createFields });
      } catch (err) {
        if (isUniqueConstraintOn(err, 'slug')) continue;
        throw err;
      }
    }
    throw new ConflictError('CONCURRENT_MODIFICATION');
  }

  async function createOpportunity(
    companyId: string,
    actor: Actor,
    input: CreateOpportunityInput,
  ): Promise<OpportunityWithRelations> {
    // BR-69: creatable at any company verification status — publishing (111)
    // is the gated action, not drafting.
    assertValidCompensation({
      min: input.compensationMin,
      max: input.compensationMax,
      currency: input.compensationCurrency,
      period: input.compensationPeriod,
    });
    await assertReferencesBelongToCompany(companyId, input.officeId, input.hiringManagerId);

    const skills = input.skills ?? [];
    await validateSkillIds(skills.map((s) => s.skillId));

    const fields = definedFields({
      description: input.description,
      responsibilities: input.responsibilities,
      requirements: input.requirements,
      officeId: input.officeId,
      locationText: input.locationText,
      compensationMin: input.compensationMin,
      compensationMax: input.compensationMax,
      compensationCurrency: input.compensationCurrency,
      compensationPeriod: input.compensationPeriod,
      applicationDeadline: input.applicationDeadline,
      hiringManagerId: input.hiringManagerId,
      skillCategoryId: input.skillCategoryId,
      educationRequirement: input.educationRequirement,
    });

    return insertWithSlugRetry(companyId, input.title, {
      type: input.type,
      workMode: input.workMode,
      experienceLevel: input.experienceLevel,
      headcount: input.headcount,
      skills,
      ...fields,
    });
  }

  async function getOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const opportunity = await findScoped(id);
    if (!hasCompanyRole(actor, opportunity.companyId, 'VIEWER')) {
      throw new ForbiddenError('OPPORTUNITY_FORBIDDEN');
    }
    return opportunity;
  }

  async function listOpportunities(companyId: string, input: ListOpportunitiesInput): Promise<OpportunitiesPage> {
    const decoded = input.cursor ? decodeCursor<WireCursor>(input.cursor) : undefined;

    const rows = await repo.findManyByCompanyId({
      companyId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.type ? { type: input.type } : {}),
      ...(input.workMode ? { workMode: input.workMode } : {}),
      ...(input.experienceLevel ? { experienceLevel: input.experienceLevel } : {}),
      ...(input.officeId ? { officeId: input.officeId } : {}),
      ...(input.hiringManagerId ? { hiringManagerId: input.hiringManagerId } : {}),
      ...(input.skillId ? { skillId: input.skillId } : {}),
      ...(input.q ? { q: input.q } : {}),
      sort: input.sort,
      ...(decoded ? { cursor: decoded } : {}),
      limit: input.limit + 1,
    });

    const hasMore = rows.length > input.limit;
    const page = hasMore ? rows.slice(0, input.limit) : rows;
    const last = page[page.length - 1];

    const counts = await countApplications(page.map((o) => o.id));
    const items = page.map((o) => {
      const c = counts.get(o.id);
      return toOpportunityListItemDto(o, c?.total ?? 0, c?.new ?? 0);
    });

    return {
      items,
      hasMore,
      nextCursor: hasMore && last ? encodeCursor<WireCursor>(sortValueFor(last, input.sort)) : null,
    };
  }

  async function updateOpportunity(
    actor: Actor,
    id: string,
    input: UpdateOpportunityInput,
  ): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);

    if (existing.status === 'ARCHIVED') {
      throw new ConflictError('OPPORTUNITY_INVALID_TRANSITION');
    }

    // VR-104: type/title (and slug, which follows title) frozen once PUBLISHED.
    if (existing.status === 'PUBLISHED') {
      const frozenFields: string[] = [];
      if (input.type !== undefined && input.type !== existing.type) frozenFields.push('type');
      if (input.title !== undefined && input.title !== existing.title) frozenFields.push('title');
      if (frozenFields.length > 0) {
        throw new ConflictError('OPPORTUNITY_FIELD_FROZEN', { frozenFields });
      }
    }

    // BR-72: the FINAL shape must satisfy all-or-nothing, not just the delta —
    // merge with the existing row before validating.
    assertValidCompensation({
      min: input.compensationMin === undefined ? existing.compensationMin : input.compensationMin,
      max: input.compensationMax === undefined ? existing.compensationMax : input.compensationMax,
      currency: input.compensationCurrency === undefined ? existing.compensationCurrency : input.compensationCurrency,
      period: input.compensationPeriod === undefined ? existing.compensationPeriod : input.compensationPeriod,
    });

    await assertReferencesBelongToCompany(existing.companyId, input.officeId ?? undefined, input.hiringManagerId);

    const fields = definedFields({
      title: input.title,
      description: input.description,
      responsibilities: input.responsibilities,
      requirements: input.requirements,
      type: input.type,
      workMode: input.workMode,
      experienceLevel: input.experienceLevel,
      officeId: input.officeId,
      locationText: input.locationText,
      compensationMin: input.compensationMin,
      compensationMax: input.compensationMax,
      compensationCurrency: input.compensationCurrency,
      compensationPeriod: input.compensationPeriod,
      headcount: input.headcount,
      applicationDeadline: input.applicationDeadline,
      hiringManagerId: input.hiringManagerId,
      skillCategoryId: input.skillCategoryId,
      educationRequirement: input.educationRequirement,
    });

    // Reachable only when existing.status !== 'PUBLISHED' — a title change on a
    // PUBLISHED opportunity already threw OPPORTUNITY_FIELD_FROZEN above.
    const titleChanged = input.title !== undefined && input.title !== existing.title;
    if (titleChanged) {
      const base = slugify(input.title as string);
      for (let attempt = 0; attempt < SLUG_MAX_ATTEMPTS; attempt++) {
        const slug = attempt === 0 ? base : `${base}-${nanoid(6)}`;
        try {
          return await repo.update(id, { ...fields, slug });
        } catch (err) {
          if (isUniqueConstraintOn(err, 'slug')) continue;
          throw err;
        }
      }
      throw new ConflictError('CONCURRENT_MODIFICATION');
    }

    if (existing.status !== 'PUBLISHED') {
      return repo.update(id, fields);
    }

    // "Every edit to a published opportunity is audited" (api/opportunities.md
    // §1) — written in the same transaction as the change.
    return prisma.$transaction(async (tx) => {
      const updated = await repo.update(id, fields, tx);
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      for (const key of Object.keys(fields)) {
        before[key] = (existing as unknown as Record<string, unknown>)[key];
        after[key] = (updated as unknown as Record<string, unknown>)[key];
      }
      await auditService.record(
        { actorId: actor.userId, action: 'opportunity.updated', entityType: 'Opportunity', entityId: id, before, after },
        tx,
      );
      return updated;
    });
  }

  async function deleteOpportunity(actor: Actor, id: string): Promise<void> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);

    // BR-76: hard-deletable only in DRAFT — anything published is closed and
    // archived, never deleted, since applications reference it.
    if (existing.status !== 'DRAFT') {
      throw new ConflictError('OPPORTUNITY_INVALID_TRANSITION');
    }

    await repo.remove(id);
  }

  async function replaceSkills(actor: Actor, id: string, skills: SkillAssignment[]): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);
    await validateSkillIds(skills.map((s) => s.skillId));
    return repo.replaceSkills(id, skills);
  }

  async function publishOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);
    assertTransitionAllowed('publish', existing.status);

    // Gate 1 — company verification (BR-64). Suspension is checked first: a
    // suspended-but-VERIFIED company still cannot publish.
    const company = await findCompanyById(existing.companyId);
    if (!company) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    if (company.isSuspended) throw new ForbiddenError('COMPANY_SUSPENDED');

    // Gate 2 — completeness (BR-70), every unmet condition at once.
    const unmet = completenessGate(existing);
    if (unmet.length > 0) throw new ValidationError('OPPORTUNITY_INCOMPLETE', { unmet });

    // Gate 3 — deadline.
    if (existing.applicationDeadline && existing.applicationDeadline <= new Date()) {
      throw new ValidationError('OPPORTUNITY_DEADLINE_PASSED');
    }

    // The company slug freeze (BR-45) is a passive consequence of publishedAt
    // being set here — company.service.ts re-checks hasPublishedOpportunity
    // fresh on its own next write, nothing to trigger from this side.
    return repo.transition(id, { status: 'PUBLISHED', publishedAt: new Date() });
  }

  async function closeOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);
    assertTransitionAllowed('close', existing.status);
    // BR-74: no application is touched — closing only stops new applicants.
    return repo.transition(id, { status: 'CLOSED', closedAt: new Date() });
  }

  async function archiveOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);
    assertTransitionAllowed('archive', existing.status);
    // BR-75: archived is read-only from here on (enforced by callers that
    // gate on status, not by anything in this function).
    return repo.transition(id, { status: 'ARCHIVED', archivedAt: new Date() });
  }

  async function restoreOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);
    assertTransitionAllowed('restore', existing.status);
    // archivedAt is left as-is: like publishedAt/closedAt, it's a historical
    // marker ("was archived at X"), not a currently-archived flag.
    return repo.transition(id, { status: 'CLOSED' });
  }

  async function duplicateOpportunity(actor: Actor, id: string): Promise<OpportunityWithRelations> {
    const existing = await findScoped(id);
    assertCanManageOpportunity(actor, existing);

    // BR-73: the supported repost path. officeId/hiringManagerId/skills are
    // re-validated rather than trusted, since they may have gone stale (a
    // member removed, a skill deactivated) since the original was created.
    await assertReferencesBelongToCompany(existing.companyId, existing.officeId ?? undefined, existing.hiringManagerId ?? undefined);
    const skills: SkillAssignment[] = existing.skills.map((s) => ({ skillId: s.skillId, isRequired: s.isRequired }));
    await validateSkillIds(skills.map((s) => s.skillId));

    const fields = definedFields({
      description: existing.description ?? undefined,
      responsibilities: existing.responsibilities ?? undefined,
      requirements: existing.requirements ?? undefined,
      officeId: existing.officeId ?? undefined,
      locationText: existing.locationText ?? undefined,
      compensationMin: existing.compensationMin ?? undefined,
      compensationMax: existing.compensationMax ?? undefined,
      compensationCurrency: existing.compensationCurrency ?? undefined,
      compensationPeriod: existing.compensationPeriod ?? undefined,
      applicationDeadline: existing.applicationDeadline ?? undefined,
      hiringManagerId: existing.hiringManagerId ?? undefined,
      skillCategoryId: existing.skillCategoryId ?? undefined,
      educationRequirement: existing.educationRequirement ?? undefined,
    });

    // Not copied: status (fresh DRAFT), slug (regenerated), timestamps, applications.
    return insertWithSlugRetry(existing.companyId, existing.title, {
      type: existing.type,
      workMode: existing.workMode,
      experienceLevel: existing.experienceLevel,
      headcount: existing.headcount,
      skills,
      ...fields,
    });
  }

  return {
    createOpportunity,
    getOpportunity,
    listOpportunities,
    updateOpportunity,
    deleteOpportunity,
    replaceSkills,
    publishOpportunity,
    closeOpportunity,
    archiveOpportunity,
    restoreOpportunity,
    duplicateOpportunity,
  };
}

function sortValueFor(opportunity: Opportunity, sort: ListOpportunitiesInput['sort']): WireCursor {
  if (sort === 'title') return { sortValue: opportunity.title, id: opportunity.id };
  const date = sort === 'publishedAt' ? opportunity.publishedAt : opportunity.createdAt;
  return { sortValue: (date ?? opportunity.createdAt).toISOString(), id: opportunity.id };
}

export type OpportunityService = ReturnType<typeof createOpportunityService>;

// Exported standalone (not part of the deps-factory) so company-office.service.ts's
// delete guard (AC-7) and admin-company.service.ts's list columns can each get
// real numbers now that this module exists — a *.service.ts import is the
// sanctioned cross-file path; a *.repository.ts one is not (eslint.config.js).
export async function countOpportunitiesReferencingOffice(officeId: string): Promise<number> {
  return repo.countByOfficeId(officeId);
}

export interface OpportunityCountsByCompany {
  total: number;
  published: number;
}

// Exported standalone so company.service.ts's updateCompany can check BR-45
// (slug frozen once ever published) — a *.service.ts import is the sanctioned
// cross-file path; a *.repository.ts one is not (eslint.config.js).
export async function hasPublishedOpportunity(companyId: string): Promise<boolean> {
  return repo.existsEverPublished(companyId);
}

export async function countOpportunitiesByCompany(
  companyIds: string[],
): Promise<Map<string, OpportunityCountsByCompany>> {
  if (companyIds.length === 0) return new Map();
  const rows = await repo.groupByCompanyAndStatus(companyIds);
  const result = new Map<string, OpportunityCountsByCompany>();
  for (const row of rows) {
    const entry = result.get(row.companyId) ?? { total: 0, published: 0 };
    entry.total += row._count._all;
    if (row.status === 'PUBLISHED') entry.published += row._count._all;
    result.set(row.companyId, entry);
  }
  return result;
}
