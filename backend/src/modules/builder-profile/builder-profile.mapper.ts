import type { BuilderProfile, BuilderSkill, ExperienceEntry, EducationEntry, SocialLink, Skill } from '@prisma/client';

export type ProfileWithRelations = BuilderProfile & {
  skills: (BuilderSkill & { skill: Skill })[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  socialLinks: SocialLink[];
};

export function toProfileDto(profile: ProfileWithRelations) {
  return {
    id: profile.id,
    userId: profile.userId,
    username: profile.username,
    headline: profile.headline,
    bio: profile.bio,
    location: profile.location,
    phone: profile.phone,
    avatarObjectId: profile.avatarObjectId,
    showEmail: profile.showEmail,
    showPhone: profile.showPhone,
    allowMessages: profile.allowMessages,
    allowBuilderMessages: profile.allowBuilderMessages,
    visibility: profile.visibility,
    resumeObjectId: profile.resumeObjectId,
    builderType: profile.builderType,
    primarySkillCategoryId: profile.primarySkillCategoryId,
    availability: profile.availability,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    skills: profile.skills.map(s => ({
      id: s.skill.id,
      slug: s.skill.slug,
      name: s.skill.name,
    })),
    experience: profile.experience.map(e => ({
      id: e.id,
      company: e.company,
      role: e.role,
      startDate: e.startDate.toISOString(),
      endDate: e.endDate?.toISOString() ?? null,
      isCurrent: e.isCurrent,
      description: e.description,
    })),
    education: profile.education.map(e => ({
      id: e.id,
      institution: e.institution,
      degree: e.degree,
      field: e.field,
      startDate: e.startDate?.toISOString() ?? null,
      endDate: e.endDate?.toISOString() ?? null,
      isCurrent: e.isCurrent,
      description: e.description,
    })),
    socialLinks: profile.socialLinks.map(l => ({
      id: l.id,
      label: l.label,
      url: l.url,
    })),
  };
}

export function toPublicProfileDto(profile: ProfileWithRelations) {
  // Public profiles hide email and phone if they are not explicitly shown
  return {
    id: profile.id,
    username: profile.username,
    headline: profile.headline,
    bio: profile.bio,
    location: profile.location,
    phone: profile.showPhone ? profile.phone : null,
    avatarObjectId: profile.avatarObjectId,
    allowMessages: profile.allowMessages,
    allowBuilderMessages: profile.allowBuilderMessages,
    visibility: profile.visibility,
    resumeObjectId: profile.resumeObjectId,
    skills: profile.skills.map(s => ({
      id: s.skill.id,
      slug: s.skill.slug,
      name: s.skill.name,
    })),
    experience: profile.experience.map(e => ({
      id: e.id,
      company: e.company,
      role: e.role,
      startDate: e.startDate.toISOString(),
      endDate: e.endDate?.toISOString() ?? null,
      isCurrent: e.isCurrent,
      description: e.description,
    })),
    education: profile.education.map(e => ({
      id: e.id,
      institution: e.institution,
      degree: e.degree,
      field: e.field,
      startDate: e.startDate?.toISOString() ?? null,
      endDate: e.endDate?.toISOString() ?? null,
      isCurrent: e.isCurrent,
      description: e.description,
    })),
    socialLinks: profile.socialLinks.map(l => ({
      id: l.id,
      label: l.label,
      url: l.url,
    })),
  };
}
