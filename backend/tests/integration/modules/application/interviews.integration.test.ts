import 'express-async-errors';
import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApplicationStage } from '@prisma/client';
import type { Actor } from '@/types/actor.js';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../../../fixtures/test-db.js';

let db: TestDatabase;
let routes: typeof import('@/modules/application/application.routes.js');
const companyId = randomUUID(), recruiterId = randomUUID(), jobId = randomUUID(), closedJobId = randomUUID();
const recruiter: Actor = { userId: recruiterId, platformRole: 'COMPANY_USER', memberships: [{ companyId, role: 'RECRUITER' }] };
const viewer: Actor = { userId: randomUUID(), platformRole: 'COMPANY_USER', memberships: [{ companyId, role: 'VIEWER' }] };
const asBuilder = (userId: string): Actor => ({ userId, platformRole: 'BUILDER', memberships: [] });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const link = 'https://meet.google.com/abc-defg-hij';
const plan = { scheduledAt: inDays(3), durationMinutes: 30, type: 'VIDEO', meetingUrl: link, instructions: 'Bring your portfolio.', notes: 'PRIVATE interview note' };

function as(actor: Actor) {
  const server = express();
  server.use(express.json());
  server.use((req, _res, next) => { req.auth = actor; next(); });
  server.use(routes.applicationRoutes);
  const errors: ErrorRequestHandler = (e, _req, res, _next) => { res.status(e.status ?? 500).json({ error: { code: e.code, message: e.message } }); };
  server.use(errors);
  return request(server);
}

let people = 0;
/** One new builder with one application, so tests do not see each other's notifications. */
async function applied(stage: ApplicationStage = 'APPLIED', opportunityId = jobId, skill?: string) {
  const n = ++people, builderId = randomUUID();
  await db.prisma.user.create({ data: { id: builderId, email: `builder${n}@interviews.test`, displayName: `Builder ${n}`, role: 'BUILDER' } });
  const profile = await db.prisma.builderProfile.create({ data: { userId: builderId, username: `interview-builder-${n}` } });
  if (skill) {
    const found = await db.prisma.skill.findFirstOrThrow({ where: { name: skill } });
    await db.prisma.builderSkill.create({ data: { profileId: profile.id, skillId: found.id } });
  }
  const application = await db.prisma.application.create({ data: { opportunityId, builderId, stage } });
  return { id: application.id, builderId, builder: asBuilder(builderId) };
}
const notices = (userId: string) => db.prisma.workspaceNotification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
const stageOf = async (id: string) => (await db.prisma.application.findUniqueOrThrow({ where: { id } })).stage;
const version = async (id: string) => (await db.prisma.application.findUniqueOrThrow({ where: { id } })).updatedAt.toISOString();

beforeAll(async () => {
  db = await startTestDatabase();
  process.env.DATABASE_URL = db.databaseUrl;
  routes = await import('@/modules/application/application.routes.js');
  await db.prisma.user.create({ data: { id: recruiterId, email: 'recruiter@interviews.test', displayName: 'Recruiter', role: 'COMPANY_USER' } });
  await db.prisma.company.create({ data: { id: companyId, slug: 'interview-company', legalName: 'Interview Company', displayName: 'Interview Company' } });
  const job = { companyId, type: 'FULL_TIME', workMode: 'REMOTE', experienceLevel: 'MID', headcount: 1 } as const;
  await db.prisma.opportunity.createMany({ data: [{ ...job, id: jobId, slug: 'designer', title: 'Designer', status: 'PUBLISHED' }, { ...job, id: closedJobId, slug: 'writer', title: 'Writer', status: 'CLOSED' }] });
  const category = await db.prisma.skillCategory.create({ data: { slug: 'interview-category', name: 'Interview category', colorToken: 'blue' } });
  await db.prisma.skill.create({ data: { slug: 'figma-test', name: 'Figma Test', categoryId: category.id } });
}, 120_000);
afterAll(async () => {
  if (routes) { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); }
  if (db) await stopTestDatabase(db);
});

