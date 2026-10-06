import type { CompanyWithAdminRelations } from './admin-company.repository.js';

export interface AdminCompanyDto {
  id: string;
  slug: string;
  displayName: string;
  legalName: string;
  industry: CompanyWithAdminRelations['industry'];
  verificationStatus: CompanyWithAdminRelations['verificationStatus'];
  isSuspended: boolean;
  createdAt: Date;
  counts: {
    members: number;
    opportunities: number;
    publishedOpportunities: number;
    applications: number;
  };
  owner: { id: string; displayName: string; email: string } | null;
}

export interface AdminCompanyCounts {
  opportunities: number;
  publishedOpportunities: number;
  applications: number;
}

export function toAdminCompanyDto(company: CompanyWithAdminRelations, extraCounts: AdminCompanyCounts): AdminCompanyDto {
  const owner = company.members[0]?.user;
  return {
    id: company.id,
    slug: company.slug,
    displayName: company.displayName,
    legalName: company.legalName,
    industry: company.industry,
    verificationStatus: company.verificationStatus,
    isSuspended: company.isSuspended,
    createdAt: company.createdAt,
    counts: {
      members: company._count.members,
      opportunities: extraCounts.opportunities,
      publishedOpportunities: extraCounts.publishedOpportunities,
      applications: extraCounts.applications,
    },
    owner: owner ? { id: owner.id, displayName: owner.displayName, email: owner.email } : null,
  };
}
