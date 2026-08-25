import { describe, expect, it } from 'vitest';
import { anOffice } from '../../../fixtures/offices.js';
import { toOfficeDto } from '@/modules/company/company-office.mapper.js';

describe('toOfficeDto', () => {
  it('exposes exactly the agreed fields — no companyId (redundant with the URL)', () => {
    const dto = toOfficeDto(anOffice());
    expect(Object.keys(dto).sort()).toEqual(
      [
        'id', 'label', 'addressLine1', 'addressLine2', 'city', 'region',
        'postalCode', 'country', 'isPrimary', 'createdAt', 'updatedAt',
      ].sort(),
    );
  });

  it('draws values field by field', () => {
    const office = anOffice({ label: 'Remote HQ', country: 'US', isPrimary: true });
    const dto = toOfficeDto(office);
    expect(dto.label).toBe('Remote HQ');
    expect(dto.country).toBe('US');
    expect(dto.isPrimary).toBe(true);
  });
});
