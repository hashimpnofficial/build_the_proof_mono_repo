import 'express-async-errors';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase;
let server: express.Express;
const builderId = randomUUID(), ownerId = randomUUID(), companyId = randomUUID();
const proofId = randomUUID(), hiddenProofId = randomUUID(), opportunityId = randomUUID(), closedId = randomUUID(), challengeId = randomUUID();
const actor: Actor = { userId: builderId, platformRole: 'BUILDER', memberships: [] };
const day = (n: number) => new Date(Date.UTC(2026, 8, n));

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  const { createBookmarkRoutes } = await import('@/modules/workspace/bookmarks.routes.js');
  server = express();
  server.use((req, _res, next) => { req.auth = actor; next(); });
  server.use(createBookmarkRoutes(async (id) => 'https://files.test/' + id));
  const errors: ErrorRequestHandler = (e, _req, res, _next) => { res.status(e.status ?? 500).json({ error: e.code ?? e.message }); };
  server.use(errors);

  await db.prisma.user.createMany({ data: [
    { id: builderId, email: 'saver@bookmarks.test', displayName: 'Saver', role: 'BUILDER' },
    { id: ownerId, email: 'owner@bookmarks.test', displayName: 'Owner', role: 'BUILDER' },
  ] });
  await db.prisma.builderProfile.create({ data: { userId: ownerId, username: 'bookmark-owner', visibility: 'PUBLIC' } });
  await db.prisma.company.create({ data: { id: companyId, slug: 'bookmark-co', legalName: 'Bookmark Co', displayName: 'Bookmark Co' } });
  const office = await db.prisma.companyOffice.create({ data: { companyId, label: 'HQ', addressLine1: '1 Test Street', city: 'Chennai', region: 'Tamil Nadu', country: 'IN' } });
  const proof = { ownerId, summary: 'Summary', description: 'Description', status: 'PUBLISHED' as const, publishedAt: day(1) };
  await db.prisma.proof.create({ data: { ...proof, id: proofId, slug: 'saved-proof', title: 'Saved proof', metric: { create: { views: 245, bookmarks: 32 } } } });
  await db.prisma.proof.create({ data: { ...proof, id: hiddenProofId, slug: 'hidden-proof', title: 'Hidden proof', visibility: 'PRIVATE' } });
  const role = { companyId, type: 'INTERNSHIP' as const, workMode: 'REMOTE' as const, experienceLevel: 'INTERN' as const, publishedAt: day(1) };
  await db.prisma.opportunity.create({ data: { ...role, id: opportunityId, slug: 'designer', title: 'Product designer', status: 'PUBLISHED', headcount: 10, officeId: office.id } });
  await db.prisma.opportunity.create({ data: { ...role, id: closedId, slug: 'closed', title: 'Closed role', status: 'CLOSED' } });
  await db.prisma.companyChallenge.create({ data: { id: challengeId, companyId, title: 'Saved challenge', brief: {}, status: 'LIVE', startsAt: day(1), deadline: day(15) } });
  await db.prisma.proofSave.createMany({ data: [{ userId: builderId, proofId, createdAt: day(12) }, { userId: builderId, proofId: hiddenProofId, createdAt: day(11) }] });
  await db.prisma.opportunitySave.createMany({ data: [{ userId: builderId, opportunityId, createdAt: day(5) }, { userId: builderId, opportunityId: closedId, createdAt: day(4) }] });
  await db.prisma.challengeSave.create({ data: { userId: builderId, challengeId, createdAt: day(8) } });
}, 120_000);
afterAll(async () => {
  const { prisma } = await import('@/lib/prisma.js');
  await prisma.$disconnect();
  if (db) await stopTestDatabase(db);
});

describe('GET /bookmarks', () => {
  it('counts each type with the same visibility rules as the list', async () => {
    const all = await request(server).get('/bookmarks');
    expect(all.status).toBe(200);
    expect(all.body.data.map((i: { title: string }) => i.title)).toEqual(['Saved proof', 'Product designer']);
    expect(all.body.meta.counts).toEqual({ proof: 1, opportunity: 1 });
    const one = await request(server).get('/bookmarks?type=proof&q=designer');
    expect(one.body.data).toEqual([]);
    expect(one.body.meta.counts).toEqual({ proof: 0, opportunity: 1 });
  });

  it('leaves saved challenges out of the full list but keeps them for the challenge page', async () => {
    expect((await request(server).get('/bookmarks')).body.data.some((i: { type: string }) => i.type === 'challenge')).toBe(false);
    expect((await request(server).get('/bookmarks?type=challenge')).body.data.map((i: { title: string }) => i.title)).toEqual(['Saved challenge']);
  });

  it('returns the stored facts each card shows', async () => {
    const { body } = await request(server).get('/bookmarks');
    const [proof, role] = body.data, [challenge] = (await request(server).get('/bookmarks?type=challenge')).body.data;
    expect(proof.details).toEqual({ views: 245, saves: 32, createdAt: expect.any(String) });
    expect(role.details).toEqual({ type: 'INTERNSHIP', workMode: 'REMOTE', location: { city: 'Chennai', region: 'Tamil Nadu', country: 'IN' }, headcount: 10, applicationDeadline: null });
    expect(challenge.details).toEqual({ startsAt: day(1).toISOString(), deadline: day(15).toISOString(), participantCount: 0, coverUrl: null });
  });

  it('sorts oldest first and pages through without gaps or repeats', async () => {
    const titles: string[] = [];
    let cursor = '';
    for (let n = 0; n < 5; n++) {
      const { body } = await request(server).get('/bookmarks?sort=oldest&limit=1' + cursor);
      titles.push(...body.data.map((i: { title: string }) => i.title));
      if (!body.meta.nextCursor) break;
      cursor = '&cursor=' + body.meta.nextCursor;
    }
    expect(titles).toEqual(['Product designer', 'Saved proof']);
  });
});
