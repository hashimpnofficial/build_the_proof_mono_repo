import type { ExperienceLevel, OpportunityType, WorkMode } from '@prisma/client';
import type { PublicOpportunity } from './opportunity.repository.js';

export interface ViewerContext {
  hasApplied: boolean;
  applicationId: string;
  applicationStage: string;
}

// Never present here: id, companyId, hiringManagerId (+ name), applicationCount,
// internal notes, the office street address, createdAt/updatedAt
// (api/opportunities.md §3 "Never present in a public response") — an
// explicit field list, never a spread of the entity (technical-design.md §4).
export interface PublicOpportunityListItemDto {
  slug: string;
  title: string;
  type: OpportunityType;
  workMode: WorkMode;
  experienceLevel: ExperienceLevel;
  location: { city: string; region: string | null; country: string } | null;
  compensation: { min: number; max: number; currency: string; period: string } | null;
  skills: Array<{ slug: string; name: string; isRequired: boolean }>;
  applicationDeadline: Date | null;
  publishedAt: Date;
  company: { slug: string; displayName: string; logoUrl: string | null };
  description: string | null;
  headcount: number;
}

function baseFields(opportunity: PublicOpportunity, logoUrl: string | null): PublicOpportunityListItemDto {
  const { compensationMin, compensationMax, compensationCurrency, compensationPeriod } = opportunity;
  return {
    slug: opportunity.slug,
    title: opportunity.title,
    type: opportunity.type,
    workMode: opportunity.workMode,
    experienceLevel: opportunity.experienceLevel,
    location: opportunity.office
      ? { city: opportunity.office.city, region: opportunity.office.region, country: opportunity.office.country }
      : null,
    compensation:
      compensationMin !== null && compensationMax !== null && compensationCurrency !== null && compensationPeriod !== null
        ? { min: compensationMin, max: compensationMax, currency: compensationCurrency, period: compensationPeriod }
        : null,
    skills: opportunity.skills.map((s) => ({ slug: s.skill.slug, name: s.skill.name, isRequired: s.isRequired })),
    applicationDeadline: opportunity.applicationDeadline,
    // Never null here: only PUBLISHED rows reach this mapper, and publish()
    // always sets publishedAt.
    publishedAt: opportunity.publishedAt as Date,
    // Always true: findManyPublic/findPublicBySlug only ever return opportunities
    // from a company at verificationStatus VERIFIED.
    company: { slug: opportunity.company.slug, displayName: opportunity.company.displayName, logoUrl },
    description: opportunity.description,
    headcount: opportunity.headcount,
  };
}

export function toPublicListItemDto(opportunity: PublicOpportunity, logoUrl: string | null): PublicOpportunityListItemDto {
  return baseFields(opportunity, logoUrl);
}

export interface PublicOpportunityDetailDto extends PublicOpportunityListItemDto {
  // The one exception to "never present id" — a builder viewing the detail
  // page has no other way to address POST /opportunities/:opportunityId/applications,
  // and the row is already fully addressable via slug+companySlug, so the
  // UUID adds no new enumeration surface.
  id: string;
  responsibilities: string | null;
  requirements: string | null;
  educationRequirement: string | null;
  category: { slug: string; name: string } | null;
  viewer: ViewerContext | null;
}

export function toPublicDetailDto(
  opportunity: PublicOpportunity,
  logoUrl: string | null,
  viewer: ViewerContext | null,
): PublicOpportunityDetailDto {
  return {
    ...baseFields(opportunity, logoUrl),
    id: opportunity.id,
    responsibilities: opportunity.responsibilities,
    requirements: opportunity.requirements,
    educationRequirement: opportunity.educationRequirement,
    category: opportunity.skillCategory,
    viewer,
  };
}
