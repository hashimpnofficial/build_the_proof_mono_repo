import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export function create(data: Prisma.BuilderProfileUncheckedCreateInput, tx: Tx = prisma) {
  return tx.builderProfile.create({ data });
}

export function findByUserId(userId: string, tx: Tx = prisma) {
  return tx.builderProfile.findUnique({
    where: { userId },
    include: {
      skills: { include: { skill: true } },
      experience: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      education: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      socialLinks: true,
    }
  });
}

export function findByUsername(username: string, tx: Tx = prisma) {
  // Case-insensitive lookup as per requirements
  return tx.builderProfile.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    include: {
      skills: { include: { skill: true } },
      experience: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      education: { orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] },
      socialLinks: true,
    }
  });
}

export function update(userId: string, data: Prisma.BuilderProfileUpdateInput, tx: Tx = prisma) {
  return tx.builderProfile.update({
    where: { userId },
    data,
  });
}

export function setSkills(profileId: string, skillIds: string[], tx: Tx = prisma) {
  const doSet = async (t: Tx) => {
    await t.builderSkill.deleteMany({ where: { profileId } });
    if (skillIds.length > 0) {
      await t.builderSkill.createMany({
        data: skillIds.map(skillId => ({ profileId, skillId }))
      });
    }
  };
  // Prisma doesn't support nested transactions — only open one here when we
  // weren't already handed one.
  return tx === prisma ? prisma.$transaction(doSet) : doSet(tx);
}

export function setSocialLinks(profileId: string, links: { label: string; url: string }[], tx: Tx = prisma) {
  const doSet = async (t: Tx) => {
    await t.socialLink.deleteMany({ where: { profileId } });
    if (links.length > 0) {
      await t.socialLink.createMany({
        data: links.map(link => ({ profileId, ...link }))
      });
    }
  };
  return tx === prisma ? prisma.$transaction(doSet) : doSet(tx);
}

export function createExperience(data: Prisma.ExperienceEntryUncheckedCreateInput, tx: Tx = prisma) {
  return tx.experienceEntry.create({ data });
}

export function updateExperience(id: string, profileId: string, data: Prisma.ExperienceEntryUpdateInput, tx: Tx = prisma) {
  return tx.experienceEntry.update({
    where: { id, profileId },
    data,
  });
}

export function deleteExperience(id: string, profileId: string, tx: Tx = prisma) {
  return tx.experienceEntry.delete({
    where: { id, profileId },
  });
}

export function createEducation(data: Prisma.EducationEntryUncheckedCreateInput, tx: Tx = prisma) {
  return tx.educationEntry.create({ data });
}

export function updateEducation(id: string, profileId: string, data: Prisma.EducationEntryUpdateInput, tx: Tx = prisma) {
  return tx.educationEntry.update({
    where: { id, profileId },
    data,
  });
}

export function deleteEducation(id: string, profileId: string, tx: Tx = prisma) {
  return tx.educationEntry.delete({
    where: { id, profileId },
  });
}

export function countVerifiedProofs(ownerId: string, tx: Tx = prisma) {
  return tx.proof.count({
    where: {
      ownerId,
      visibility:'PUBLIC',
      archivedAt:null,
      status: { in: ['PUBLISHED', 'FEATURED'] },
    },
  });
}
