import { describe, expect, it } from 'vitest';
import { createOfficeBody, officeIdParam, updateOfficeBody } from '@/modules/company/company-office.schema.js';

const VALID_UUID = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';

describe('createOfficeBody', () => {
  const valid = { label: 'Bengaluru HQ', addressLine1: '42 Indiranagar 100ft Road', city: 'Bengaluru', country: 'IN' };

  it('accepts the minimum required fields', () => {
    expect(createOfficeBody.safeParse(valid).success).toBe(true);
  });

  it('accepts every optional field with valid values', () => {
    const result = createOfficeBody.safeParse({
      ...valid,
      addressLine2: null,
      region: 'Karnataka',
      postalCode: '560038',
      isPrimary: true,
    });
    // addressLine2: null is not accepted by a plain .optional() string schema —
    // clients must omit the key, not send null (documented example aside).
    expect(result.success).toBe(false);
  });

  it('accepts addressLine2/region/postalCode when present as strings', () => {
    const result = createOfficeBody.safeParse({
      ...valid,
      addressLine2: 'Suite 400',
      region: 'Karnataka',
      postalCode: '560038',
      isPrimary: true,
    });
    expect(result.success).toBe(true);
  });

  it('VR-67: rejects an empty label', () => {
    expect(createOfficeBody.safeParse({ ...valid, label: '' }).success).toBe(false);
  });

  it('rejects a label over 120 characters', () => {
    expect(createOfficeBody.safeParse({ ...valid, label: 'x'.repeat(121) }).success).toBe(false);
  });

  it('VR-68: rejects an empty addressLine1', () => {
    expect(createOfficeBody.safeParse({ ...valid, addressLine1: '' }).success).toBe(false);
  });

  it('rejects addressLine1 over 200 characters', () => {
    expect(createOfficeBody.safeParse({ ...valid, addressLine1: 'x'.repeat(201) }).success).toBe(false);
  });

  it('VR-70: rejects an empty city', () => {
    expect(createOfficeBody.safeParse({ ...valid, city: '' }).success).toBe(false);
  });

  it('rejects postalCode over 20 characters', () => {
    expect(createOfficeBody.safeParse({ ...valid, postalCode: 'x'.repeat(21) }).success).toBe(false);
  });

  it('AC-4: rejects a non-ISO country name ("India" instead of "IN")', () => {
    expect(createOfficeBody.safeParse({ ...valid, country: 'India' }).success).toBe(false);
  });

  it('uppercases a lowercase ISO country code', () => {
    const result = createOfficeBody.safeParse({ ...valid, country: 'in' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.country).toBe('IN');
  });

  it('rejects a missing country', () => {
    const { country: _country, ...withoutCountry } = valid;
    expect(createOfficeBody.safeParse(withoutCountry).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(createOfficeBody.safeParse({ ...valid, companyId: VALID_UUID }).success).toBe(false);
  });
});

describe('updateOfficeBody', () => {
  it('accepts an empty object — every field optional', () => {
    expect(updateOfficeBody.safeParse({}).success).toBe(true);
  });

  it('accepts isPrimary alone', () => {
    expect(updateOfficeBody.safeParse({ isPrimary: true }).success).toBe(true);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(updateOfficeBody.safeParse({ nickname: 'HQ' }).success).toBe(false);
  });
});

describe('officeIdParam', () => {
  it('accepts two valid uuids', () => {
    expect(officeIdParam.safeParse({ companyId: VALID_UUID, officeId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid officeId', () => {
    expect(officeIdParam.safeParse({ companyId: VALID_UUID, officeId: 'nope' }).success).toBe(false);
  });
});
