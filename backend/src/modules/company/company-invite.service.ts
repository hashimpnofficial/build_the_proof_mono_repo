import type { CompanyRole, InviteStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ConflictError, ForbiddenError, GoneError, NotFoundError, isUniqueConstraintOn } from '@/lib/errors.js';
import { generateRefreshToken, hashRefreshToken } from '@/lib/refresh-token.js';
import { findUserEmailById, findUserIdByEmail, promoteBuilderToCompanyUser } from '@/lib/users.js';
import type { InviteEmailSender } from '@/lib/email/invite-email-sender.js';
import type { createFileService } from '@/modules/file/file.service.js';
import type { Actor } from '@/types/actor.js';
import { activateMembership, hasActiveMembership } from './company-member.service.js';
import type { MemberWithUser } from './company-member.repository.js';
import { findCompanyById } from './company.service.js';
import * as repo from './company-invite.repository.js';
import type { InviteWithInviter } from './company-invite.repository.js';
import { toInvitePreviewDto, type InvitePreviewDto } from './company-invite.mapper.js';

type FileService = ReturnType<typeof createFileService>;

const INVITE_TTL_DAYS = 7;

export interface InviteServiceDeps {
  /** For resolving the company's logo in the public preview response. */
  fileService?: Pick<FileService, 'resolveUrl'>;
  /** Without one, invites are created but nothing is sent (matches the console-sender default elsewhere). */
  inviteEmailSender?: InviteEmailSender;
}

export interface CreateInviteInput {
  email: string;
  role: CompanyRole;
}

function assertRedeemable(invite: { status: InviteStatus; expiresAt: Date }): void {
  // 410, not 404 — "this existed and is spent" costs a legitimate confused user
  // nothing extra to hear, and a token-probing attacker can't produce a
  // valid-shaped token to begin with (features/company/02-team-management.md).
  if (invite.status === 'ACCEPTED') throw new GoneError('INVITE_ALREADY_ACCEPTED');
  if (invite.status === 'REVOKED' || invite.status === 'EXPIRED') throw new GoneError('INVITE_EXPIRED');
  if (invite.expiresAt.getTime() < Date.now()) throw new GoneError('INVITE_EXPIRED');
}

export function createCompanyInviteService(deps: InviteServiceDeps = {}) {
  async function resolveLogoUrl(logoObjectId: string | null): Promise<string | null> {
    if (!logoObjectId || !deps.fileService) return null;
    return deps.fileService.resolveUrl(logoObjectId);
  }

  async function createInvite(companyId: string, actor: Actor, input: CreateInviteInput): Promise<InviteWithInviter> {
    // VR-76. 403, not 422 — a schema-level rejection is always VALIDATION_FAILED,
    // but this specific one has its own documented code.
    if (input.role === 'OWNER') throw new ForbiddenError('CANNOT_GRANT_OWNER');

    // VR-77. Only meaningful when an account already exists for the address —
    // most invites go to people who don't have one yet.
    const existingUserId = await findUserIdByEmail(input.email);
    if (existingUserId && (await hasActiveMembership(companyId, existingUserId))) {
      throw new ConflictError('MEMBER_ALREADY_EXISTS');
    }

    const rawToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

    let invite: InviteWithInviter;
    try {
      invite = await repo.create({
        companyId,
        email: input.email,
        role: input.role,
        tokenHash,
        invitedById: actor.userId,
        expiresAt,
      });
    } catch (err) {
      // VR-78, enforced by company_invites_pending_idx — never a pre-check.
      if (isUniqueConstraintOn(err, 'lower(email)')) throw new ConflictError('INVITE_ALREADY_PENDING');
      throw err;
    }

    if (deps.inviteEmailSender) {
      const company = await findCompanyById(companyId);
      await deps.inviteEmailSender.sendInvite({
        to: input.email,
        companyDisplayName: company?.displayName ?? '',
        role: input.role,
        inviteToken: rawToken,
        expiresAt,
      });
    }

    return invite;
  }

  async function listInvites(companyId: string): Promise<InviteWithInviter[]> {
    return repo.findManyByCompanyId(companyId);
  }

  async function revokeInvite(companyId: string, inviteId: string): Promise<void> {
    const invite = await repo.findById(inviteId);
    if (!invite || invite.companyId !== companyId) throw new NotFoundError('INVITE_NOT_FOUND');
    // A no-op for an already-terminal invite (ACCEPTED/REVOKED/EXPIRED) — revoke
    // is idempotent, not an error, matching this codebase's other terminal-state
    // operations (e.g. auth logout on an already-revoked token).
    await repo.markRevoked(inviteId);
  }

  async function previewInvite(token: string): Promise<InvitePreviewDto> {
    const invite = await repo.findByTokenHash(hashRefreshToken(token));
    if (!invite) throw new NotFoundError('INVITE_NOT_FOUND');
    assertRedeemable(invite);

    const company = await findCompanyById(invite.companyId);
    if (!company) throw new NotFoundError('INVITE_NOT_FOUND');

    return toInvitePreviewDto({
      companyDisplayName: company.displayName,
      companySlug: company.slug,
      companyLogoUrl: await resolveLogoUrl(company.logoObjectId),
      role: invite.role,
      email: invite.email,
      expiresAt: invite.expiresAt,
      requiresRegistration: (await findUserIdByEmail(invite.email)) === null,
    });
  }

  async function acceptInvite(actor: Actor, token: string): Promise<MemberWithUser> {
    const invite = await repo.findByTokenHash(hashRefreshToken(token));
    if (!invite) throw new NotFoundError('INVITE_NOT_FOUND');
    assertRedeemable(invite);

    // VR-79. A forwarded invitation cannot be redeemed by someone else.
    const actorEmail = await findUserEmailById(actor.userId);
    if (actorEmail !== invite.email) throw new ForbiddenError('INVITE_EMAIL_MISMATCH');

    return prisma.$transaction(async (tx) => {
      // Conditional UPDATE, not a read-then-write: guards single-use under a
      // replayed or concurrent accept of the identical token.
      const consumed = await repo.markAccepted(invite.id, tx);
      if (consumed.count === 0) {
        throw new GoneError('INVITE_ALREADY_ACCEPTED');
      }

      const { member, alreadyActive } = await activateMembership(
        { companyId: invite.companyId, userId: actor.userId, role: invite.role },
        tx,
      );
      if (alreadyActive) {
        throw new ConflictError('MEMBER_ALREADY_EXISTS');
      }

      await promoteBuilderToCompanyUser(actor.userId, tx);
      return member;
    });
  }

  return { createInvite, listInvites, revokeInvite, previewInvite, acceptInvite };
}

export type CompanyInviteService = ReturnType<typeof createCompanyInviteService>;
