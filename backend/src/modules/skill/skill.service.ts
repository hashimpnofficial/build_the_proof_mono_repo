import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { ConflictError, ValidationError } from '@/lib/errors.js';
import { slugify } from '@/lib/slug.js';
import * as repo from './skill.repository.js';
import { toCategoryDto, toSkillDto, type CategoryDto, type SkillDto } from './skill.mapper.js';
import type { SkillCursor } from './skill.repository.js';

export interface ListSkillsParams {
  categoryId?: string;
  q?: string;
  cursor?: string;
  limit: number;
}

export interface SkillsPage {
  skills: SkillDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export async function listCategories(): Promise<CategoryDto[]> {
  const categories = await repo.findActiveCategories();
  return categories.map(toCategoryDto);
}

export async function listSkills(params: ListSkillsParams): Promise<SkillsPage> {
  const cursor = params.cursor ? decodeCursor<SkillCursor>(params.cursor) : undefined;

  // Fetch one extra row to know whether there's a next page without a
  // separate COUNT(*) query (api/conventions.md §5).
  const rows = await repo.findActiveSkills({
    ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    ...(params.q ? { q: params.q } : {}),
    ...(cursor ? { cursor } : {}),
    limit: params.limit + 1,
  });

  const hasMore = rows.length > params.limit;
  const page = hasMore ? rows.slice(0, params.limit) : rows;
  const last = page[page.length - 1];

  return {
    skills: page.map(toSkillDto),
    hasMore,
    nextCursor: hasMore && last ? encodeCursor<SkillCursor>({ name: last.name, id: last.id }) : null,
  };
}

export async function validateSkillIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;

  const uniqueIds = [...new Set(ids)];
  const found = await repo.findActiveByIds(uniqueIds);
  const foundIds = new Set(found.map((s) => s.id));
  const unknownIds = uniqueIds.filter((id) => !foundIds.has(id));

  if (unknownIds.length > 0) {
    throw new ValidationError('REFERENCED_ENTITY_NOT_FOUND', { unknownIds });
  }
}

/**
 * Slug for a skill a user typed. "+" and "#" carry meaning in skill names, so they are spelled
 * out ("C++" → c-plus-plus, "C#" → c-sharp) instead of being stripped to the same "c".
 * Other punctuation and case still collapse ("node js" and "Node.js" are both node-js).
 */
export function customSkillSlug(name: string): string {
  return slugify(name.replace(/\+/g, ' plus ').replace(/#/g, ' sharp '));
}

/**
 * Slug for a field (category) a user typed. Case, spacing and punctuation do not make a new
 * field: "UI/UX Design" and "ui ux design" share "ui-ux-design", so the second joins the first.
 */
export function customCategorySlug(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export interface CreateCategoryResult {
  category: CategoryDto;
  /** False when a field with the same slug already existed and was returned instead. */
  created: boolean;
}

/**
 * Find-or-create a field by name, so "Data Science" typed twice is one category. A field an
 * admin deactivated is not brought back.
 */
export async function createCategory(input: { name: string }): Promise<CreateCategoryResult> {
  const name = input.name.trim().replace(/\s+/g, ' ');
  const slug = customCategorySlug(name);
  if (!slug) throw new ValidationError('INVALID_SKILL_CATEGORY');

  const existing = await repo.findCategoryBySlug(slug);
  if (existing) {
    if (!existing.isActive) throw new ConflictError('CATEGORY_NOT_AVAILABLE');
    return { category: toCategoryDto(existing), created: false };
  }

  try {
    return { category: toCategoryDto(await repo.createCategory({ slug, name })), created: true };
  } catch (err) {
    // Two people added the same field at once: the loser returns the winner's row.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const winner = await repo.findCategoryBySlug(slug);
      if (winner?.isActive) return { category: toCategoryDto(winner), created: false };
      if (winner) throw new ConflictError('CATEGORY_NOT_AVAILABLE');
    }
    throw err;
  }
}

export interface CreateSkillResult {
  skill: SkillDto;
  /** False when a skill with the same name (or slug) already existed and was returned instead. */
  created: boolean;
}

async function findExisting(name: string, slug: string) {
  return (await repo.findByNameInsensitive(name)) ?? (slug ? await repo.findBySlug(slug) : null);
}

/**
 * Find-or-create, so "react", "React" and "REACT" all resolve to the one React skill
 * wherever it lives. A new skill joins the category the user is working in.
 */
export async function createSkill(input: { name: string; categoryId: string }): Promise<CreateSkillResult> {
  const name = input.name.trim().replace(/\s+/g, ' ');
  const baseSlug = customSkillSlug(name);

  const existing = await findExisting(name, baseSlug);
  if (existing) {
    if (!existing.isActive) throw new ConflictError('SKILL_NOT_AVAILABLE');
    return { skill: toSkillDto(existing), created: false };
  }

  const category = await repo.findActiveCategoryById(input.categoryId);
  if (!category) throw new ValidationError('INVALID_SKILL_CATEGORY');

  // A name with no Latin letters or digits slugifies to "", so it gets a unique slug of its own.
  const slug = baseSlug || `skill-${randomUUID().slice(0, 8)}`;
  try {
    const skill = await repo.createSkill({ slug, name, categoryId: category.id });
    return { skill: toSkillDto(skill), created: true };
  } catch (err) {
    // Two people added the same skill at once: the loser returns the winner's row.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const winner = await findExisting(name, baseSlug);
      if (winner?.isActive) return { skill: toSkillDto(winner), created: false };
      if (winner) throw new ConflictError('SKILL_NOT_AVAILABLE');
    }
    throw err;
  }
}
