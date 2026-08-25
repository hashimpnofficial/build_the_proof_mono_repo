import type { CompanyOffice } from '@prisma/client';

export function anOffice(overrides: Partial<CompanyOffice> = {}): CompanyOffice {
  return {
    id: 'office-1',
    companyId: 'company-1',
    label: 'Bengaluru HQ',
    addressLine1: '42 Indiranagar 100ft Road',
    addressLine2: null,
    city: 'Bengaluru',
    region: 'Karnataka',
    postalCode: '560038',
    country: 'IN',
    isPrimary: false,
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    updatedAt: new Date('2026-08-06T10:30:00.000Z'),
    ...overrides,
  };
}
