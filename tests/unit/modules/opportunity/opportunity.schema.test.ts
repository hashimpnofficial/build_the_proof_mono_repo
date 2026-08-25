import { describe, expect, it } from 'vitest';
import {
  companyIdParam,
  createOpportunityBody,
  listOpportunitiesQuery,
  opportunityIdParam,
  putSkillsBody,
  updateOpportunityBody,
} from '@/modules/opportunity/opportunity.schema.js';

const VALID_UUID = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';
const OTHER_UUID = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d';

const VALID: Record<string, unknown> = {
  title: 'Backend Engineer',
  type: 'FULL_TIME',
  workMode: 'HYBRID',
  experienceLevel: 'MID',
};

describe('createOpportunityBody', () => {
  it('accepts the minimum required fields', () => {
    expect(createOpportunityBody.safeParse(VALID).success).toBe(true);
  });

  it('defaults headcount to 1', () => {
    const result = createOpportunityBody.safeParse(VALID);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.headcount).toBe(1);
  });

  it('VR-89: rejects a title under 5 characters', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, title: 'Dev' }).success).toBe(false);
  });

  it('VR-89: rejects a title over 160 characters', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, title: 'x'.repeat(161) }).success).toBe(false);
  });

  it('VR-90: rejects an unknown type', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, type: 'CO_FOUNDER' }).success).toBe(false);
  });

  it('VR-91: rejects an unknown workMode', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, workMode: 'FROM_MARS' }).success).toBe(false);
  });

  it('VR-92: rejects an unknown experienceLevel', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, experienceLevel: 'GURU' }).success).toBe(false);
  });

  it('VR-96: rejects a non-uuid officeId', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, officeId: 'nope' }).success).toBe(false);
  });

  it('VR-95: rejects more than 20 skills', () => {
    const skills = Array.from({ length: 21 }, (_, i) => ({ skillId: VALID_UUID, isRequired: true, _: i }));
    expect(createOpportunityBody.safeParse({ ...VALID, skills }).success).toBe(false);
  });

  it('rejects duplicate skillIds', () => {
    const skills = [
      { skillId: VALID_UUID, isRequired: true },
      { skillId: VALID_UUID, isRequired: false },
    ];
    expect(createOpportunityBody.safeParse({ ...VALID, skills }).success).toBe(false);
  });

  it('accepts distinct skillIds and defaults isRequired to true', () => {
    const result = createOpportunityBody.safeParse({
      ...VALID,
      skills: [{ skillId: VALID_UUID }, { skillId: OTHER_UUID, isRequired: false }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.skills).toEqual([
        { skillId: VALID_UUID, isRequired: true },
        { skillId: OTHER_UUID, isRequired: false },
      ]);
    }
  });

  it('VR-98: accepts positive compensation fields', () => {
    expect(
      createOpportunityBody.safeParse({
        ...VALID,
        compensationMin: 1_800_000,
        compensationMax: 2_600_000,
        compensationCurrency: 'inr',
        compensationPeriod: 'YEARLY',
      }).success,
    ).toBe(true);
  });

  it('VR-99: uppercases a lowercase currency code', () => {
    const result = createOpportunityBody.safeParse({ ...VALID, compensationCurrency: 'inr' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.compensationCurrency).toBe('INR');
  });

  it('VR-99: rejects a currency code that is not 3 characters', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, compensationCurrency: 'RUPEE' }).success).toBe(false);
  });

  it('VR-101: rejects headcount of 0', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, headcount: 0 }).success).toBe(false);
  });

  it('VR-101: rejects headcount over 999', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, headcount: 1000 }).success).toBe(false);
  });

  it('VR-102: coerces an ISO date string for applicationDeadline', () => {
    const result = createOpportunityBody.safeParse({ ...VALID, applicationDeadline: '2026-09-30T23:59:59.000Z' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.applicationDeadline).toBeInstanceOf(Date);
  });

  it('VR-103: rejects a non-uuid hiringManagerId', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, hiringManagerId: 'nope' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(createOpportunityBody.safeParse({ ...VALID, companyId: VALID_UUID }).success).toBe(false);
  });
});

describe('updateOpportunityBody', () => {
  it('accepts an empty object — every field optional', () => {
    expect(updateOpportunityBody.safeParse({}).success).toBe(true);
  });

  it('rejects a skills key — replacement goes through PUT .../skills instead', () => {
    expect(updateOpportunityBody.safeParse({ skills: [] }).success).toBe(false);
  });

  it('accepts a lone title within bounds', () => {
    expect(updateOpportunityBody.safeParse({ title: 'Senior Backend Engineer' }).success).toBe(true);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(updateOpportunityBody.safeParse({ nickname: 'Role' }).success).toBe(false);
  });
});

describe('putSkillsBody', () => {
  it('accepts a valid skills array', () => {
    expect(putSkillsBody.safeParse({ skills: [{ skillId: VALID_UUID, isRequired: true }] }).success).toBe(true);
  });

  it('accepts an empty skills array', () => {
    expect(putSkillsBody.safeParse({ skills: [] }).success).toBe(true);
  });

  it('rejects more than 20 skills', () => {
    const skills = Array.from({ length: 21 }, () => ({ skillId: VALID_UUID }));
    expect(putSkillsBody.safeParse({ skills }).success).toBe(false);
  });
});

describe('companyIdParam / opportunityIdParam', () => {
  it('accepts a valid companyId', () => {
    expect(companyIdParam.safeParse({ companyId: VALID_UUID }).success).toBe(true);
  });

  it('accepts a valid id (path segment is :id, not :opportunityId)', () => {
    expect(opportunityIdParam.safeParse({ id: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid id', () => {
    expect(opportunityIdParam.safeParse({ id: 'nope' }).success).toBe(false);
  });
});

describe('listOpportunitiesQuery', () => {
  it('defaults sort to createdAt and limit to 20', () => {
    const result = listOpportunitiesQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sort).toBe('createdAt');
      expect(result.data.limit).toBe(20);
    }
  });

  it('normalizes a single repeated value (status) into an array', () => {
    const result = listOpportunitiesQuery.safeParse({ status: 'PUBLISHED' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.status).toEqual(['PUBLISHED']);
  });

  it('keeps multiple repeated values (type) as an array', () => {
    const result = listOpportunitiesQuery.safeParse({ type: ['INTERNSHIP', 'GRADUATE'] });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.type).toEqual(['INTERNSHIP', 'GRADUATE']);
  });

  it('rejects a q shorter than 2 characters', () => {
    expect(listOpportunitiesQuery.safeParse({ q: 'a' }).success).toBe(false);
  });

  it('rejects an unknown sort value', () => {
    expect(listOpportunitiesQuery.safeParse({ sort: 'popularity' }).success).toBe(false);
  });

  it('coerces limit from a query string', () => {
    const result = listOpportunitiesQuery.safeParse({ limit: '50' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.limit).toBe(50);
  });

  it('rejects limit over 100', () => {
    expect(listOpportunitiesQuery.safeParse({ limit: '101' }).success).toBe(false);
  });
});
