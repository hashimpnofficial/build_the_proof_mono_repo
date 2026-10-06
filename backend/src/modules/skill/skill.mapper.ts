import type { Skill, SkillCategory } from '@prisma/client';

export interface CategoryDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  colorToken: string;
}

export interface SkillDto {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
}

export function toCategoryDto(category: SkillCategory): CategoryDto {
  return {
    id: category.id,
    slug: category.slug,
    name: category.name,
    description: category.description,
    colorToken: category.colorToken,
  };
}

export function toSkillDto(skill: Skill): SkillDto {
  return {
    id: skill.id,
    slug: skill.slug,
    name: skill.name,
    categoryId: skill.categoryId,
  };
}
