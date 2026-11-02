import type { ExperienceLevel, OpportunityStatus, OpportunityType, WorkMode } from '@prisma/client';
import type { OpportunityWithRelations } from './opportunity.repository.js';

export interface OpportunityDto {
  id: string;
  slug: string;
  companyId: string;
  title: string;
  description: string | null;
  responsibilities: string | null;
  requirements: string | null;
  type: OpportunityType;
  workMode: WorkMode;
  experienceLevel: ExperienceLevel;
  office: { id: string; label: string; city: string; country: string } | null;
  locationText: string | null;
  skills: Array<{ skill: { id: string; slug: string; name: string }; isRequired: boolean }>;
  compensation: { min: number; max: number; currency: string; period: string } | null;
  headcount: number;
  skillCategoryId: string | null;
  educationRequirement: string | null;
  applicationDeadline: Date | null;
  hiringManager: { id: string; displayName: string } | null;
  status: OpportunityStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  closedAt: Date | null;
  archivedAt: Date | null;
  applicationCount: number;
}

export function toOpportunityDto(opportunity: OpportunityWithRelations, applicationCount: number): OpportunityDto {
  const { compensationMin, compensationMax, compensationCurrency, compensationPeriod } = opportunity;
  return {
    id: opportunity.id,
    slug: opportunity.slug,
    companyId: opportunity.companyId,
    title: opportunity.title,
    description: opportunity.description,
    responsibilities: opportunity.responsibilities,
    requirements: opportunity.requirements,
    type: opportunity.type,
    workMode: opportunity.workMode,
    experienceLevel: opportunity.experienceLevel,
    office: opportunity.office
      ? { id: opportunity.office.id, label: opportunity.office.label, city: opportunity.office.city, country: opportunity.office.country }
      : null,
    locationText: opportunity.locationText,
    skills: opportunity.skills.map((s) => ({
      skill: { id: s.skill.id, slug: s.skill.slug, name: s.skill.name },
      isRequired: s.isRequired,
    })),
    compensation:
      compensationMin !== null && compensationMax !== null && compensationCurrency !== null && compensationPeriod !== null
        ? { min: compensationMin, max: compensationMax, currency: compensationCurrency, period: compensationPeriod }
        : null,
    headcount: opportunity.headcount,
    skillCategoryId: opportunity.skillCategoryId,
    educationRequirement: opportunity.educationRequirement,
    applicationDeadline: opportunity.applicationDeadline,
    hiringManager: opportunity.hiringManager
      ? { id: opportunity.hiringManager.id, displayName: opportunity.hiringManager.displayName }
      : null,
    status: opportunity.status,
    createdAt: opportunity.createdAt,
    updatedAt: opportunity.updatedAt,
    publishedAt: opportunity.publishedAt,
    closedAt: opportunity.closedAt,
    archivedAt: opportunity.archivedAt,
    applicationCount,
  };
}

export interface OpportunityListItemDto extends OpportunityDto {
  newApplicationCount: number;
}

export function toOpportunityListItemDto(
  opportunity: OpportunityWithRelations,
  applicationCount: number,
  newApplicationCount: number,
): OpportunityListItemDto {
  return { ...toOpportunityDto(opportunity, applicationCount), newApplicationCount };
}
