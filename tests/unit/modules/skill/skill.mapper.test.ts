import { describe, expect, it } from 'vitest';
import type { Skill, SkillCategory } from '@prisma/client';
import { toCategoryDto, toSkillDto } from '@/modules/skill/skill.mapper.js';

function aCategory(overrides: Partial<SkillCategory> = {}): SkillCategory {
  return {
    id: 'cat-1',
    slug: 'programming',
    name: 'Programming',
    description: 'Software engineering skills',
    colorToken: 'blue',
    sortOrder: 0,
    isActive: true,
    ...overrides,
  };
}

function aSkill(overrides: Partial<Skill> = {}): Skill {
  return {
    id: 'skill-1',
    slug: 'typescript',
    name: 'TypeScript',
    categoryId: 'cat-1',
    isActive: true,
    ...overrides,
  };
}

describe('toCategoryDto', () => {
  it('exposes exactly the agreed key set', () => {
    const dto = toCategoryDto(aCategory());
    expect(Object.keys(dto).sort()).toEqual(['id', 'slug', 'name', 'description', 'colorToken'].sort());
  });

  it('never exposes isActive or sortOrder — internal-only fields', () => {
    const dto = toCategoryDto(aCategory());
    expect('isActive' in dto).toBe(false);
    expect('sortOrder' in dto).toBe(false);
  });

  it('carries a null description through as null, not omitted', () => {
    const dto = toCategoryDto(aCategory({ description: null }));
    expect(dto.description).toBeNull();
  });
});

describe('toSkillDto', () => {
  it('exposes exactly the agreed key set', () => {
    const dto = toSkillDto(aSkill());
    expect(Object.keys(dto).sort()).toEqual(['id', 'slug', 'name', 'categoryId'].sort());
  });

  it('never exposes isActive — internal-only field', () => {
    const dto = toSkillDto(aSkill());
    expect('isActive' in dto).toBe(false);
  });
});
