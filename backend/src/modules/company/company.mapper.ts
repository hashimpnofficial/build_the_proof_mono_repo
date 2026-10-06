import type { Company, CompanyRole } from '@prisma/client';

// A new object with an explicit field list — never a spread of the entity
// (technical-design.md §4). logoUrl is resolved by the service (company.service.ts's
// resolveLogo) and passed in — the mapper stays pure/sync and never touches storage.
export interface CompanyDto {
  id: string;
  slug: string;
  legalName: string;
  displayName: string;
  description: string | null;
  industry: Company['industry'];
  sizeBand: Company['sizeBand'];
  website: string | null;
  foundedYear: number | null;
  logoUrl: string | null;
  brandColor: string | null;
  careerHeadline: string | null;
  careerAbout: string | null;
  isCareerPageLive: boolean;
  verificationStatus: Company['verificationStatus'];
  verifiedAt: Date | null;
  isSuspended: boolean;
  createdAt: Date;
  updatedAt: Date;
  memberCount: number;
  yourRole: CompanyRole | null;
}

export function toCompanyDto(
  company: Company,
  memberCount: number,
  yourRole: CompanyRole | null,
  logoUrl: string | null,
): CompanyDto {
  return {
    id: company.id,
    slug: company.slug,
    legalName: company.legalName,
    displayName: company.displayName,
    description: company.description,
    industry: company.industry,
    sizeBand: company.sizeBand,
    website: company.website,
    foundedYear: company.foundedYear,
    logoUrl,
    brandColor: company.brandColor,
    careerHeadline: company.careerHeadline,
    careerAbout: company.careerAbout,
    isCareerPageLive: company.isCareerPageLive,
    verificationStatus: company.verificationStatus,
    verifiedAt: company.verifiedAt,
    isSuspended: company.isSuspended,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
    memberCount,
    yourRole,
  };
}
