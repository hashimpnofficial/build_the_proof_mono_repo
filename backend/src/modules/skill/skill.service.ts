import { decodeCursor, encodeCursor } from '@/lib/cursor.js';
import { ValidationError } from '@/lib/errors.js';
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
