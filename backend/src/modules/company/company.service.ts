import { nanoid } from 'nanoid';
import type { Company, CompanyRole, CompanySizeBand, Industry } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ConflictError, NotFoundError, isUniqueConstraintOn } from '@/lib/errors.js';
import { slugify } from '@/lib/slug.js';
import { promoteBuilderToCompanyUser } from '@/lib/users.js';
import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import * as auditService from '@/modules/audit/audit.service.js';
import type { createFileService } from '@/modules/file/file.service.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './company.repository.js';

const SLUG_MAX_ATTEMPTS = 5;

type FileService = ReturnType<typeof createFileService>;

export interface CompanyServiceDeps {
  /**
   * Whether the company has ever published an opportunity — governs slug
   * immutability (BR-45). Injected because the Opportunity module doesn't
   * exist until ticket 110/111; without one, the safe default is "no", since
   * no company can have published anything yet.
   */
  hasPublishedOpportunity?: (companyId: string) => Promise<boolean>;
  /**
   * Whether any of the company's opportunities has a non-terminal application
   * (BR-46). Injected because the Application module doesn't exist until
   * ticket 120/121; without one, the safe default is "no".
   */
  hasActiveApplications?: (companyId: string) => Promise<boolean>;
  /**
   * Whether other people's records (applications, submissions, conversations) depend on the
   * company. If so it cannot be removed and is retired instead. Without one the safe default is
   * "no history", i.e. a plain delete, as before.
   */
  hasHistory?: (companyId: string) => Promise<boolean>;
  /** Retires a company that has history: scrubs and hides it, ends all memberships. */
  retire?: (companyId: string) => Promise<void>;
  /**
   * Wires logo upload/complete and read-URL resolution (ticket 101). Optional
   * so every pre-101 test that never touches a logo keeps working unconfigured;
   * the logo-specific methods throw a clear error if called without it.
   */
  fileService?: Pick<FileService, 'createUpload' | 'completeUpload' | 'resolveUrl'>;
}

export interface CreateCompanyInput {
  legalName: string;
  displayName: string;
  description?: string;
  industry?: Industry;
  sizeBand?: CompanySizeBand;
  website?: string;
  foundedYear?: number;
}

export type UpdateCompanyInput = Partial<CreateCompanyInput> & { brandColor?: string };

