import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';

let db: TestDatabase;
let service: typeof import('@/modules/builder-profile/builder-portfolio.service.js');
const builderId = randomUUID();

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  service = await import('@/modules/builder-profile/builder-portfolio.service.js');
  await db.prisma.user.create({ data: { id: builderId, email: 'stats-builder@test.local', displayName: 'Stats Builder', role: 'BUILDER' } });
  await db.prisma.builderProfile.create({ data: { userId: builderId, username: 'stats-builder', visibility: 'PUBLIC' } });
  const proof = (slug: string, data: Record<string, unknown>) => db.prisma.proof.create({ data: { ownerId: builderId, slug, title: slug, summary: 'Summary', description: 'Description', ...data } });
  const shown = await proof('shown-published', { visibility: 'PUBLIC', status: 'PUBLISHED', publishedAt: new Date() });
  const featured = await proof('shown-featured', { visibility: 'PUBLIC', status: 'FEATURED', publishedAt: new Date() });
  const draft = await proof('hidden-draft', { visibility: 'PUBLIC', status: 'DRAFT' });
  const privateProof = await proof('hidden-private', { visibility: 'PRIVATE', status: 'PUBLISHED', publishedAt: new Date() });
  await db.prisma.proofMetric.createMany({ data: [
    { proofId: shown.id, views: 10 },
    { proofId: featured.id, views: 5 },
    { proofId: draft.id, views: 100 },
    { proofId: privateProof.id, views: 100 },
  ] });
  const company = await db.prisma.company.create({ data: { slug: 'stats-company', legalName: 'Stats Co', displayName: 'Stats Co' } });
  const challenge = await db.prisma.companyChallenge.create({ data: { companyId: company.id, title: 'Stats challenge', brief: {} } });
  await db.prisma.builderBadge.createMany({ data: [
    { builderId, challengeId: challenge.id, type: 'CHALLENGE_WINNER', label: 'Winner' },
    { builderId, challengeId: challenge.id, type: 'CHALLENGE_PARTICIPANT', label: 'Participant' },
  ] });
}, 120_000);

afterAll(async () => {
  const { prisma } = await import('@/lib/prisma.js');
  await prisma.$disconnect();
  if (db) await stopTestDatabase(db);
});

it('returns the display name and counts only public, published proofs in the profile stats', async () => {
  const profile = await service.getPublicProfile('stats-builder', null);
  expect(profile.displayName).toBe('Stats Builder');
  expect(profile.stats).toEqual({ proofCount: 2, totalViews: 15, badgeCount: 2, wins: 1 });
});

it('shows availability to everyone who can see the profile, and says nothing when it is not set', async () => {
  expect((await service.getPublicProfile('stats-builder', null)).availability).toBeNull();
  await db.prisma.builderProfile.update({ where: { userId: builderId }, data: { availability: 'OPEN_TO_WORK' } });
  expect((await service.getPublicProfile('stats-builder', null)).availability).toBe('OPEN_TO_WORK');
});

it('tells the owner how often each of their proofs was viewed, and 0 before anyone has', async () => {
  const [{ list }, { toProofDto }] = await Promise.all([import('@/modules/proof/proof.repository.js'), import('@/modules/proof/proof.mapper.js')]);
  await db.prisma.proof.create({ data: { ownerId: builderId, slug: 'never-seen', title: 'never-seen', summary: 'Summary', description: 'Description' } });
  const views = Object.fromEntries((await list(builderId, { limit: 50 })).map(p => [p.slug, toProofDto(p).views]));
  expect(views).toMatchObject({ 'shown-published': 10, 'shown-featured': 5, 'never-seen': 0 });
});
