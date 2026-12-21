import { z } from 'zod';
import { AvailabilityStatus, BuilderType, ProfileVisibility } from '@prisma/client';

export const createProfileBody = z.object({
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens'),
  headline: z.string().max(100).optional(),
  bio: z.string().max(1000).optional(),
  location: z.string().max(100).optional(),
  phone: z.string().max(20).optional(),
  avatarObjectId: z.string().guid().optional(),
  showEmail: z.boolean().optional(),
  showPhone: z.boolean().optional(),
  allowMessages: z.boolean().optional(),
  allowBuilderMessages: z.boolean().optional(),
  availability: z.nativeEnum(AvailabilityStatus).nullable().optional(),
  visibility: z.nativeEnum(ProfileVisibility).optional(),
  resumeObjectId: z.string().guid().optional(),
  primarySkillCategoryId: z.string().guid().optional(),
}).strict();

export const updateProfileBody = createProfileBody.partial().strict();

export const setSkillsBody = z.object({
  skillIds: z.array(z.string().guid()).max(30),
}).strict();

const experienceShape = z.object({
  company: z.string().min(1).max(100),
  role: z.string().min(1).max(100),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional(),
  isCurrent: z.boolean().optional(),
  description: z.string().max(1000).optional(),
});

const experienceRefinement = (data: { isCurrent?: boolean | undefined; endDate?: Date | undefined }) => {
  if (data.isCurrent && data.endDate) return false;
  return true;
};
const experienceRefinementOptions = {
  message: 'isCurrent cannot be true if endDate is provided',
  path: ['isCurrent'] as (string | number)[],
};

export const createExperienceBody = experienceShape.strict().refine(experienceRefinement, experienceRefinementOptions);
export const updateExperienceBody = experienceShape.partial().strict().refine(experienceRefinement, experienceRefinementOptions);

const educationShape = z.object({
  institution: z.string().min(1).max(100),
  degree: z.string().max(100).optional(),
  field: z.string().max(100).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  isCurrent: z.boolean().optional(),
  description: z.string().max(1000).optional(),
});

const educationRefinement = (data: { isCurrent?: boolean | undefined; endDate?: Date | undefined }) => {
  if (data.isCurrent && data.endDate) return false;
  return true;
};
const educationRefinementOptions = {
  message: 'isCurrent cannot be true if endDate is provided',
  path: ['isCurrent'] as (string | number)[],
};

export const createEducationBody = educationShape.strict().refine(educationRefinement, educationRefinementOptions);
export const updateEducationBody = educationShape.partial().strict().refine(educationRefinement, educationRefinementOptions);

export const setSocialLinksBody = z.object({
  links: z.array(z.object({
    label: z.string().min(1).max(50),
    url: z.string().url().max(500),
  }).strict()).max(10),
}).strict();

export type CreateProfileBody = z.infer<typeof createProfileBody>;
export type UpdateProfileBody = z.infer<typeof updateProfileBody>;
export type SetSkillsBody = z.infer<typeof setSkillsBody>;
export type CreateExperienceBody = z.infer<typeof createExperienceBody>;
export type UpdateExperienceBody = z.infer<typeof updateExperienceBody>;
export type CreateEducationBody = z.infer<typeof createEducationBody>;
export type UpdateEducationBody = z.infer<typeof updateEducationBody>;
export type SetSocialLinksBody = z.infer<typeof setSocialLinksBody>;

export const uploadResumeBody = z.object({
  filename: z.string().min(1).max(255),
  contentType: z.string().min(1).max(100),
  sizeBytes: z.number().int().positive().max(10 * 1024 * 1024),
}).strict();

// The one-shot builder onboarding wizard: profile + branch (student college vs.
// experienced job history) + skills, created atomically. Run once per builder —
// afterwards, the individual profile/experience/education/skills endpoints take over.
export const onboardingBody = z
  .object({
    username: z
      .string()
      .min(3)
      .max(30)
      .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens'),
    headline: z.string().max(100).optional(),
    bio: z.string().max(1000).optional(),
    location: z.string().max(100).optional(),
    phone: z.string().max(20).optional(),
    resumeObjectId: z.string().guid().optional(),
    primarySkillCategoryId: z.string().guid().optional(),
    // "Other" in the signup's field picker: the builder types their own field. It is
    // matched to an existing category by name, or added as a new one other builders see.
    customSkillCategory: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &/+.,'-]*$/u,'Use letters, numbers, spaces and & / + . , \' -')
      .optional(),
    skillIds: z.array(z.string().guid()).max(30).optional(),
    customSkill: z.string().max(100).optional(),
    builderType: z.nativeEnum(BuilderType),
    education: educationShape.optional(),
    experience: experienceShape.optional(),
  })
  .strict()
  .refine((data) => !!data.primarySkillCategoryId !== !!data.customSkillCategory, {
    message: 'choose a field or type your own, not both',
    path: ['primarySkillCategoryId'],
  })
  .refine((data) => data.builderType !== 'STUDENT' || !!data.education, {
    message: 'education is required when builderType is STUDENT',
    path: ['education'],
  })
  .refine((data) => data.builderType !== 'EXPERIENCED' || !!data.experience, {
    message: 'experience is required when builderType is EXPERIENCED',
    path: ['experience'],
  });

export type OnboardingBody = z.infer<typeof onboardingBody>;
