import { z } from 'zod';
import { CompanyRole, MemberStatus } from '@prisma/client';
import { uuid } from '@/lib/validators.js';

export const memberIdParam = z.object({ companyId: uuid, memberId: uuid });

export const listMembersQuery = z
  .object({
    role: z.nativeEnum(CompanyRole).optional(),
    status: z.nativeEnum(MemberStatus).default('ACTIVE'),
    limit: z.coerce.number().optional(),
    cursor: z.string().optional(),
  })
  .strict();

// Accepts OWNER at the schema level — rejecting it is a 403 CANNOT_GRANT_OWNER,
// a service-layer decision, not a 422 VALIDATION_FAILED one (validate() only ever
// produces 422s).
export const updateMemberRoleBody = z.object({ role: z.nativeEnum(CompanyRole) }).strict();

export const transferOwnershipBody = z.object({ toUserId: uuid }).strict();
