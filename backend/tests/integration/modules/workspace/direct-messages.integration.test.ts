import 'express-async-errors';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase;
let routes: typeof import('@/modules/workspace/workspace.routes.js');
let direct: typeof import('@/modules/workspace/direct-messages.js');
const ana = randomUUID(), ben = randomUUID(), cleo = randomUUID(), quiet = randomUUID(), recruiterId = randomUUID(), companyId = randomUUID();
const as = (userId: string): Actor => ({ userId, platformRole: 'BUILDER', memberships: [] });
const recruiter: Actor = { userId: recruiterId, platformRole: 'COMPANY_USER', memberships: [{ companyId, role: 'RECRUITER' }] };
const files = { resolveUrl: vi.fn(async (id: string) => 'https://files.test/' + id) };

function app(actor: Actor) {
  const server = express();
  server.use(express.json());
  server.use((req, _res, next) => { req.auth = actor; next(); });
  server.use(direct.createDirectMessageRoutes());
  server.use(routes.createWorkspaceRoutes(files as unknown as Parameters<typeof routes.createWorkspaceRoutes>[0]));
  const errors: ErrorRequestHandler = (e, _req, res, _next) => { res.status(e.status ?? 500).json({ error: e.code ?? e.message }); };
  server.use(errors);
  return server;
}
const start = (from: string, to: string) => request(app(as(from))).post(`/builders/${to}/conversation`);
const send = (from: string, conversationId: string, text: string) => request(app(as(from))).post(`/conversations/${conversationId}/messages`).send({ text, clientMessageId: randomUUID() });
const list = async (userId: string, source = 'all') => (await request(app(as(userId))).get('/conversations?source=' + source)).body;

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  routes = await import('@/modules/workspace/workspace.routes.js');
  direct = await import('@/modules/workspace/direct-messages.js');
  await db.prisma.user.createMany({ data: [
    { id: ana, email: 'ana@dm.test', displayName: 'Ana', role: 'BUILDER' },
    { id: ben, email: 'ben@dm.test', displayName: 'Ben', role: 'BUILDER' },
    { id: cleo, email: 'cleo@dm.test', displayName: 'Cleo', role: 'BUILDER' },
    { id: quiet, email: 'quiet@dm.test', displayName: 'Quiet', role: 'BUILDER' },
    { id: recruiterId, email: 'recruiter@dm.test', displayName: 'Recruiter', role: 'COMPANY_USER' },
  ] });
  await db.prisma.builderProfile.createMany({ data: [
    { userId: ana, username: 'ana', visibility: 'PUBLIC' },
    { userId: ben, username: 'ben', visibility: 'PUBLIC', headline: 'Designer' },
    { userId: cleo, username: 'cleo', visibility: 'PUBLIC' },
    { userId: quiet, username: 'quiet', visibility: 'PUBLIC', allowBuilderMessages: false },
  ] });
  await db.prisma.company.create({ data: { id: companyId, slug: 'dm-co', legalName: 'DM Co', displayName: 'DM Co' } });
  await db.prisma.companyMember.create({ data: { companyId, userId: recruiterId, role: 'RECRUITER', status: 'ACTIVE' } });
}, 120_000);
afterAll(async () => {
  const { prisma } = await import('@/lib/prisma.js');
  await prisma.$disconnect();
  if (db) await stopTestDatabase(db);
});

