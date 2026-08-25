import type { ExperienceLevel, OpportunityType, WorkMode } from '@prisma/client';
import { NotFoundError } from '@/lib/errors.js';
import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import type { createFileService } from '@/modules/file/file.service.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './opportunity.repository.js';
import type { PublicOpportunity } from './opportunity.repository.js';
import {
  toPublicListItemDto,
  toPublicDetailDto,
  type PublicOpportunityListItemDto,
  type PublicOpportunityDetailDto,
  type ViewerContext,
} from './opportunity-public.mapper.js';

type FileService = ReturnType<typeof createFileService>;

export interface OpportunityPublicServiceDeps {
  fileService?: Pick<FileService, 'resolveUrl'>;
  /**
   * The caller's application context for a given opportunity — governs the
   * detail response's `viewer` block. Injected because the Application module
   * doesn't exist until ticket 120; without one, every viewer reads null,
   * which is simply correct until then (nobody can have applied yet).
   */
  getViewerContext?: (opportunityId: string, actor: Actor | null) => Promise<ViewerContext | null>;
}

export interface ListPublicOpportunitiesInput {
  type?: OpportunityType[];
  workMode?: WorkMode[];
  experienceLevel?: ExperienceLevel[];
  skillSlug?: string[];
  companySlug?: string;
  country?: string;
  city?: string;
  q?: string;
  sort: 'publishedAt' | 'applicationDeadline';
  limit: number;
  cursor?: string;
}

export interface PublicOpportunitiesPage {
  items: PublicOpportunityListItemDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface WireCursor {
  sortValue: string | null;
  id: string;
}

export function createOpportunityPublicService(deps: OpportunityPublicServiceDeps = {}) {
  const getViewerContext = deps.getViewerContext ?? (async () => null);

  async function resolveLogoUrl(logoObjectId: string | null): Promise<string | null> {
    if (!logoObjectId || !deps.fileService) return null;
    return deps.fileService.resolveUrl(logoObjectId);
  }

  async function listPublicOpportunities(input: ListPublicOpportunitiesInput): Promise<PublicOpportunitiesPage> {
    const decoded = input.cursor ? decodeCursor<WireCursor>(input.cursor) : undefined;

    const rows = await repo.findManyPublic({
      ...(input.type ? { type: input.type } : {}),
      ...(input.workMode ? { workMode: input.workMode } : {}),
      ...(input.experienceLevel ? { experienceLevel: input.experienceLevel } : {}),
      ...(input.skillSlug ? { skillSlug: input.skillSlug } : {}),
      ...(input.companySlug ? { companySlug: input.companySlug } : {}),
      ...(input.country ? { country: input.country } : {}),
      ...(input.city ? { city: input.city } : {}),
      ...(input.q ? { q: input.q } : {}),
      sort: input.sort,
      ...(decoded ? { cursor: decoded } : {}),
      limit: input.limit + 1,
    });

    const hasMore = rows.length > input.limit;
    const page = hasMore ? rows.slice(0, input.limit) : rows;
    const last = page[page.length - 1];

    const items = await Promise.all(
      page.map(async (o) => toPublicListItemDto(o, await resolveLogoUrl(o.company.logoObjectId))),
    );

    return {
      items,
      hasMore,
      nextCursor: hasMore && last ? encodeCursor<WireCursor>(sortValueFor(last, input.sort)) : null,
    };
  }

  async function getPublicOpportunity(
    companySlug: string,
    slug: string,
    actor: Actor | null,
  ): Promise<PublicOpportunityDetailDto> {
    const opportunity = await repo.findPublicBySlug(companySlug, slug);
    if (!opportunity) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');

    const [logoUrl, viewer] = await Promise.all([
      resolveLogoUrl(opportunity.company.logoObjectId),
      getViewerContext(opportunity.id, actor),
    ]);

    return toPublicDetailDto(opportunity, logoUrl, viewer);
  }

  return { listPublicOpportunities, getPublicOpportunity };
}

function sortValueFor(opportunity: PublicOpportunity, sort: ListPublicOpportunitiesInput['sort']): WireCursor {
  const date = sort === 'applicationDeadline' ? opportunity.applicationDeadline : opportunity.publishedAt;
  return { sortValue: date ? date.toISOString() : null, id: opportunity.id };
}

export type OpportunityPublicService = ReturnType<typeof createOpportunityPublicService>;
