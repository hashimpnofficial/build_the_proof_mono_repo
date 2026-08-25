import type { Company } from '@prisma/client';

export function aCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: 'company-1',
    slug: 'orbit-commerce',
    legalName: 'Orbit Commerce Private Limited',
    displayName: 'Orbit Commerce',
    description: null,
    industry: null,
    sizeBand: null,
    website: null,
    foundedYear: null,
    logoObjectId: null,
    brandColor: null,
    careerHeadline: null,
    careerAbout: null,
    isCareerPageLive: false,
    verificationStatus: 'UNVERIFIED',
    verificationReason: null,
    verifiedAt: null,
    isSuspended: false,
    suspendedAt: null,
    suspensionReason: null,
    createdAt: new Date('2026-08-06T10:30:00.000Z'),
    updatedAt: new Date('2026-08-06T10:30:00.000Z'),
    ...overrides,
  };
}
