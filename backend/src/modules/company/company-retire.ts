import { prisma } from '@/lib/prisma.js';

/**
 * Whether other people's records depend on this company: applications to its jobs, challenge
 * submissions, or conversations with builders. Deleting such a company would either fail on a
 * foreign key (applications are `onDelete: Restrict`) or silently cascade away a builder's messages
 * and submissions, so it is retired instead (BTP-QA-047).
 */
export async function companyHasHistory(companyId: string): Promise<boolean> {
  const [applications, submissions, conversations] = await Promise.all([
    prisma.application.count({ where: { opportunity: { companyId } } }),
    prisma.challengeSubmission.count({ where: { challenge: { companyId } } }),
    prisma.conversation.count({ where: { companyId } }),
  ]);
  return applications + submissions + conversations > 0;
}

/**
 * Retires a company as an anonymised tombstone, the same idea as deleting a user account.
 *
 * The row stays so applications, submissions and messages keep their references, but it disappears
 * everywhere: `isSuspended` already hides a company from every public query and blocks publishing,
 * applying and submitting, so retiring only has to set it. Everything identifying is scrubbed, jobs
 * and challenges are archived, every member loses access and pending invites are revoked, which is
 * what lets the last owner finally delete their own account.
 */
export async function retireCompany(companyId: string): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async tx => {
    await tx.opportunity.updateMany({
      where: { companyId, status: { not: 'ARCHIVED' } },
      data: { status: 'ARCHIVED', archivedAt: now },
    });
    await tx.companyChallenge.updateMany({
      where: { companyId, status: { not: 'ARCHIVED' } },
      data: { status: 'ARCHIVED' },
    });
    await tx.companyInvite.updateMany({
      where: { companyId, status: 'PENDING' },
      data: { status: 'REVOKED', revokedAt: now },
    });
    await tx.companyMember.updateMany({
      where: { companyId, status: 'ACTIVE' },
      data: { status: 'REMOVED', removedAt: now },
    });
    await tx.savedTalent.deleteMany({ where: { companyId } });
    await tx.companyFollow.deleteMany({ where: { companyId } });
    await tx.company.update({
      where: { id: companyId },
      data: {
        // The slug is freed so the name can be used again.
        slug: `deleted-${companyId}`,
        legalName: 'Deleted company',
        displayName: 'Deleted company',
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
        coverObjectId: null,
        galleryObjectIds: [],
        socialLinks: [],
        isSuspended: true,
        suspendedAt: now,
        suspensionReason: 'Company deleted by its owner',
        deletedAt: now,
      },
    });
  });
}
