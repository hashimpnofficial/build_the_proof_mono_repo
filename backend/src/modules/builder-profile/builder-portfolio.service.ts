import { NotFoundError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import { prisma } from '@/lib/prisma.js';
import * as repo from './builder-portfolio.repository.js';

export async function getPublicProfile(username: string, actor: Actor | null) {
  const profile = await prisma.builderProfile.findUnique({
    where: { username },
    include: {
      user: {
        select: { status: true, email: true, id: true }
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

  const skillCounts = await repo.getBuilderPublishedProofCountsBySkill(profile.userId);
  const skillCountMap = Object.fromEntries(skillCounts.map(s => [s.slug, s.count]));

  // Build safe DTO
  return {
    id: profile.id,
    username: profile.username,
    headline: profile.headline,
    bio: profile.bio,
    avatarObjectId: profile.avatarObjectId,
    location: profile.location,
    showEmail: profile.showEmail,
    showPhone: profile.showPhone,
    email: profile.showEmail ? profile.user.email : null,
    phone: profile.showPhone ? profile.phone : null,
    visibility: profile.visibility,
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
