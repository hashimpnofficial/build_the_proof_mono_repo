import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import { listPublicProofsQuery } from '@/modules/proof/proof-public.schema.js';

let db: TestDatabase, service: typeof import('@/modules/proof/proof-public.service.js');
const titles = async (query: Record<string, string>, ownerUsername?: string) =>
  (await service.listPublicProofs({ ...listPublicProofsQuery.parse(query), ...(ownerUsername ? { ownerUsername } : {}) })).items.map(p => p.title);

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  service = await import('@/modules/proof/proof-public.service.js');
  const people = [
    { username: 'pf-asha', headline: 'Product designer', location: 'Pune, India', availability: 'OPEN_TO_WORK', visibility: 'PUBLIC', titles: ['Checkout', 'Posters'] },
    { username: 'pf-ben', headline: 'Systems engineer', location: 'Oslo', availability: 'NOT_AVAILABLE', visibility: 'PUBLIC', titles: ['Storage'] },
    { username: 'pf-quiet', headline: 'Product designer', location: 'Pune', availability: 'OPEN_TO_WORK', visibility: 'COMPANY_ONLY', titles: ['Hidden'] },
  ] as const;
  let day = 1;
  for (const { titles: names, username, ...profile } of people) {
    const id = randomUUID();
    await db.prisma.user.create({ data: { id, email: username + '@pf.test', displayName: username, role: 'BUILDER', builderProfile: { create: { username, ...profile } } } });
    for (const title of names) await db.prisma.proof.create({ data: { ownerId: id, title, slug: 'pf-' + title.toLowerCase(), summary: title, description: '', status: 'PUBLISHED', publishedAt: new Date(2026, 0, day++), roleTitle: title === 'Posters' ? 'Art director' : null } });
  }
}, 120_000);
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); });

describe('public proofs by builder', () => {
  it('finds a role in the headline or in the role on the proof', async () => {
    expect(await titles({ role: 'DESIGNER' })).toEqual(['Posters', 'Checkout']);
    expect(await titles({ role: 'art dir' })).toEqual(['Posters']);
  });
  it('filters by location and by availability', async () => {
    expect(await titles({ location: 'pune' })).toEqual(['Posters', 'Checkout']);
    expect(await titles({ availability: 'NOT_AVAILABLE' })).toEqual(['Storage']);
  });
  it('needs every filter to match, together with the search', async () => {
    expect(await titles({ q: 'check', role: 'designer', location: 'india', availability: 'OPEN_TO_WORK' })).toEqual(['Checkout']);
    expect(await titles({ q: 'storage', role: 'designer' })).toEqual([]);
  });
  it('keeps to one builder on a profile', async () => {
    expect(await titles({ location: 'pune' }, 'pf-ben')).toEqual([]);
    expect(await titles({}, 'pf-ben')).toEqual(['Storage']);
  });
  it('ignores empty filters and refuses an unknown availability', async () => {
    expect(await titles({ role: ' ', location: '', availability: '' })).toHaveLength(3);
    expect(listPublicProofsQuery.safeParse({ availability: 'MAYBE' }).success).toBe(false);
  });
});
