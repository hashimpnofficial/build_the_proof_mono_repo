import 'express-async-errors';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase;
let server: express.Express;
const fanId = randomUUID(), makerId = randomUUID(), hiddenId = randomUUID(), companyUserId = randomUUID();
let actor: Actor | null = { userId: fanId, platformRole: 'BUILDER', memberships: [] };

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  const { createBuilderFollowRoutes } = await import('@/modules/builder-profile/builder-follow.routes.js');
  server = express();
  server.use((req, _res, next) => { if (actor) req.auth = actor; next(); });
  server.use(createBuilderFollowRoutes(async (id) => 'https://files.test/' + id));
  const errors: ErrorRequestHandler = (e, _req, res, _next) => { res.status(e.status ?? 500).json({ error: e.code ?? e.message }); };
  server.use(errors);

  await db.prisma.user.createMany({ data: [
    { id: fanId, email: 'fan@follow.test', displayName: 'Fan', role: 'BUILDER' },
    { id: makerId, email: 'maker@follow.test', displayName: 'Maker', role: 'BUILDER' },
    { id: hiddenId, email: 'hidden@follow.test', displayName: 'Hidden', role: 'BUILDER' },
    { id: companyUserId, email: 'recruiter@follow.test', displayName: 'Recruiter', role: 'COMPANY_USER' },
  ] });
  await db.prisma.builderProfile.createMany({ data: [
    { userId: fanId, username: 'fan', visibility: 'PUBLIC' },
    { userId: makerId, username: 'maker', visibility: 'PUBLIC', headline: 'Product designer', avatarObjectId: 'avatar-1' },
    { userId: hiddenId, username: 'hidden', visibility: 'PRIVATE' },
  ] });
}, 120_000);
afterAll(async () => {
  const { prisma } = await import('@/lib/prisma.js');
  await prisma.$disconnect();
  if (db) await stopTestDatabase(db);
});

describe('following a builder', () => {
  it('follows once, notifies once, and unfollows', async () => {
    const first = await request(server).put('/builders/maker/follow');
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ followers: 1, followed: true });
    // Following again changes nothing and sends no second notice.
    expect((await request(server).put('/builders/maker/follow')).body.data).toEqual({ followers: 1, followed: true });
    const notices = await db.prisma.workspaceNotification.findMany({ where: { userId: makerId } });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ kind: 'followers', title: 'Fan followed you', href: '/user/builders/fan' });

    const list = await request(server).get('/me/following');
    expect(list.body.data).toEqual([expect.objectContaining({ username: 'maker', displayName: 'Maker', headline: 'Product designer', avatarUrl: 'https://files.test/avatar-1' })]);
    expect(list.body.meta).toEqual({ nextCursor: null, hasMore: false });

    expect((await request(server).delete('/builders/maker/follow')).body.data).toEqual({ followers: 0, followed: false });
    // Following again after unfollowing does not repeat the notice.
    await request(server).put('/builders/maker/follow');
    expect(await db.prisma.workspaceNotification.count({ where: { userId: makerId } })).toBe(1);
  });

  it('refuses yourself, hidden builders, companies and visitors', async () => {
    expect((await request(server).put('/builders/fan/follow')).body.error).toBe('CANNOT_FOLLOW_SELF');
    expect((await request(server).put('/builders/hidden/follow')).status).toBe(404);
    actor = { userId: companyUserId, platformRole: 'COMPANY_USER', memberships: [] };
    expect((await request(server).put('/builders/maker/follow')).status).toBe(403);
    actor = null;
    expect((await request(server).put('/builders/maker/follow')).status).toBe(401);
    actor = { userId: fanId, platformRole: 'BUILDER', memberships: [] };
  });

  it('pages the following list', async () => {
    for (let i = 0; i < 3; i++) {
      const id = randomUUID();
      await db.prisma.user.create({ data: { id, email: `b${i}@follow.test`, displayName: `B${i}`, role: 'BUILDER', builderProfile: { create: { username: `b${i}`, visibility: 'PUBLIC' } } } });
      await request(server).put(`/builders/b${i}/follow`);
    }
    const one = await request(server).get('/me/following?limit=2');
    expect(one.body.data).toHaveLength(2);
    expect(one.body.meta.hasMore).toBe(true);
    const two = await request(server).get('/me/following?limit=2&cursor=' + one.body.meta.nextCursor);
    const names = [...one.body.data, ...two.body.data].map((row: { username: string }) => row.username);
    expect(new Set(names)).toEqual(new Set(['maker', 'b0', 'b1', 'b2']));
  });
});
