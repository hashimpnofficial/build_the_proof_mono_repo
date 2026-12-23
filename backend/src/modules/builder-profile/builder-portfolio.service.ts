import { NotFoundError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import { prisma } from '@/lib/prisma.js';
import * as repo from './builder-portfolio.repository.js';
import { followState } from './builder-follow.routes.js';

export async function getPublicProfile(username: string, actor: Actor | null) {
  const profile = await prisma.builderProfile.findUnique({
    where: { username },
    include: {
      user: {
        select: { status: true, email: true, id: true, displayName: true }
      },
      skills: { include: { skill: true } },
      experience: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      education: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      socialLinks: { orderBy: { createdAt: 'asc' } },
    }
  });

  if (!profile || profile.user.status !== 'ACTIVE') {
    throw new NotFoundError('PROFILE_NOT_FOUND');
  }

  // Visibility Gate
  const isOwner = actor?.userId === profile.userId;
  if (!isOwner) {
    if (profile.visibility === 'PRIVATE') {
      throw new NotFoundError('PROFILE_NOT_FOUND');
    }
    if (profile.visibility === 'COMPANY_ONLY') {
      if (!actor || !actor.memberships || actor.memberships.length === 0) {
        throw new NotFoundError('PROFILE_NOT_FOUND');
      }
    }
  }

  // The same proof set the public grid shows: visible, published and not archived.
  const shownProofs = { ownerId: profile.userId, visibility: 'PUBLIC' as const, archivedAt: null, status: { in: ['PUBLISHED' as const, 'FEATURED' as const] } };
  const [skillCounts, badges, challengeHistory, domain, proofCount, views, badgeCount, wins] = await Promise.all([
    repo.getBuilderPublishedProofCountsBySkill(profile.userId),
    prisma.builderBadge.findMany({
      where: { builderId: profile.userId },
      include: { challenge: { select: { id: true, title: true, company: { select: { displayName: true, slug: true } } } } },
      orderBy: { awardedAt: 'desc' },
      take: 20,
    }),
    prisma.challengeSubmission.findMany({
      where: { builderId: profile.userId, challenge: { status: { in: ['RESULTS_ANNOUNCED','COMPLETED'] }, resultsPublishedAt: { not: null } } },
      include: { challenge: { select: { id: true, title: true, resultsPublishedAt: true, company: { select: { displayName: true, slug: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    profile.primarySkillCategoryId ? prisma.skillCategory.findUnique({ where: { id: profile.primarySkillCategoryId }, select: { name: true } }) : null,
    prisma.proof.count({ where: shownProofs }),
    prisma.proofMetric.aggregate({ where: { proof: shownProofs }, _sum: { views: true } }),
    prisma.builderBadge.count({ where: { builderId: profile.userId } }),
    prisma.builderBadge.count({ where: { builderId: profile.userId, type: 'CHALLENGE_WINNER' } }),
  ]);
  const skillCountMap = Object.fromEntries(skillCounts.map(s => [s.slug, s.count]));
  const [follow, following] = await Promise.all([
    followState(profile.userId, actor?.userId),
    prisma.builderFollow.count({ where: { followerId: profile.userId, builder: { status: 'ACTIVE', builderProfile: { visibility: 'PUBLIC' } } } }),
  ]);

  // Build safe DTO
  return {
    id: profile.id,
    builderId: profile.userId,
    username: profile.username,
    displayName: profile.user.displayName,
    headline: profile.headline,
    bio: profile.bio,
    avatarObjectId: profile.avatarObjectId,
    location: profile.location,
    domain: domain?.name ?? null,
    availability: profile.availability,
    showEmail: profile.showEmail,
    showPhone: profile.showPhone,
    allowMessages: profile.allowMessages,
    allowBuilderMessages: profile.allowBuilderMessages,
    followers: follow.followers,
    following,
    followed: follow.followed,
    email: profile.showEmail ? profile.user.email : null,
    phone: profile.showPhone ? profile.phone : null,
    visibility: profile.visibility,
    stats: { proofCount, totalViews: views._sum.views ?? 0, badgeCount, wins },
    badges: badges.map(badge => ({ id: badge.id, type: badge.type, label: badge.label, awardedAt: badge.awardedAt, challenge: badge.challenge })),
    challengeHistory: challengeHistory.map(submission => ({
      id: submission.id,
      status: submission.status,
      winnerRank: submission.winnerRank,
      submittedAt: submission.createdAt,
      proofTitle: typeof submission.snapshot === 'object' && submission.snapshot !== null && !Array.isArray(submission.snapshot) && typeof (submission.snapshot as Record<string, unknown>).title === 'string'
        ? (submission.snapshot as Record<string, unknown>).title as string
        : 'Challenge proof',
      challenge: submission.challenge,
    })),
    skills: profile.skills.map(s => ({
      slug: s.skill.slug,
      name: s.skill.name,
      publishedProofCount: skillCountMap[s.skill.slug] ?? 0
    })),
    experience: profile.experience,
    education: profile.education,
    socialLinks: profile.socialLinks,
  };
}

export async function getProfileStrength(actor: Actor) {
  const profile = await prisma.builderProfile.findUnique({
    where: { userId: actor.userId },
    include: {
      skills: true,
      experience: true,
      education: true,
      socialLinks: true
    }
  });

  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  let score = 0;
  const unmet: string[] = [];

  if (profile.avatarObjectId) score += 10;
  else unmet.push('avatar');

  if (profile.headline) score += 10;
  else unmet.push('headline');

  if (profile.bio && profile.bio.length >= 120) score += 15;
  else unmet.push('bio_length');

  if (profile.skills.length >= 3) score += 15;
  else unmet.push('skills_min_3');

  if (profile.experience.length >= 1) score += 10;
  else unmet.push('experience_min_1');

  if (profile.education.length >= 1) score += 5;
  else unmet.push('education_min_1');

  if (profile.socialLinks.length >= 1) score += 5;
  else unmet.push('social_links_min_1');

  if (profile.resumeObjectId) score += 10;
  else unmet.push('resume');

  const verifiedProofsCount = await prisma.proof.count({
    where: {
      ownerId: actor.userId,
      visibility:'PUBLIC',
      archivedAt:null,
      status: { in: ['PUBLISHED', 'FEATURED'] }
    }
  });

  if (verifiedProofsCount >= 1) score += 20;
  else unmet.push('verified_proofs_min_1');

  return { score, unmet };
}
