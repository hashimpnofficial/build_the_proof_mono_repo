import type { CompanyRole, MemberStatus, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import * as repo from './company-member.repository.js';
import type { MemberWithUser } from './company-member.repository.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface ListMembersInput {
  role?: CompanyRole;
  status: MemberStatus;
}

export interface TransferOwnershipResult {
  newOwner: MemberWithUser;
  previousOwner: MemberWithUser;
}

export function createCompanyMemberService() {
  async function listMembers(companyId: string, input: ListMembersInput): Promise<MemberWithUser[]> {
    return repo.findManyByCompanyId({ companyId, ...input });
  }

  async function findScoped(companyId: string, memberId: string): Promise<MemberWithUser> {
    const member = await repo.findById(memberId);
    if (!member || member.companyId !== companyId) throw new NotFoundError('MEMBER_NOT_FOUND');
    return member;
  }

  async function updateMemberRole(companyId: string, memberId: string, newRole: CompanyRole): Promise<MemberWithUser> {
    const member = await findScoped(companyId, memberId);

    // "Use /transfer-ownership to change owner; this endpoint never can" —
    // neither granting nor revoking OWNER, regardless of the caller's own rank
    // (api/company.md §4).
    if (newRole === 'OWNER') throw new ForbiddenError('CANNOT_GRANT_OWNER');
    if (member.role === 'OWNER') throw new ConflictError('LAST_OWNER_CANNOT_BE_REMOVED');

    return repo.updateRole(memberId, newRole);
  }

  async function removeMember(companyId: string, memberId: string): Promise<void> {
    const member = await findScoped(companyId, memberId);
    if (member.role === 'OWNER') throw new ConflictError('LAST_OWNER_CANNOT_BE_REMOVED');
    await repo.softRemove(memberId);
  }

  async function transferOwnership(actor: Actor, companyId: string, toUserId: string): Promise<TransferOwnershipResult> {
    if (toUserId === actor.userId) {
      throw new ValidationError('VALIDATION_FAILED', {
        fieldErrors: { toUserId: ['cannot transfer ownership to yourself'] },
      });
    }

    const target = await repo.findActiveByCompanyAndUser(companyId, toUserId);
    if (!target) throw new NotFoundError('MEMBER_NOT_FOUND');

    return prisma.$transaction(async (tx) => {
      const currentOwner = await repo.findActiveOwner(companyId, tx);
      if (!currentOwner) {
        // BR-50 guarantees an active owner always exists; reaching here means
        // it changed from under us in the gap before the transaction started.
        throw new ConflictError('CONCURRENT_MODIFICATION');
      }

      // Conditional UPDATE, not a read-then-write: if ownership changed hands
      // between the read above and this statement (a concurrent transfer already
      // committed), this matches zero rows rather than racing the unique index —
      // architecture/technical-design.md §8.
      const demoted = await repo.demoteCurrentOwner(companyId, tx);
      if (demoted.count === 0) {
        throw new ConflictError('CONCURRENT_MODIFICATION');
      }

      const newOwner = await repo.promoteToOwner(target.id, tx);
      const previousOwner = await repo.findById(currentOwner.id, tx);
      return { newOwner, previousOwner: previousOwner! };
    });
  }

  return { listMembers, updateMemberRole, removeMember, transferOwnership };
}

export type CompanyMemberService = ReturnType<typeof createCompanyMemberService>;

// Exported standalone (not part of the deps-factory) so company-invite.service.ts
// can compose it into the invite-accept transaction — a *.service.ts import is
// the sanctioned cross-file path; a *.repository.ts one is not (eslint.config.js).
export async function activateMembership(
  params: { companyId: string; userId: string; role: CompanyRole },
  tx: Tx,
): Promise<{ member: MemberWithUser; alreadyActive: boolean }> {
  const existing = await repo.findActiveByCompanyAndUser(params.companyId, params.userId, tx);
  if (existing) {
    return { member: (await repo.findById(existing.id, tx))!, alreadyActive: true };
  }
  const member = await repo.upsertActiveMembership(params, tx);
  return { member, alreadyActive: false };
}

// Exported standalone for the same reason — VR-77 (invite creation must not
// duplicate an existing active member) needs this from company-invite.service.ts.
export async function hasActiveMembership(companyId: string, userId: string, tx: Tx = prisma): Promise<boolean> {
  return (await repo.findActiveByCompanyAndUser(companyId, userId, tx)) !== null;
}
