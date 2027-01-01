import type { WebsitePreview } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';

export const findByUrls = (urls: string[]): Promise<WebsitePreview[]> => prisma.websitePreview.findMany({ where: { url: { in: urls } } });

export async function add(urls: string[]): Promise<void> {
  await prisma.websitePreview.createMany({ data: urls.map(url => ({ url })), skipDuplicates: true });
}

/** Asks for a new picture. The old one stays until then. False when it was taken after `before`, or is already on its way. */
export async function refresh(url: string, before: Date): Promise<boolean> {
  const { count } = await prisma.websitePreview.updateMany({
    where: { url, status: { not: null }, OR: [{ checkedAt: null }, { checkedAt: { lt: before } }] },
    data: { status: null, attempts: 0 },
  });
  return count > 0;
}

/** The next website without a picture: fewest tries first, so a bad one never holds up the others, then the newest. */
export const next = (skip: string[]): Promise<WebsitePreview | null> =>
  prisma.websitePreview.findFirst({ where: { status: null, id: { notIn: skip } }, orderBy: [{ attempts: 'asc' }, { createdAt: 'desc' }] });

export async function countAttempt(id: string, by: 1 | -1): Promise<void> {
  await prisma.websitePreview.updateMany({ where: { id }, data: { attempts: { increment: by } } });
}

export async function finish(id: string, data: { title: string | null; canEmbed: boolean; width: number; height: number }): Promise<void> {
  await prisma.websitePreview.updateMany({ where: { id }, data: { ...data, status: 'READY', checkedAt: new Date() } });
}

/** Given up. A website that had a picture before keeps showing it. */
export async function fail(where: { id: string } | { status: null; attempts: { gte: number } }): Promise<void> {
  await prisma.websitePreview.updateMany({ where: { ...where, checkedAt: null }, data: { status: 'FAILED' } });
  await prisma.websitePreview.updateMany({ where: { ...where, checkedAt: { not: null } }, data: { status: 'READY' } });
}
