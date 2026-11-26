import type { Prisma } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import { prisma } from '@/lib/prisma.js';
import * as repo from './builder-profile.repository.js';
import { assertUsernameMutable } from './builder-profile.policy.js';
import { validateSkillIds } from '@/modules/skill/skill.service.js';
import type {
  CreateProfileBody,
  UpdateProfileBody,
  SetSkillsBody,
  CreateExperienceBody,
  UpdateExperienceBody,
  CreateEducationBody,
  UpdateEducationBody,
  SetSocialLinksBody,
  OnboardingBody,
} from './builder-profile.schema.js';

const RESERVED_USERNAMES = new Set([
  'admin', 'api', 'support', 'about', 'login', 'settings', 
  'proofs', 'companies', 'builders', 'public', 'health'
]);

function validateUsername(username: string) {
  if (RESERVED_USERNAMES.has(username.toLowerCase())) {
    throw new ValidationError('USERNAME_RESERVED', { reason: 'This username is reserved and cannot be used' });
  }
}

async function validatePrimarySkillCategory(categoryId?: string) {
  if (!categoryId) return;
  const category = await prisma.skillCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.isActive) {
    throw new ValidationError('INVALID_SKILL_CATEGORY');
  }
}

async function validateProfileMedia(actor: Actor, data: {avatarObjectId?:string|undefined;resumeObjectId?:string|undefined}) {
 for(const [field,purpose] of [['avatarObjectId','AVATAR'],['resumeObjectId','RESUME']] as const) {
   const objectId=data[field]; if(!objectId)continue;
   const object=await prisma.storageObject.findFirst({where:{id:objectId,uploadedById:actor.userId,purpose,status:'READY'}});
   if(!object||!object.key.includes(`/${actor.userId}/`))throw new ValidationError('FILE_IN_USE');
 }
}

export async function createProfile(actor: Actor, data: CreateProfileBody) {
  await validateProfileMedia(actor,data);
  await validatePrimarySkillCategory(data.primarySkillCategoryId);
  validateUsername(data.username);

  const existingByUserId = await repo.findByUserId(actor.userId);
  if (existingByUserId) {
    throw new ConflictError('PROFILE_ALREADY_EXISTS');
  }

  const existingByUsername = await repo.findByUsername(data.username);
  if (existingByUsername) {
    throw new ConflictError('USERNAME_TAKEN');
  }

  await repo.create({
    userId: actor.userId,
    username: data.username,
    headline: data.headline ?? null,
    bio: data.bio ?? null,
    location: data.location ?? null,
    phone: data.phone ?? null,
    avatarObjectId: data.avatarObjectId ?? null,
    resumeObjectId: data.resumeObjectId ?? null,
    primarySkillCategoryId: data.primarySkillCategoryId ?? null,
    ...(data.showEmail !== undefined ? { showEmail: data.showEmail } : {}),
    ...(data.showPhone !== undefined ? { showPhone: data.showPhone } : {}),
    ...(data.allowMessages !== undefined ? { allowMessages: data.allowMessages } : {}),
    ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
    ...(data.availability !== undefined ? { availability: data.availability } : {}),
  });

  return repo.findByUserId(actor.userId);
}

export async function getProfile(actor: Actor) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');
  return profile;
}

export async function updateProfile(actor: Actor, data: UpdateProfileBody) {
  await validateProfileMedia(actor,data);
  await validatePrimarySkillCategory(data.primarySkillCategoryId);
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  if (data.username && data.username !== profile.username) {
    validateUsername(data.username);
    await assertUsernameMutable(actor.userId);

    const existingByUsername = await repo.findByUsername(data.username);
    if (existingByUsername && existingByUsername.userId !== actor.userId) {
      throw new ConflictError('USERNAME_TAKEN');
    }
  }

  await repo.update(actor.userId, {
    ...(data.username !== undefined ? { username: data.username } : {}),
    ...(data.headline !== undefined ? { headline: data.headline } : {}),
    ...(data.bio !== undefined ? { bio: data.bio } : {}),
    ...(data.location !== undefined ? { location: data.location } : {}),
    ...(data.phone !== undefined ? { phone: data.phone } : {}),
    ...(data.avatarObjectId !== undefined ? { avatarObjectId: data.avatarObjectId } : {}),
    ...(data.resumeObjectId !== undefined ? { resumeObjectId: data.resumeObjectId } : {}),
    ...(data.showEmail !== undefined ? { showEmail: data.showEmail } : {}),
    ...(data.showPhone !== undefined ? { showPhone: data.showPhone } : {}),
    ...(data.allowMessages !== undefined ? { allowMessages: data.allowMessages } : {}),
    ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
    ...(data.primarySkillCategoryId !== undefined ? { primarySkillCategoryId: data.primarySkillCategoryId } : {}),
    ...(data.availability !== undefined ? { availability: data.availability } : {}),
  });
  return repo.findByUserId(actor.userId);
}