describe('the job page', () => {
  it('knows the builder who applied, and nobody else', async () => {
    const { viewerContext } = await import('@/modules/application/application.repository.js');
    const app = await applied('SHORTLISTED'), other = await applied('APPLIED', closedJobId);
    expect(await viewerContext(jobId, app.builder)).toEqual({ hasApplied: true, applicationId: app.id, applicationStage: 'SHORTLISTED' });
    expect(await viewerContext(jobId, other.builder)).toBeNull();
    expect(await viewerContext(jobId, recruiter)).toBeNull();
    expect(await viewerContext(jobId, null)).toBeNull();
  });
});

describe('scheduling an interview', () => {
  it.each(['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED'] as const)('moves a candidate from %s to Interview and tells them once', async stage => {
    const app = await applied(stage);
    expect((await as(recruiter).post(`/applications/${app.id}/interviews`).send(plan)).status).toBe(201);
    expect(await stageOf(app.id)).toBe('INTERVIEW');
    expect((await db.prisma.applicationStageEvent.findMany({ where: { applicationId: app.id } })).map(e => [e.fromStage, e.toStage])).toEqual([[stage, 'INTERVIEW']]);
    const list = await notices(app.builderId);
    expect(list.map(n => [n.title, n.href])).toEqual([['Designer at Interview Company: Interview scheduled', '/user/applications/' + app.id]]);
  });

  it('shows the candidate the link and instructions, never the private note', async () => {
    const app = await applied();
    await as(recruiter).post(`/applications/${app.id}/interviews`).send(plan);
    for (const path of [`/applications/${app.id}`, `/applications/${app.id}/interviews`, '/applications', `/applications/${app.id}/history`]) {
      const res = await as(app.builder).get(path);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/PRIVATE|Auto-advanced/);
    }
    expect((await as(app.builder).get(`/applications/${app.id}`)).body.data.interviews[0]).toMatchObject({ meetingUrl: link, instructions: 'Bring your portfolio.' });
    const mail = await db.prisma.emailOutbox.findFirstOrThrow({ where: { recipient: { startsWith: `builder${people}@` } } });
    expect(mail.subject).toBe('Your interview was scheduled');
    expect(mail.body).not.toContain('PRIVATE');
  });

  it('is refused in the past, on a closed application and for people who can only view', async () => {
    const app = await applied(), hired = await applied('HIRED');
    expect((await as(recruiter).post(`/applications/${app.id}/interviews`).send({ ...plan, scheduledAt: inDays(-1) })).status).toBe(422);
    expect((await as(recruiter).post(`/applications/${hired.id}/interviews`).send(plan)).status).toBe(409);
    expect((await as(viewer).post(`/applications/${app.id}/interviews`).send(plan)).status).toBe(403);
    expect(await stageOf(app.id)).toBe('APPLIED');
    expect(await notices(app.builderId)).toHaveLength(0);
  });
});

describe('changing an interview', () => {
  const start = async () => {
    const app = await applied(), created = await as(recruiter).post(`/applications/${app.id}/interviews`).send(plan);
    return { ...app, path: `/applications/${app.id}/interviews/${created.body.data.id}` };
  };

  it('a new time marks it as moved and tells the candidate; saving it unchanged or adding a private note does not', async () => {
    const app = await start();
    const moved = await as(recruiter).patch(app.path).send({ scheduledAt: inDays(5) });
    expect(moved.body.data.status).toBe('RESCHEDULED');
    await as(recruiter).patch(app.path).send({ scheduledAt: moved.body.data.scheduledAt, meetingUrl: link, notes: 'PRIVATE again' });
    expect((await notices(app.builderId)).map(n => n.title.split(': ')[1])).toEqual(['Interview scheduled', 'Interview changed']);
  });

  it('cannot move into the past, and cancelling twice tells the candidate once', async () => {
    const app = await start();
    expect((await as(recruiter).patch(app.path).send({ scheduledAt: inDays(-1) })).status).toBe(422);
    expect((await as(recruiter).delete(app.path)).body.data.status).toBe('CANCELLED');
    await as(recruiter).delete(app.path);
    expect((await notices(app.builderId)).filter(n => n.title.endsWith('Interview cancelled'))).toHaveLength(1);
  });

  it('is refused on a closed application, except to mark it as done', async () => {
    const app = await start();
    await db.prisma.application.update({ where: { id: app.id }, data: { stage: 'HIRED' } });
    expect((await as(recruiter).patch(app.path).send({ meetingUrl: 'https://example.com/new' })).status).toBe(409);
    expect((await as(recruiter).patch(app.path).send({ status: 'COMPLETED' })).body.data.status).toBe('COMPLETED');
  });
});

