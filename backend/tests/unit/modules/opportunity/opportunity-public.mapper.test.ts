import { describe, expect, it } from 'vitest';
import { aPublicOpportunity } from '../../../fixtures/public-opportunities.js';
import { toPublicListItemDto, toPublicDetailDto } from '@/modules/opportunity/opportunity-public.mapper.js';

describe('toPublicListItemDto', () => {
  it('exposes exactly the agreed fields — never id, companyId, hiringManagerId, or applicationCount', () => {
    const dto = toPublicListItemDto(aPublicOpportunity(), null);
    expect(Object.keys(dto).sort()).toEqual(
      [
        'slug', 'title', 'type', 'workMode', 'experienceLevel', 'location', 'compensation',
        'skills', 'applicationDeadline', 'publishedAt', 'company', 'description', 'headcount',
      ].sort(),
    );
    expect(dto).not.toHaveProperty('id');
    expect(dto).not.toHaveProperty('companyId');
    expect(dto).not.toHaveProperty('hiringManagerId');
    expect(dto).not.toHaveProperty('applicationCount');
    expect(dto).not.toHaveProperty('createdAt');
    expect(dto).not.toHaveProperty('updatedAt');
  });

  it('carries the description and number of openings shown on list cards', () => {
    const dto = toPublicListItemDto(aPublicOpportunity({ description: 'Full description', headcount: 3 }), null);
    expect(dto).toMatchObject({ description: 'Full description', headcount: 3 });
  });

  it('location is null when there is no office (REMOTE)', () => {
    const dto = toPublicListItemDto(aPublicOpportunity({ office: null }), null);
    expect(dto.location).toBeNull();
  });

  it('location carries city/region/country when an office is present, no street address', () => {
    const opportunity = aPublicOpportunity({ office: { city: 'Bengaluru', region: 'Karnataka', country: 'IN' } });
    const dto = toPublicListItemDto(opportunity, null);
    expect(dto.location).toEqual({ city: 'Bengaluru', region: 'Karnataka', country: 'IN' });
  });

  it('compensation is null unless all four fields are present', () => {
    const dto = toPublicListItemDto(aPublicOpportunity({ compensationMin: 100 }), null);
    expect(dto.compensation).toBeNull();
  });

  it('company.isVerified is always true — only VERIFIED companies ever reach this mapper', () => {
    const dto = toPublicListItemDto(aPublicOpportunity(), null);
    expect(dto.company).not.toHaveProperty('isVerified');
  });

  it('carries the resolved logoUrl', () => {
    const dto = toPublicListItemDto(aPublicOpportunity(), 'https://cdn.example.com/logo.png');
    expect(dto.company.logoUrl).toBe('https://cdn.example.com/logo.png');
  });

  it('maps skills without ids', () => {
    const opportunity = aPublicOpportunity({
      skills: [{ opportunityId: 'opportunity-1', skillId: 's1', isRequired: true, skill: { slug: 'typescript', name: 'TypeScript' } }],
    });
    const dto = toPublicListItemDto(opportunity, null);
    expect(dto.skills).toEqual([{ slug: 'typescript', name: 'TypeScript', isRequired: true }]);
  });
});

describe('toPublicDetailDto', () => {
  it('adds description/responsibilities/requirements/headcount/viewer on top of the list fields', () => {
    const opportunity = aPublicOpportunity({ description: 'Full description', headcount: 3 });
    const dto = toPublicDetailDto(opportunity, null, { hasApplied: true, applicationId: 'a1', applicationStage: 'APPLIED' });

    expect(dto.description).toBe('Full description');
    expect(dto.headcount).toBe(3);
    expect(dto.viewer).toEqual({ hasApplied: true, applicationId: 'a1', applicationStage: 'APPLIED' });
    // The one deliberate exception to "never present id" (opportunity-public.mapper.ts) —
    // POST /opportunities/:opportunityId/applications has no slug-based alternative,
    // so the detail view (unlike the list view) must carry the real id.
    expect(dto).toHaveProperty('id', opportunity.id);
  });

  it('viewer is null for an anonymous caller', () => {
    const dto = toPublicDetailDto(aPublicOpportunity(), null, null);
    expect(dto.viewer).toBeNull();
  });
});
