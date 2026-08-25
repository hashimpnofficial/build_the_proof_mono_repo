import { describe, expect, it } from 'vitest';
import { aCompany } from '../../../fixtures/companies.js';
import { toCompanyDto } from '@/modules/company/company.mapper.js';

describe('toCompanyDto', () => {
  it('exposes exactly the agreed fields (api/company.md §1)', () => {
    const dto = toCompanyDto(aCompany(), 1, 'OWNER', null);
    expect(Object.keys(dto).sort()).toEqual(
      [
        'id', 'slug', 'legalName', 'displayName', 'description', 'industry', 'sizeBand',
        'website', 'foundedYear', 'logoUrl', 'brandColor', 'careerHeadline', 'careerAbout',
        'isCareerPageLive', 'verificationStatus', 'verifiedAt', 'isSuspended', 'createdAt',
        'updatedAt', 'memberCount', 'yourRole',
      ].sort(),
    );
  });

  it('never leaks the raw entity — id/legalName aside, values are drawn field by field', () => {
    const company = aCompany({ legalName: 'Orbit Commerce Private Limited', displayName: 'Orbit Commerce' });
    const dto = toCompanyDto(company, 3, 'ADMIN', null);
    expect(dto.legalName).toBe('Orbit Commerce Private Limited');
    expect(dto.memberCount).toBe(3);
    expect(dto.yourRole).toBe('ADMIN');
  });

  it('logoUrl passes through whatever the service resolved — the mapper never resolves it itself', () => {
    const withLogo = toCompanyDto(aCompany({ logoObjectId: 'obj-1' }), 1, 'OWNER', 'https://cdn.example.com/logo.png');
    expect(withLogo.logoUrl).toBe('https://cdn.example.com/logo.png');

    const withoutLogo = toCompanyDto(aCompany({ logoObjectId: null }), 1, 'OWNER', null);
    expect(withoutLogo.logoUrl).toBeNull();
  });

  it('yourRole is null for a non-member (e.g. a platform admin viewing without membership)', () => {
    const dto = toCompanyDto(aCompany(), 1, null, null);
    expect(dto.yourRole).toBeNull();
  });
});
