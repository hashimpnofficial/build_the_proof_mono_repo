import type { CompanyRole, InviteStatus } from '@prisma/client';
import type { InviteWithInviter } from './company-invite.repository.js';

export interface InviteDto {
  id: string;
  email: string;
  role: CompanyRole;
  status: InviteStatus;
  expiresAt: Date;
  createdAt: Date;
  invitedBy: { id: string; displayName: string };
}

export function toInviteDto(invite: InviteWithInviter): InviteDto {
  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    status: invite.status,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    invitedBy: { id: invite.invitedBy.id, displayName: invite.invitedBy.displayName },
  };
}

// No company ID, no member list, no internal identifiers — the token is a
// bearer credential that may be forwarded (api/company.md §5).
export interface InvitePreviewDto {
  company: { displayName: string; slug: string; logoUrl: string | null };
  role: CompanyRole;
  email: string;
  expiresAt: Date;
  requiresRegistration: boolean;
}

export function toInvitePreviewDto(params: {
  companyDisplayName: string;
  companySlug: string;
  companyLogoUrl: string | null;
  role: CompanyRole;
  email: string;
  expiresAt: Date;
  requiresRegistration: boolean;
}): InvitePreviewDto {
  return {
    company: { displayName: params.companyDisplayName, slug: params.companySlug, logoUrl: params.companyLogoUrl },
    role: params.role,
    email: params.email,
    expiresAt: params.expiresAt,
    requiresRegistration: params.requiresRegistration,
  };
}