describe('messages to the candidate', () => {
  it('a stage message is kept in the history and emailed; the private note is not', async () => {
    const app = await applied();
    const sent = await as(recruiter).post(`/applications/${app.id}/stage`).send({ toStage: 'SHORTLISTED', note: 'PRIVATE stage note', candidateMessage: 'We liked your work.', expectedUpdatedAt: await version(app.id) });
    expect(sent.status).toBe(200);
    await as(recruiter).post(`/applications/${app.id}/stage`).send({ toStage: 'INTERVIEW', expectedUpdatedAt: await version(app.id) });
    const seen = (await as(app.builder).get(`/applications/${app.id}`)).body.data;
    expect(seen.stageEvents.map((e: { toStage: string; message: string | null }) => [e.toStage, e.message])).toEqual([['INTERVIEW', null], ['SHORTLISTED', 'We liked your work.']]);
    expect(seen.candidateMessage).toBeNull();
    expect(JSON.stringify(seen)).not.toContain('PRIVATE');
    const mail = await db.prisma.emailOutbox.findFirstOrThrow({ where: { recipient: { startsWith: `builder${people}@` }, subject: 'Your application update: Shortlisted' } });
    expect(mail.body).toContain('We liked your work.');
    expect(mail.body).not.toContain('PRIVATE');
  });

  it('a candidate can be rejected without a reason', async () => {
    const app = await applied();
    const res = await as(recruiter).post(`/applications/${app.id}/reject`).send({ expectedUpdatedAt: await version(app.id) });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ stage: 'REJECTED', rejectionReason: null, candidateMessage: null });
  });
});

describe('the company list', () => {
  it('has numbered pages with a total, finds people by skill, and still supports a cursor', async () => {
    await db.prisma.application.deleteMany({ where: { opportunityId: closedJobId } });
    for (let i = 0; i < 5; i++) await applied(i === 0 ? 'REJECTED' : 'APPLIED', closedJobId, i === 1 ? 'Figma Test' : undefined);
    const list = `/companies/${companyId}/applications?opportunityId=${closedJobId}`;
    const pages = await Promise.all([1, 2, 3].map(page => as(recruiter).get(`${list}&limit=2&page=${page}`)));
    expect(pages.map(p => [p.body.data.length, p.body.meta.total, p.body.meta.hasMore])).toEqual([[2, 5, true], [2, 5, true], [1, 5, false]]);
    expect(new Set(pages.flatMap(p => p.body.data.map((a: { id: string }) => a.id))).size).toBe(5);

    const found = (await as(recruiter).get(`${list}&page=1&q=figma`)).body;
    expect(found.meta.total).toBe(1);
    expect(found.data[0].applicant.skills.map((s: { name: string }) => s.name)).toEqual(['Figma Test']);

    const first = (await as(recruiter).get(`${list}&limit=3`)).body, next = (await as(recruiter).get(`${list}&limit=3&cursor=${first.meta.nextCursor}`)).body;
    expect([first.data.length, next.data.length, next.meta.hasMore]).toEqual([3, 2, false]);
  });

  it('counts stages for jobs of one status only', async () => {
    const counts = async (query: string) => (await as(recruiter).get(`/companies/${companyId}/applications/stage-counts${query}`)).body.data;
    expect(await counts('?jobStatus=CLOSED')).toMatchObject({ APPLIED: 4, REJECTED: 1, INTERVIEW: 0 });
    expect((await counts('')).INTERVIEW).toBeGreaterThan(0);
  });
});
