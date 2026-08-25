import { describe, expect, it } from 'vitest';
import {
  listPublicOpportunitiesQuery,
  publicOpportunityDetailParams,
} from '@/modules/opportunity/opportunity-public.schema.js';

describe('listPublicOpportunitiesQuery', () => {
  it('defaults sort to publishedAt and limit to 20', () => {
    const result = listPublicOpportunitiesQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sort).toBe('publishedAt');
      expect(result.data.limit).toBe(20);
    }
  });

  it('normalizes a single repeated value (type) into an array', () => {
    const result = listPublicOpportunitiesQuery.safeParse({ type: 'INTERNSHIP' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.type).toEqual(['INTERNSHIP']);
  });

  it('keeps multiple repeated values (skillSlug) as an array', () => {
    const result = listPublicOpportunitiesQuery.safeParse({ skillSlug: ['typescript', 'postgresql'] });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.skillSlug).toEqual(['typescript', 'postgresql']);
  });

  it('uppercases a lowercase country code', () => {
    const result = listPublicOpportunitiesQuery.safeParse({ country: 'in' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.country).toBe('IN');
  });

  it('rejects a q shorter than 2 characters', () => {
    expect(listPublicOpportunitiesQuery.safeParse({ q: 'a' }).success).toBe(false);
  });

  it('rejects an unknown sort value', () => {
    expect(listPublicOpportunitiesQuery.safeParse({ sort: 'title' }).success).toBe(false);
  });

  it('accepts applicationDeadline as a sort value', () => {
    expect(listPublicOpportunitiesQuery.safeParse({ sort: 'applicationDeadline' }).success).toBe(true);
  });

  it('rejects an unrecognized query parameter (.strict())', () => {
    expect(listPublicOpportunitiesQuery.safeParse({ status: 'PUBLISHED' }).success).toBe(false);
  });
});

describe('publicOpportunityDetailParams', () => {
  it('accepts two valid slugs', () => {
    expect(publicOpportunityDetailParams.safeParse({ companySlug: 'orbit-commerce', slug: 'backend-engineer' }).success).toBe(
      true,
    );
  });

  it('rejects a non-slug companySlug', () => {
    expect(publicOpportunityDetailParams.safeParse({ companySlug: 'Orbit Commerce', slug: 'backend-engineer' }).success).toBe(
      false,
    );
  });
});
