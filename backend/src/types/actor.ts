import type { CompanyRole, PlatformRole } from '@prisma/client';

export interface Actor {
  userId: string;
  platformRole: PlatformRole;
  memberships: Array<{ companyId: string; role: CompanyRole }>;
}
