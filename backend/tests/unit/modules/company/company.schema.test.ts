import { describe, expect, it } from 'vitest';
import {
  careerPageBody,
  companyIdParam,
  companyLogoObjectParam,
  createCompanyBody,
  createLogoUploadBody,
  listCompaniesQuery,
  updateCompanyBody,
} from '@/modules/company/company.schema.js';

const VALID_UUID = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';

describe('createCompanyBody', () => {
  const valid = { legalName: 'Orbit Commerce Private Limited', displayName: 'Orbit Commerce' };

  it('accepts the minimum required fields', () => {
    expect(createCompanyBody.safeParse(valid).success).toBe(true);
  });

  it('accepts every optional field with valid values', () => {
    const result = createCompanyBody.safeParse({
      ...valid,
      description: 'We hire through published proof.',
      industry: 'RETAIL',
      sizeBand: 'SIZE_51_200',
      website: 'https://orbitcommerce.example.com',
      foundedYear: 2019,
    });
    expect(result.success).toBe(true);
  });

  it('AC-4: rejects a legalName with no displayName', () => {
    expect(createCompanyBody.safeParse({ legalName: 'Orbit Commerce Private Limited' }).success).toBe(false);
  });

  it('rejects legalName shorter than 2 characters', () => {
    expect(createCompanyBody.safeParse({ ...valid, legalName: 'X' }).success).toBe(false);
  });

  it('rejects displayName longer than 120 characters', () => {
    expect(createCompanyBody.safeParse({ ...valid, displayName: 'x'.repeat(121) }).success).toBe(false);
  });

  it('rejects description longer than 4000 characters', () => {
    expect(createCompanyBody.safeParse({ ...valid, description: 'x'.repeat(4001) }).success).toBe(false);
  });

  it('AC-5: rejects foundedYear before 1800', () => {
    expect(createCompanyBody.safeParse({ ...valid, foundedYear: 1750 }).success).toBe(false);
  });

  it('rejects foundedYear after the current year', () => {
    expect(createCompanyBody.safeParse({ ...valid, foundedYear: new Date().getFullYear() + 1 }).success).toBe(false);
  });

  it('rejects a non-https website', () => {
    expect(createCompanyBody.safeParse({ ...valid, website: 'http://orbitcommerce.example.com' }).success).toBe(
      false,
    );
  });

  it('rejects an unrecognised industry', () => {
    expect(createCompanyBody.safeParse({ ...valid, industry: 'ASTROLOGY' }).success).toBe(false);
  });

  it('rejects a client-supplied slug (.strict())', () => {
    expect(createCompanyBody.safeParse({ ...valid, slug: 'orbit-commerce' }).success).toBe(false);
  });

  it('rejects a client-supplied verificationStatus (.strict())', () => {
    expect(createCompanyBody.safeParse({ ...valid, verificationStatus: 'VERIFIED' }).success).toBe(false);
  });
});

describe('updateCompanyBody', () => {
  it('accepts an empty object — every field optional', () => {
    expect(updateCompanyBody.safeParse({}).success).toBe(true);
  });

  it('accepts a single field', () => {
    expect(updateCompanyBody.safeParse({ displayName: 'New Name' }).success).toBe(true);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(updateCompanyBody.safeParse({ nickname: 'Orbit' }).success).toBe(false);
  });

  it('accepts brandColor as a valid hex color (api/company.md §1: "plus brandColor")', () => {
    expect(updateCompanyBody.safeParse({ brandColor: '#72a8ff' }).success).toBe(true);
  });

  it('AC-5: rejects a non-hex brandColor', () => {
    expect(updateCompanyBody.safeParse({ brandColor: 'blue' }).success).toBe(false);
  });
});

describe('companyIdParam', () => {
  it('accepts a valid uuid', () => {
    expect(companyIdParam.safeParse({ companyId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid', () => {
    expect(companyIdParam.safeParse({ companyId: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('companyLogoObjectParam', () => {
  it('accepts two valid uuids', () => {
    expect(companyLogoObjectParam.safeParse({ companyId: VALID_UUID, objectId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid objectId', () => {
    expect(companyLogoObjectParam.safeParse({ companyId: VALID_UUID, objectId: 'nope' }).success).toBe(false);
  });
});

describe('createLogoUploadBody', () => {
  const valid = { filename: 'logo.png', mimeType: 'image/png', sizeBytes: 1024 };

  it('accepts a valid upload request', () => {
    expect(createLogoUploadBody.safeParse(valid).success).toBe(true);
  });

  it('rejects an empty filename', () => {
    expect(createLogoUploadBody.safeParse({ ...valid, filename: '' }).success).toBe(false);
  });

  it('rejects a filename over 255 characters', () => {
    expect(createLogoUploadBody.safeParse({ ...valid, filename: 'x'.repeat(256) }).success).toBe(false);
  });

  it('rejects a non-positive sizeBytes', () => {
    expect(createLogoUploadBody.safeParse({ ...valid, sizeBytes: 0 }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(createLogoUploadBody.safeParse({ ...valid, purpose: 'AVATAR' }).success).toBe(false);
  });
});

describe('careerPageBody', () => {
  it('accepts an empty object — every field optional', () => {
    expect(careerPageBody.safeParse({}).success).toBe(true);
  });

  it('accepts all three fields together', () => {
    const result = careerPageBody.safeParse({
      careerHeadline: 'Build your proof with us',
      careerAbout: 'We hire on evidence.',
      isCareerPageLive: true,
    });
    expect(result.success).toBe(true);
  });

  it('VR-63: rejects careerHeadline over 160 characters', () => {
    expect(careerPageBody.safeParse({ careerHeadline: 'x'.repeat(161) }).success).toBe(false);
  });

  it('VR-64: rejects careerAbout over 4000 characters', () => {
    expect(careerPageBody.safeParse({ careerAbout: 'x'.repeat(4001) }).success).toBe(false);
  });

  it('rejects HTML in careerAbout (global rule: long-form fields are Markdown)', () => {
    expect(careerPageBody.safeParse({ careerAbout: '<script>alert(1)</script>' }).success).toBe(false);
  });

  it('rejects a non-boolean isCareerPageLive', () => {
    expect(careerPageBody.safeParse({ isCareerPageLive: 'true' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(careerPageBody.safeParse({ brandColor: '#72a8ff' }).success).toBe(false);
  });
});

describe('listCompaniesQuery', () => {
  it('defaults limit to 20', () => {
    const result = listCompaniesQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.limit).toBe(20);
  });

  it('rejects limit above 100', () => {
    expect(listCompaniesQuery.safeParse({ limit: '101' }).success).toBe(false);
  });
});
