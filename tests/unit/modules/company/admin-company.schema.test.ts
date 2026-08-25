import { describe, expect, it } from 'vitest';
import { listAdminCompaniesQuery } from '@/modules/company/admin-company.schema.js';

describe('listAdminCompaniesQuery', () => {
  it('accepts an empty query with sensible defaults', () => {
    const result = listAdminCompaniesQuery.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(20);
      expect(result.data.sort).toBe('createdAt');
      expect(result.data.order).toBe('desc');
    }
  });

  it('VR-124: rejects a limit above 100', () => {
    expect(listAdminCompaniesQuery.safeParse({ limit: '101' }).success).toBe(false);
  });

  it('VR-124: rejects a limit below 1', () => {
    expect(listAdminCompaniesQuery.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('VR-126: rejects an unrecognised sort value', () => {
    expect(listAdminCompaniesQuery.safeParse({ sort: 'legalName' }).success).toBe(false);
  });

  it('VR-127: rejects an unrecognised order value', () => {
    expect(listAdminCompaniesQuery.safeParse({ order: 'sideways' }).success).toBe(false);
  });

  it('VR-128: rejects q shorter than 2 characters', () => {
    expect(listAdminCompaniesQuery.safeParse({ q: 'o' }).success).toBe(false);
  });

  it('VR-128: rejects q longer than 100 characters', () => {
    expect(listAdminCompaniesQuery.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
  });

  it('VR-131: rejects an unrecognized parameter', () => {
    expect(listAdminCompaniesQuery.safeParse({ status: 'PENDING' }).success).toBe(false);
  });

  it('normalizes a single verificationStatus value into an array', () => {
    const result = listAdminCompaniesQuery.safeParse({ verificationStatus: 'PENDING' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.verificationStatus).toEqual(['PENDING']);
  });

  it('accepts a repeatable verificationStatus (array)', () => {
    const result = listAdminCompaniesQuery.safeParse({ verificationStatus: ['PENDING', 'VERIFIED'] });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.verificationStatus).toEqual(['PENDING', 'VERIFIED']);
  });

  it('rejects an unrecognised verificationStatus', () => {
    expect(listAdminCompaniesQuery.safeParse({ verificationStatus: 'ARCHIVED' }).success).toBe(false);
  });

  it('coerces isSuspended from a query string to a boolean', () => {
    const truthy = listAdminCompaniesQuery.safeParse({ isSuspended: 'true' });
    expect(truthy.success).toBe(true);
    if (truthy.success) expect(truthy.data.isSuspended).toBe(true);

    const falsy = listAdminCompaniesQuery.safeParse({ isSuspended: 'false' });
    expect(falsy.success).toBe(true);
    if (falsy.success) expect(falsy.data.isSuspended).toBe(false);
  });

  it('rejects a non-boolean-shaped isSuspended', () => {
    expect(listAdminCompaniesQuery.safeParse({ isSuspended: 'yes' }).success).toBe(false);
  });

  it('accepts a recognised industry', () => {
    expect(listAdminCompaniesQuery.safeParse({ industry: 'RETAIL' }).success).toBe(true);
  });

  it('rejects an unrecognised industry', () => {
    expect(listAdminCompaniesQuery.safeParse({ industry: 'ASTROLOGY' }).success).toBe(false);
  });
});
