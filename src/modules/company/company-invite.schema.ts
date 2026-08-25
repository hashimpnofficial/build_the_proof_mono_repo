import { z } from 'zod';
import { CompanyRole } from '@prisma/client';
import { email, uuid } from '@/lib/validators.js';

export const inviteIdParam = z.object({ companyId: uuid, inviteId: uuid });

export const tokenParam = z.object({ token: z.string().min(1) });

// role accepts OWNER at the schema level — rejecting it is a 403
// CANNOT_GRANT_OWNER, a service-layer decision (VR-76).
export const createInviteBody = z
  .object({
    email,
    role: z.nativeEnum(CompanyRole),
  })
  .strict();

export const acceptInviteBody = z.object({ token: z.string().min(1) }).strict();
