import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import * as repo from './admin-company.repository.js';
import type { AdminCompanyCursor, AdminCompanySort, ListAdminCompaniesParams } from './admin-company.repository.js';
import { toAdminCompanyDto, type AdminCompanyDto } from './admin-company.mapper.js';

export interface OpportunityCounts {
  total: number;
  published: number;
}

export interface AdminCompanyServiceDeps {
  /**
   * Batch opportunity counts per company — governs the `opportunities`/
   * `publishedOpportunities` columns. Injected because the Opportunity module
   * doesn't exist until ticket 110/111; without one, every company reads 0,
   * which is simply correct until then (no company can have any yet).
   */
  countOpportunities?: (companyIds: string[]) => Promise<Map<string, OpportunityCounts>>;
  /**
   * Batch application counts per company. Injected because the Application
   * module doesn't exist until ticket 120; without one, every company reads 0.
   */
  countApplications?: (companyIds: string[]) => Promise<Map<string, number>>;
}

export interface ListAdminCompaniesInput {
  verificationStatus?: ListAdminCompaniesParams['verificationStatus'];
  isSuspended?: boolean;
  industry?: ListAdminCompaniesParams['industry'];
  q?: string;
  sort: AdminCompanySort;
  order: 'asc' | 'desc';
  cursor?: string;
  limit: number;
}

export interface AdminCompaniesPage {
  items: AdminCompanyDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export function createAdminCompanyService(deps: AdminCompanyServiceDeps = {}) {
  const countOpportunities = deps.countOpportunities ?? (async () => new Map<string, OpportunityCounts>());
  const countApplications = deps.countApplications ?? (async () => new Map<string, number>());

  async function listCompanies(input: ListAdminCompaniesInput): Promise<AdminCompaniesPage> {
    const decoded = input.cursor ? decodeCursor<AdminCompanyCursor>(input.cursor) : undefined;

    // Fetch one extra row to know whether there's a next page without a
    // separate COUNT(*) (api/conventions.md §5, technical-design.md §5).
    const rows = await repo.findManyForAdmin({
      ...(input.verificationStatus ? { verificationStatus: input.verificationStatus } : {}),
      ...(input.isSuspended !== undefined ? { isSuspended: input.isSuspended } : {}),
      ...(input.industry ? { industry: input.industry } : {}),
      ...(input.q ? { q: input.q } : {}),
      sort: input.sort,
      order: input.order,
      ...(decoded ? { cursor: decoded } : {}),
      limit: input.limit + 1,
    });

    const hasMore = rows.length > input.limit;
    const page = hasMore ? rows.slice(0, input.limit) : rows;
    const last = page[page.length - 1];

    const companyIds = page.map((c) => c.id);
    const [opportunityCounts, applicationCounts] = await Promise.all([
      countOpportunities(companyIds),
      countApplications(companyIds),
    ]);

    const items = page.map((company) => {
      const opp = opportunityCounts.get(company.id);
      return toAdminCompanyDto(company, {
        opportunities: opp?.total ?? 0,
        publishedOpportunities: opp?.published ?? 0,
        applications: applicationCounts.get(company.id) ?? 0,
      });
    });

    return {
      items,
      hasMore,
      nextCursor: hasMore && last ? encodeCursor<AdminCompanyCursor>(sortValueFor(last, input.sort)) : null,
    };
  }

  return { listCompanies };
}

function sortValueFor(
  company: repo.CompanyWithAdminRelations,
  sort: AdminCompanySort,
): AdminCompanyCursor {
  const raw = sort === 'displayName' ? company.displayName : (company[sort] ?? new Date(0));
  return { sortValue: raw instanceof Date ? raw.toISOString() : raw, id: company.id };
}

export type AdminCompanyService = ReturnType<typeof createAdminCompanyService>;