describe('builder-to-builder messages', () => {
  let id = '';

  it('starts as a request: one message, waiting under Requests', async () => {
    const opened = await start(ana, 'ben');
    expect(opened.status).toBe(200);
    id = opened.body.data.id;
    expect(opened.body.data).toMatchObject({ kind: 'DIRECT', companyId: null, startedById: ana, acceptedAt: null });
    // Opening again finds the same thread, from either side's username order.
    expect((await start(ana, 'ben')).body.data.id).toBe(id);

    expect((await send(ana, id, 'Hi Ben, I liked your checkout proof.')).status).toBe(201);
    expect((await send(ana, id, 'Are you free to chat?')).body.error).toBe('REQUEST_PENDING');
    expect(await db.prisma.workspaceNotification.findFirst({ where: { userId: ben } })).toMatchObject({ title: 'Ana wants to message you', href: '/user/messages?source=requests&conversation=' + id, companyId: null });

    const benAll = await list(ben), benRequests = await list(ben, 'requests');
    expect(benAll.data).toEqual([]);
    expect(benAll.meta.requests).toBe(1);
    expect(benRequests.data).toEqual([expect.objectContaining({ id, request: 'received', peer: expect.objectContaining({ username: 'ana', displayName: 'Ana' }) })]);
    expect((await list(ana, 'builders')).data).toEqual([expect.objectContaining({ id, request: 'sent', peer: expect.objectContaining({ username: 'ben', headline: 'Designer' }) })]);
  });

  it('opens when accepted, and both sides can write', async () => {
    expect((await request(app(as(ana))).post(`/conversations/${id}/accept`)).status).toBe(403);
    expect((await request(app(as(ben))).post(`/conversations/${id}/accept`)).body.data.acceptedAt).not.toBeNull();
    expect((await send(ben, id, 'Sure, happy to.')).status).toBe(201);
    expect((await send(ana, id, 'Great!')).status).toBe(201);
    expect(await db.prisma.workspaceNotification.findFirst({ where: { userId: ana }, orderBy: { createdAt: 'desc' } })).toMatchObject({ title: 'New message from Ben', href: '/user/messages?conversation=' + id });
    expect((await list(ben)).data.map((row: { id: string }) => row.id)).toEqual([id]);
  });

  it('a reply accepts a request too', async () => {
    const opened = (await start(cleo, 'ana')).body.data.id;
    await send(cleo, opened, 'Hello Ana');
    expect((await send(ana, opened, 'Hi Cleo')).status).toBe(201);
    expect((await db.prisma.conversation.findUniqueOrThrow({ where: { id: opened } })).acceptedAt).not.toBeNull();
  });

  it('a deleted request stops that builder, until the other one reaches out', async () => {
    const opened = (await start(cleo, 'ben')).body.data.id;
    await send(cleo, opened, 'Hello Ben');
    expect((await request(app(as(ben))).post(`/conversations/${opened}/decline`)).status).toBe(200);
    expect((await send(cleo, opened, 'Please?')).status).toBe(403);
    expect((await start(cleo, 'ben')).status).toBe(403);
    expect((await list(ben, 'requests')).data).toEqual([]);
    // Ben changes his mind and messages Cleo himself: that reopens the same thread.
    expect((await start(ben, 'cleo')).body.data).toMatchObject({ id: opened, declinedAt: null });
    expect((await send(cleo, opened, 'Thanks!')).status).toBe(201);
  });

  it('refuses yourself, builders who turned it off, and strangers', async () => {
    expect((await start(ana, 'ana')).body.error).toBe('CANNOT_MESSAGE_SELF');
    expect((await start(ana, 'quiet')).status).toBe(403);
    expect((await request(app(as(cleo))).get(`/conversations/${id}/messages`)).status).toBe(404);
    expect((await request(app(recruiter)).get(`/conversations/${id}/messages`)).status).toBe(404);
    expect((await request(app(recruiter)).post(`/builders/ben/conversation`)).status).toBe(403);
  });

  it('shows an attachment to both builders and nobody else', async () => {
    const message = await db.prisma.conversationMessage.findFirstOrThrow({ where: { conversationId: id } });
    const objectId = randomUUID();
    await db.prisma.messageAttachment.create({ data: { messageId: message.id, objectId, filename: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10 } });
    expect(await routes.workspaceFileVisible(objectId, as(ana))).toBe(true);
    expect(await routes.workspaceFileVisible(objectId, as(ben))).toBe(true);
    expect(await routes.workspaceFileVisible(objectId, as(cleo))).toBe(false);
    expect(await routes.workspaceFileVisible(objectId, recruiter)).toBe(false);
  });

  it(`caps new conversations at ${10} a day`, async () => {
    const sender = randomUUID();
    await db.prisma.user.create({ data: { id: sender, email: 'busy@dm.test', displayName: 'Busy', role: 'BUILDER', builderProfile: { create: { username: 'busy', visibility: 'PUBLIC' } } } });
    for (let i = 0; i < direct.REQUESTS_PER_DAY; i++) {
      const target = randomUUID();
      await db.prisma.user.create({ data: { id: target, email: `t${i}@dm.test`, displayName: `T${i}`, role: 'BUILDER', builderProfile: { create: { username: `t${i}`, visibility: 'PUBLIC' } } } });
      expect((await start(sender, `t${i}`)).status).toBe(200);
    }
    expect((await start(sender, 'ana')).status).toBe(429);
  });

  it('leaves hiring chats as they were', async () => {
    const hiring = await request(app(recruiter)).post(`/companies/${companyId}/conversations`).send({ builderId: ben });
    expect(hiring.body.data).toMatchObject({ kind: 'HIRING', companyId, peerId: null });
    const companyList = await request(app(recruiter)).get('/conversations?companyId=' + companyId);
    expect(companyList.body.data.map((row: { id: string }) => row.id)).toEqual([hiring.body.data.id]);
  });
});