export async function setSkills(actor: Actor, data: SetSkillsBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await validateSkillIds(data.skillIds);
  await repo.setSkills(profile.id, data.skillIds);
  return repo.findByUserId(actor.userId);
}

export async function addExperience(actor: Actor, data: CreateExperienceBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.createExperience({
    profileId: profile.id,
    company: data.company,
    role: data.role,
    startDate: data.startDate,
    endDate: data.endDate ?? null,
    description: data.description ?? null,
    ...(data.isCurrent !== undefined ? { isCurrent: data.isCurrent } : {}),
  });
  return repo.findByUserId(actor.userId);
}

export async function updateExperience(actor: Actor, id: string, data: UpdateExperienceBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.updateExperience(id, profile.id, {
    ...(data.company !== undefined ? { company: data.company } : {}),
    ...(data.role !== undefined ? { role: data.role } : {}),
    ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
    ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.isCurrent !== undefined ? { isCurrent: data.isCurrent } : {}),
  });
  return repo.findByUserId(actor.userId);
}

export async function deleteExperience(actor: Actor, id: string) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.deleteExperience(id, profile.id);
  return { success: true };
}

export async function addEducation(actor: Actor, data: CreateEducationBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.createEducation({
    profileId: profile.id,
    institution: data.institution,
    degree: data.degree ?? null,
    field: data.field ?? null,
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    description: data.description ?? null,
    ...(data.isCurrent !== undefined ? { isCurrent: data.isCurrent } : {}),
  });
  return repo.findByUserId(actor.userId);
}

export async function updateEducation(actor: Actor, id: string, data: UpdateEducationBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.updateEducation(id, profile.id, {
    ...(data.institution !== undefined ? { institution: data.institution } : {}),
    ...(data.degree !== undefined ? { degree: data.degree } : {}),
    ...(data.field !== undefined ? { field: data.field } : {}),
    ...(data.startDate !== undefined ? { startDate: data.startDate } : {}),
    ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.isCurrent !== undefined ? { isCurrent: data.isCurrent } : {}),
  });
  return repo.findByUserId(actor.userId);
}

export async function deleteEducation(actor: Actor, id: string) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.deleteEducation(id, profile.id);
  return { success: true };
}

export async function setSocialLinks(actor: Actor, data: SetSocialLinksBody) {
  const profile = await repo.findByUserId(actor.userId);
  if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');

  await repo.setSocialLinks(profile.id, data.links);
  return repo.findByUserId(actor.userId);
}

export interface ResumeUploadCompleter {
  completeUpload(objectId: string, actor: { userId: string }, options?: { supersedes?: string | null; expectedPurpose?: 'RESUME'; entityId?: string }): Promise<unknown>;
}

