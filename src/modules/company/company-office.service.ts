import type { CompanyOffice } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ConflictError, NotFoundError, ValidationError, isUniqueConstraintOn } from '@/lib/errors.js';
import * as repo from './company-office.repository.js';

const MAX_PRIMARY_ATTEMPTS = 3;
const MAX_OFFICES_PER_COMPANY = 50;

export interface OfficeServiceDeps {
  /**
   * Count of opportunities referencing this office — governs the delete guard
   * (AC-7). Injected because the Opportunity module doesn't exist until ticket
   * 110; without one, the safe default is 0 (nothing can reference it yet).
   */
  countReferencingOpportunities?: (officeId: string) => Promise<number>;
}

export interface CreateOfficeInput {
  label: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region?: string;
  postalCode?: string;
  country: string;
  isPrimary?: boolean;
}

export type UpdateOfficeInput = Partial<CreateOfficeInput>;

function definedFields<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(input) as Array<keyof T>) {
    if (input[key] !== undefined) out[key] = input[key];
  }
  return out;
}

export function createCompanyOfficeService(deps: OfficeServiceDeps = {}) {
  const countReferencingOpportunities = deps.countReferencingOpportunities ?? (async () => 0);

  async function listOffices(companyId: string): Promise<CompanyOffice[]> {
    return repo.findManyByCompanyId(companyId);
  }

  async function createOffice(companyId: string, input: CreateOfficeInput): Promise<CompanyOffice> {
    // VR-74. A raw count, not a cached/derived value — 50 companies is not a
    // hot path worth optimizing away the source-of-truth query for.
    const count = await repo.countByCompanyId(companyId);
    if (count >= MAX_OFFICES_PER_COMPANY) {
      throw new ValidationError('VALIDATION_FAILED', {
        fieldErrors: { offices: [`maximum ${MAX_OFFICES_PER_COMPANY} offices per company`] },
      });
    }

    const data = {
      companyId,
      label: input.label,
      addressLine1: input.addressLine1,
      city: input.city,
      country: input.country,
      ...definedFields({ addressLine2: input.addressLine2, region: input.region, postalCode: input.postalCode }),
    };

    if (!input.isPrimary) {
      return repo.create(data);
    }

    for (let attempt = 0; attempt < MAX_PRIMARY_ATTEMPTS; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          await repo.demotePrimary(companyId, tx);
          return repo.create({ ...data, isPrimary: true }, tx);
        });
      } catch (err) {
        if (!isUniqueConstraintOn(err, 'companyId')) throw err;
        if (attempt === MAX_PRIMARY_ATTEMPTS - 1) throw new ConflictError('CONCURRENT_MODIFICATION');
      }
    }
    throw new ConflictError('CONCURRENT_MODIFICATION');
  }

  async function findScoped(companyId: string, officeId: string): Promise<CompanyOffice> {
    const office = await repo.findById(officeId);
    // A mismatched companyId (an office that exists but belongs to a different
    // company) is reported identically to a nonexistent office — never confirms
    // another company's resource exists.
    if (!office || office.companyId !== companyId) throw new NotFoundError('NOT_FOUND');
    return office;
  }

  async function updateOffice(
    companyId: string,
    officeId: string,
    input: UpdateOfficeInput,
  ): Promise<CompanyOffice> {
    const existing = await findScoped(companyId, officeId);

    const baseFields = definedFields({
      label: input.label,
      addressLine1: input.addressLine1,
      addressLine2: input.addressLine2,
      city: input.city,
      region: input.region,
      postalCode: input.postalCode,
      country: input.country,
    });

    const settingPrimary = input.isPrimary === true && !existing.isPrimary;
    if (!settingPrimary) {
      const fields = input.isPrimary !== undefined ? { ...baseFields, isPrimary: input.isPrimary } : baseFields;
      return repo.update(officeId, fields);
    }

    for (let attempt = 0; attempt < MAX_PRIMARY_ATTEMPTS; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
          await repo.demotePrimary(companyId, tx);
          return repo.update(officeId, { ...baseFields, isPrimary: true }, tx);
        });
      } catch (err) {
        if (!isUniqueConstraintOn(err, 'companyId')) throw err;
        if (attempt === MAX_PRIMARY_ATTEMPTS - 1) throw new ConflictError('CONCURRENT_MODIFICATION');
      }
    }
    throw new ConflictError('CONCURRENT_MODIFICATION');
  }

  async function deleteOffice(companyId: string, officeId: string): Promise<void> {
    await findScoped(companyId, officeId);

    const opportunityCount = await countReferencingOpportunities(officeId);
    if (opportunityCount > 0) {
      throw new ConflictError('OFFICE_IN_USE', { opportunityCount });
    }

    await repo.remove(officeId);
  }

  return { listOffices, createOffice, updateOffice, deleteOffice };
}

export type CompanyOfficeService = ReturnType<typeof createCompanyOfficeService>;

// Exported standalone (not part of the deps-factory) so opportunity.service.ts
// can validate that an officeId belongs to the same company (BR-77) — a
// *.service.ts import is the sanctioned cross-file path; a *.repository.ts one
// is not (eslint.config.js).
export async function findOfficeById(officeId: string): Promise<CompanyOffice | null> {
  return repo.findById(officeId);
}
