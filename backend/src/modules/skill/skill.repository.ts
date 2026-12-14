import type { Prisma, PrismaClient, Skill, SkillCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface SkillCursor {
  name: string;
  id: string;
}

export interface FindActiveSkillsParams {
  categoryId?: string;
  q?: string;
  cursor?: SkillCursor;
  limit: number;
}

// Never hard-deleted (ticket 005) — historical references on proofs/profiles/
// opportunities must stay valid forever. Only deactivate() is exposed; there is
// deliberately no deleteSkill/deleteCategory.

export function findActiveCategories(tx: Tx = prisma): Promise<SkillCategory[]> {
  return tx.skillCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export function findActiveSkills(params: FindActiveSkillsParams, tx: Tx = prisma): Promise<Skill[]> {
  const { categoryId, q, cursor, limit } = params;

  return tx.skill.findMany({
    where: {
      isActive: true,
      ...(categoryId ? { categoryId } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      // Keyset pagination on (name, id) — a total order, so paging is stable
      // even as rows are inserted between requests.
      ...(cursor
        ? {
            OR: [{ name: { gt: cursor.name } }, { name: cursor.name, id: { gt: cursor.id } }],
          }
        : {}),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: limit,
  });
}

export function findActiveByIds(ids: string[], tx: Tx = prisma): Promise<Skill[]> {
  return tx.skill.findMany({ where: { id: { in: ids }, isActive: true } });
}

export function deactivateSkill(id: string, tx: Tx = prisma): Promise<Skill> {
  return tx.skill.update({ where: { id }, data: { isActive: false } });
}

export function deactivateCategory(id: string, tx: Tx = prisma): Promise<SkillCategory> {
  return tx.skillCategory.update({ where: { id }, data: { isActive: false } });
}

/** Exact name match, ignoring case, across every category (active or not). */
export function findByNameInsensitive(name: string, tx: Tx = prisma): Promise<Skill | null> {
  return tx.skill.findFirst({ where: { name: { equals: name, mode: 'insensitive' } }, orderBy: { isActive: 'desc' } });
}

export function findBySlug(slug: string, tx: Tx = prisma): Promise<Skill | null> {
  return tx.skill.findUnique({ where: { slug } });
}

export function findActiveCategoryById(id: string, tx: Tx = prisma): Promise<SkillCategory | null> {
  return tx.skillCategory.findFirst({ where: { id, isActive: true } });
}

export function findCategoryBySlug(slug: string, tx: Tx = prisma): Promise<SkillCategory | null> {
  return tx.skillCategory.findUnique({ where: { slug } });
}

/** A field a user typed: neutral colour, sorted after the curated fields. */
export function createCategory(data: { slug: string; name: string }, tx: Tx = prisma): Promise<SkillCategory> {
  return tx.skillCategory.create({ data: { ...data, colorToken: 'slate', sortOrder: 100 } });
}

export function createSkill(data: { slug: string; name: string; categoryId: string }, tx: Tx = prisma): Promise<Skill> {
  return tx.skill.create({ data });
}