// The one-shot signup wizard: profile + skills + branch-specific entry +
// onboardingCompletedAt, created atomically. Everything after this call goes
// through the individual profile/experience/education/skills endpoints.
export async function completeOnboarding(actor: Actor, data: OnboardingBody, fileService?: ResumeUploadCompleter) {
  if (actor.platformRole !== 'BUILDER') {
    throw new ForbiddenError('MUST_BE_BUILDER');
  }

  validateUsername(data.username);

  const existingByUserId = await repo.findByUserId(actor.userId);
  if (existingByUserId) {
    throw new ConflictError('PROFILE_ALREADY_EXISTS');
  }

  const existingByUsername = await repo.findByUsername(data.username);
  if (existingByUsername) {
    throw new ConflictError('USERNAME_TAKEN');
  }

  if (data.primarySkillCategoryId) {
    const chosen = await prisma.skillCategory.findUnique({ where: { id: data.primarySkillCategoryId } });
    if (!chosen || !chosen.isActive) {
      throw new ValidationError('INVALID_SKILL_CATEGORY');
    }
  } else if (!data.customSkillCategory || !customCategorySlug(data.customSkillCategory)) {
    throw new ValidationError('INVALID_SKILL_CATEGORY');
  }

  const skillIds = data.skillIds ?? [];
  await validateSkillIds(skillIds);

  // The resume's StorageObject was created (PENDING) before this profile
  // existed, so builder-resume.service's normal completeUpload — which
  // requires an existing profile — can't run it. Mark it READY here instead;
  // the transaction below links it to the profile it now has a home on.
  if (data.resumeObjectId && fileService) {
    await fileService.completeUpload(data.resumeObjectId, actor, { expectedPurpose:'RESUME', entityId:actor.userId });
  }

  await prisma.$transaction(async (tx) => {
    const category = data.primarySkillCategoryId
      ? { id: data.primarySkillCategoryId }
      : await resolveCustomCategory(tx, data.customSkillCategory!);

    const profile = await repo.create(
      {
        userId: actor.userId,
        username: data.username,
        headline: data.headline ?? null,
        bio: data.bio ?? null,
        location: data.location ?? null,
        phone: data.phone ?? null,
        resumeObjectId: data.resumeObjectId ?? null,
        builderType: data.builderType,
        primarySkillCategoryId: category.id,
      },
      tx,
    );

    if (data.customSkill && data.customSkill.trim()) {
      const name = data.customSkill.trim();
      const existing = await tx.skill.findFirst({ where: { categoryId: category.id, name: { equals: name, mode: 'insensitive' } } });
      if (existing) {
        if (!skillIds.includes(existing.id)) skillIds.push(existing.id);
      } else {
        const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'skill';
        const slug = `${slugBase}-${Date.now().toString(36)}`;
        const created = await tx.skill.create({
          data: {
            name,
            slug,
            categoryId: category.id,
            isActive: false,
          }
        });
        skillIds.push(created.id);
      }
    }

    if (skillIds.length > 0) {
      await repo.setSkills(profile.id, skillIds, tx);
    }

    if (data.builderType === 'STUDENT' && data.education) {
      await repo.createEducation(
        {
          profileId: profile.id,
          institution: data.education.institution,
          degree: data.education.degree ?? null,
          field: data.education.field ?? null,
          startDate: data.education.startDate ?? null,
          endDate: data.education.endDate ?? null,
          description: data.education.description ?? null,
          ...(data.education.isCurrent !== undefined ? { isCurrent: data.education.isCurrent } : {}),
        },
        tx,
      );
    }

    if (data.builderType === 'EXPERIENCED' && data.experience) {
      await repo.createExperience(
        {
          profileId: profile.id,
          company: data.experience.company,
          role: data.experience.role,
          startDate: data.experience.startDate,
          endDate: data.experience.endDate ?? null,
          description: data.experience.description ?? null,
          ...(data.experience.isCurrent !== undefined ? { isCurrent: data.experience.isCurrent } : {}),
        },
        tx,
      );
    }

    await tx.user.update({ where: { id: actor.userId }, data: { onboardingCompletedAt: new Date() } });
  });

  return repo.findByUserId(actor.userId);
}

// Case, spacing and punctuation do not make a new field: "UI/UX Design" and
// "ui ux design" share the slug "ui-ux-design", so the second builder joins the first's field.
export function customCategorySlug(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

// Typed fields sort after the curated ones and stay active, so the next builder
// sees them in the picker. An admin can still deactivate one (never delete).
async function resolveCustomCategory(tx: Prisma.TransactionClient, rawName: string): Promise<{ id: string }> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  const slug = customCategorySlug(name);
  return tx.skillCategory.upsert({
    where: { slug },
    update: {},
    create: { slug, name, colorToken: 'slate', sortOrder: 100 },
    select: { id: true },
  });
}