export interface CreateLogoUploadInput {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface UpdateCareerPageInput {
  careerHeadline?: string;
  careerAbout?: string;
  isCareerPageLive?: boolean;
}

export interface CompanyResult {
  company: Company;
  memberCount: number;
  yourRole: CompanyRole | null;
  logoUrl: string | null;
}

export interface ListCompaniesParams {
  cursor?: string;
  limit: number;
}

export interface CompaniesPage {
  items: CompanyResult[];
  nextCursor: string | null;
  hasMore: boolean;
}

interface WireCursor {
  createdAt: string;
  id: string;
}

function definedFields<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(input) as Array<keyof T>) {
    if (input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

export function createCompanyService(deps: CompanyServiceDeps = {}) {
  const hasPublishedOpportunity = deps.hasPublishedOpportunity ?? (async () => false);
  const hasActiveApplications = deps.hasActiveApplications ?? (async () => false);
  const hasHistory = deps.hasHistory ?? (async () => false);

  // No fileService configured (e.g. most tests) means no logo infrastructure to
  // resolve against — every company's logoUrl is simply null, same as before 101.
  async function resolveLogo(company: Company): Promise<string | null> {
    if (!company.logoObjectId || !deps.fileService) return null;
    return deps.fileService.resolveUrl(company.logoObjectId);
  }

  async function buildResult(actor: Actor, company: Company, memberCount: number): Promise<CompanyResult> {
    return {
      company,
      memberCount,
      yourRole: roleFor(actor, company.id),
      logoUrl: await resolveLogo(company),
    };
  }

  function requireFileService(): Pick<FileService, 'createUpload' | 'completeUpload' | 'resolveUrl'> {
    if (!deps.fileService) {
      throw new Error('CompanyServiceDeps.fileService is required for logo uploads');
    }
    return deps.fileService;
  }

  async function createCompany(actor: Actor, input: CreateCompanyInput): Promise<CompanyResult> {
    const base = slugify(input.displayName);
    const fields = definedFields({
      description: input.description,
      industry: input.industry,
      sizeBand: input.sizeBand,
      website: input.website,
      foundedYear: input.foundedYear,
    });

    for (let attempt = 0; attempt < SLUG_MAX_ATTEMPTS; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${nanoid(6)}`;
      try {
        const company = await prisma.$transaction(async (tx) => {
          const created = await repo.create(
            { legalName: input.legalName, displayName: input.displayName, slug, ...fields },
            tx,
          );
          await repo.addOwner(created.id, actor.userId, tx);
          await promoteBuilderToCompanyUser(actor.userId, tx);
          await auditService.record(
            {
              actorId: actor.userId,
              action: 'company.created',
              entityType: 'Company',
              entityId: created.id,
              after: { legalName: created.legalName, displayName: created.displayName, slug: created.slug },
            },
            tx,
          );
          return created;
        });
        // yourRole is hardcoded, not roleFor(actor, ...): actor.memberships was loaded
        // before this request, at authenticate time, so it can't yet reflect the OWNER
        // row just created inside this transaction (it will, on the caller's next request).
        return { company, memberCount: 1, yourRole: 'OWNER', logoUrl: await resolveLogo(company) };
      } catch (err) {
        if (isUniqueConstraintOn(err, 'slug')) continue;
        throw err;
      }
    }
    throw new ConflictError('COMPANY_SLUG_TAKEN');
  }

  async function getCompany(actor: Actor, companyId: string): Promise<CompanyResult> {
    const company = await repo.findByIdWithActiveMemberCount(companyId);
    if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');
    return buildResult(actor, company, company._count.members);
  }

  async function listCompanies(actor: Actor, params: ListCompaniesParams): Promise<CompaniesPage> {
    const companyIds = actor.memberships.map((m) => m.companyId);
    if (companyIds.length === 0) {
      return { items: [], nextCursor: null, hasMore: false };
    }

    const decoded = params.cursor ? decodeCursor<WireCursor>(params.cursor) : undefined;
    const rows = await repo.findManyByIdWithActiveMemberCount({
      companyIds,
      ...(decoded ? { cursor: { createdAt: new Date(decoded.createdAt), id: decoded.id } } : {}),
      limit: params.limit + 1,
    });

    const hasMore = rows.length > params.limit;
    const page = hasMore ? rows.slice(0, params.limit) : rows;
    const last = page[page.length - 1];

    return {
      items: await Promise.all(page.map((company) => buildResult(actor, company, company._count.members))),
      hasMore,
      nextCursor:
        hasMore && last ? encodeCursor<WireCursor>({ createdAt: last.createdAt.toISOString(), id: last.id }) : null,
    };
  }

  async function updateCompany(actor: Actor, companyId: string, input: UpdateCompanyInput): Promise<CompanyResult> {
    const existing = await repo.findByIdWithActiveMemberCount(companyId);
    if (!existing) throw new NotFoundError('COMPANY_NOT_FOUND');
    const memberCount = existing._count.members;

    const fields = definedFields({
      legalName: input.legalName,
      displayName: input.displayName,
      description: input.description,
      industry: input.industry,
      sizeBand: input.sizeBand,
      website: input.website,
      foundedYear: input.foundedYear,
      brandColor: input.brandColor,
    });

    const newDisplayName = input.displayName;
    if (newDisplayName === undefined || newDisplayName === existing.displayName) {
      const updated = await repo.update(companyId, fields);
      return buildResult(actor, updated, memberCount);
    }

    // The slug tracks displayName only until the company's first published
    // opportunity (BR-45); after that, changing the name without moving the
    // slug would desync the public URL from what the page shows, so the
    // update is rejected rather than silently drifting — the caller can
    // still edit every other field.
    if (await hasPublishedOpportunity(companyId)) {
      throw new ConflictError('COMPANY_SLUG_IMMUTABLE', { reason: 'has_published_opportunities' });
    }

    const base = slugify(newDisplayName);
    for (let attempt = 0; attempt < SLUG_MAX_ATTEMPTS; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${nanoid(6)}`;
      try {
        const updated = await repo.update(companyId, { ...fields, slug });
        return buildResult(actor, updated, memberCount);
      } catch (err) {
        if (isUniqueConstraintOn(err, 'slug')) continue;
        throw err;
      }
    }
    throw new ConflictError('COMPANY_SLUG_TAKEN');
  }

  async function deleteCompany(companyId: string): Promise<void> {
    const company = await repo.findById(companyId);
    if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');

    if (await hasActiveApplications(companyId)) {
      throw new ConflictError('COMPANY_HAS_ACTIVE_APPLICATIONS');
    }

    // A company that applicants, challenge entrants or conversations point at cannot be removed
    // (foreign keys) and must not take their records with it, so it is retired as a tombstone.
    if (await hasHistory(companyId)) {
      if (!deps.retire) throw new Error('retire is not configured: a company with history cannot be deleted');
      await deps.retire(companyId);
      return;
    }

    await repo.remove(companyId);
  }

  async function createLogoUploadUrl(companyId: string, input: CreateLogoUploadInput, actor: Actor) {
    const fileService = requireFileService();
    const company = await repo.findById(companyId);
    if (!company) throw new NotFoundError('COMPANY_NOT_FOUND');

    return fileService.createUpload({
      purpose: 'COMPANY_LOGO',
      entityId: companyId,
      filename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      uploadedById: actor.userId,
    });
  }

  async function completeLogoUpload(companyId: string, objectId: string, actor: Actor): Promise<CompanyResult> {
    const fileService = requireFileService();
    const existing = await repo.findByIdWithActiveMemberCount(companyId);
    if (!existing) throw new NotFoundError('COMPANY_NOT_FOUND');

    // AC-3: the previous logo is deleted only once the new one is confirmed
    // READY — completeUpload's `supersedes` option enforces that ordering.
    await fileService.completeUpload(objectId, { userId: actor.userId }, { supersedes: existing.logoObjectId, expectedPurpose:'COMPANY_LOGO',entityId:companyId });
    const updated = await repo.update(companyId, { logoObjectId: objectId });
    return buildResult(actor, updated, existing._count.members);
  }

  async function updateCareerPage(
    actor: Actor,
    companyId: string,
    input: UpdateCareerPageInput,
  ): Promise<CompanyResult> {
    const existing = await repo.findByIdWithActiveMemberCount(companyId);
    if (!existing) throw new NotFoundError('COMPANY_NOT_FOUND');

    const fields = definedFields({
      careerHeadline: input.careerHeadline,
      careerAbout: input.careerAbout,
      isCareerPageLive: input.isCareerPageLive,
    });
    const updated = await repo.update(companyId, fields);
    return buildResult(actor, updated, existing._count.members);
  }

  function roleFor(actor: Actor, companyId: string): CompanyRole | null {
    return actor.memberships.find((m) => m.companyId === companyId)?.role ?? null;
  }

  return {
    createCompany,
    getCompany,
    listCompanies,
    updateCompany,
    deleteCompany,
    createLogoUploadUrl,
    completeLogoUpload,
    updateCareerPage,
  };
}

export type CompanyService = ReturnType<typeof createCompanyService>;

// Exported standalone (not part of the deps-factory) so company-invite.service.ts
// can read basic company fields (displayName/slug/logoObjectId) for the invite
// email and the public token-preview response — a *.service.ts import is the
// sanctioned cross-file path; a *.repository.ts one is not (eslint.config.js).
export async function findCompanyById(companyId: string): Promise<Company | null> {
  return repo.findById(companyId);
}
