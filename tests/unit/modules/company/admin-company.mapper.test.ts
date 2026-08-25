import { describe, expect, it } from 'vitest';
import { aCompany } from '../../../fixtures/companies.js';
import { toAdminCompanyDto } from '@/modules/company/admin-company.mapper.js';
import type { CompanyWithAdminRelations } from '@/modules/company/admin-company.repository.js';

function aRow(overrides: Partial<CompanyWithAdminRelations> = {}): CompanyWithAdminRelations {
  return {
    ...aCompany(),
    _count: { members: 1 },
    members: [{ user: { id: 'u1', displayName: 'Ravi Kulkarni', email: 'ravi@example.com' } }],
    ...overrides,
  };
}

describe('toAdminCompanyDto', () => {
  it('exposes exactly the agreed fields (api/company.md §7)', () => {
    const dto = toAdminCompanyDto(aRow(), { opportunities: 0, publishedOpportunities: 0, applications: 0 });
    expect(Object.keys(dto).sort()).toEqual(
      ['id', 'slug', 'displayName', 'legalName', 'industry', 'verificationStatus', 'isSuspended', 'createdAt', 'counts', 'owner'].sort(),
    );
    expect(Object.keys(dto.counts).sort()).toEqual(
      ['members', 'opportunities', 'publishedOpportunities', 'applications'].sort(),
    );
  });

  it('draws the member count from _count and the injected opportunity/application counts', () => {
    const dto = toAdminCompanyDto(aRow({ _count: { members: 4 } }), {
      opportunities: 3,
      publishedOpportunities: 2,
      applications: 41,
    });
    expect(dto.counts).toEqual({ members: 4, opportunities: 3, publishedOpportunities: 2, applications: 41 });
  });

  it('maps the owner from the filtered members relation', () => {
    const dto = toAdminCompanyDto(aRow(), { opportunities: 0, publishedOpportunities: 0, applications: 0 });
    expect(dto.owner).toEqual({ id: 'u1', displayName: 'Ravi Kulkarni', email: 'ravi@example.com' });
  });

  it('owner is null (defensively) when the members relation is empty', () => {
    const dto = toAdminCompanyDto(aRow({ members: [] }), { opportunities: 0, publishedOpportunities: 0, applications: 0 });
    expect(dto.owner).toBeNull();
  });

  it('never leaks verificationReason, suspensionReason, or other admin-internal fields', () => {
    const dto = toAdminCompanyDto(aRow({ verificationReason: 'secret', suspensionReason: 'secret' }), {
      opportunities: 0,
      publishedOpportunities: 0,
      applications: 0,
    });
    expect(JSON.stringify(dto)).not.toContain('secret');
  });
});
