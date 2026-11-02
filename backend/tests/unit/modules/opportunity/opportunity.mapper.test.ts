import { describe, expect, it } from 'vitest';
import { anOpportunity } from '../../../fixtures/opportunities.js';
import { toOpportunityDto, toOpportunityListItemDto } from '@/modules/opportunity/opportunity.mapper.js';

describe('toOpportunityDto', () => {
  it('exposes exactly the agreed fields', () => {
    const dto = toOpportunityDto(anOpportunity(), 0);
    expect(Object.keys(dto).sort()).toEqual(
      [
        'id', 'slug', 'companyId', 'title', 'description', 'responsibilities', 'requirements',
        'type', 'workMode', 'experienceLevel', 'office', 'locationText', 'skills', 'compensation',
        'headcount', 'skillCategoryId', 'educationRequirement', 'applicationDeadline', 'hiringManager', 'status', 'createdAt', 'updatedAt',
        'publishedAt', 'closedAt', 'archivedAt', 'applicationCount',
      ].sort(),
    );
  });

  it('office is null when officeId is unset', () => {
    const dto = toOpportunityDto(anOpportunity({ office: null, officeId: null }), 0);
    expect(dto.office).toBeNull();
  });

  it('hiringManager is null when unset', () => {
    const dto = toOpportunityDto(anOpportunity({ hiringManager: null, hiringManagerId: null }), 0);
    expect(dto.hiringManager).toBeNull();
  });

  it('maps skills with their nested skill and isRequired flag', () => {
    const opportunity = anOpportunity({
      skills: [
        {
          opportunityId: 'opportunity-1',
          skillId: 'skill-1',
          isRequired: true,
          skill: { id: 'skill-1', slug: 'typescript', name: 'TypeScript' },
        },
      ],
    });
    const dto = toOpportunityDto(opportunity, 0);
    expect(dto.skills).toEqual([
      { skill: { id: 'skill-1', slug: 'typescript', name: 'TypeScript' }, isRequired: true },
    ]);
  });

  it('compensation is null unless all four fields are present', () => {
    const partial = anOpportunity({ compensationMin: 100, compensationMax: 200 });
    expect(toOpportunityDto(partial, 0).compensation).toBeNull();
  });

  it('compensation is populated when all four fields are present', () => {
    const full = anOpportunity({
      compensationMin: 1_800_000,
      compensationMax: 2_600_000,
      compensationCurrency: 'INR',
      compensationPeriod: 'YEARLY',
    });
    expect(toOpportunityDto(full, 0).compensation).toEqual({
      min: 1_800_000,
      max: 2_600_000,
      currency: 'INR',
      period: 'YEARLY',
    });
  });

  it('carries the injected applicationCount', () => {
    expect(toOpportunityDto(anOpportunity(), 7).applicationCount).toBe(7);
  });
});

describe('toOpportunityListItemDto', () => {
  it('adds newApplicationCount on top of the base DTO fields', () => {
    const dto = toOpportunityListItemDto(anOpportunity(), 7, 2);
    expect(dto.applicationCount).toBe(7);
    expect(dto.newApplicationCount).toBe(2);
    expect(Object.keys(dto)).toContain('id');
  });
});
