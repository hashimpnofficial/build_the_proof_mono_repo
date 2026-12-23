import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase, portfolio: typeof import('@/modules/workspace/portfolio.routes.js');
const companyId = randomUUID(), otherCompanyId = randomUUID(), viewerId = randomUUID();
const viewer: Actor = { userId: viewerId, platformRole: 'COMPANY_USER', memberships: [{ companyId, role: 'VIEWER' }] };
const builders = { open: randomUUID(), companyOnly: randomUUID(), hidden: randomUUID(), suspended: randomUUID() };
const files = { resolveUrl: async (id: string) => 'https://media.test/' + id + '.png' };

function app(actor: Actor) {
  const server = express();
  server.use((req, _res, next) => { req.auth = actor; next(); });
  server.use(portfolio.createPortfolioRoutes(files as never));
  server.use(((error: { status?: number; name?: string; code?: string }, _req, res, _next) => res.status(error.status ?? (error.name === 'ZodError' ? 422 : 500)).json({ error: error.code })) as express.ErrorRequestHandler);
  return server;
}
const list = (query = '', company = companyId) => request(app(viewer)).get('/companies/' + company + '/talent-proofs' + query);
const titles = async (query: string) => {
  const res = await list(query);
  expect(res.status).toBe(200);
  return (res.body.data as { title: string }[]).map(p => p.title).sort();
};

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  portfolio = await import('@/modules/workspace/portfolio.routes.js');
  await db.prisma.company.createMany({ data: [{ id: companyId, slug: 'tp-company', legalName: 'One', displayName: 'One' }, { id: otherCompanyId, slug: 'tp-other', legalName: 'Two', displayName: 'Two' }] });
  const [design, code] = await Promise.all(['design', 'code'].map(slug => db.prisma.skillCategory.create({ data: { slug: 'tp-' + slug, name: 'TP ' + slug, colorToken: 'blue' } })));
  const [figma, rust] = await Promise.all([['figma', design!.id], ['rust', code!.id]].map(([slug, categoryId]) => db.prisma.skill.create({ data: { slug: 'tp-' + slug, name: 'TP ' + slug, categoryId: categoryId! } })));
  const people = [
    { id: builders.open, name: 'Asha Open', headline: 'Product designer', location: 'Pune, India', availability: 'OPEN_TO_WORK', visibility: 'PUBLIC', status: 'ACTIVE' },
    { id: builders.companyOnly, name: 'Ben Quiet', headline: 'Systems engineer', location: 'Oslo', availability: 'NOT_AVAILABLE', visibility: 'COMPANY_ONLY', status: 'ACTIVE' },
    { id: builders.hidden, name: 'Hidden Person', headline: 'Product designer', location: 'Pune', availability: 'OPEN_TO_WORK', visibility: 'PRIVATE', status: 'ACTIVE' },
    { id: builders.suspended, name: 'Suspended Person', headline: 'Product designer', location: 'Pune', availability: 'OPEN_TO_WORK', visibility: 'PUBLIC', status: 'SUSPENDED' },
  ] as const;
  for (const p of people) await db.prisma.user.create({ data: { id: p.id, email: p.id + '@tp.test', displayName: p.name, role: 'BUILDER', status: p.status, builderProfile: { create: { username: 'tp-' + p.id.slice(0, 8), headline: p.headline, location: p.location, availability: p.availability, visibility: p.visibility } } } });
  const proof = (title: string, ownerId: string, day: number, extra: object = {}) => db.prisma.proof.create({ data: { ownerId, title, slug: 'tp-' + title.toLowerCase().replaceAll(' ', '-'), summary: 'Summary of ' + title, description: 'Text', status: 'PUBLISHED', visibility: 'PUBLIC', publishedAt: new Date(2026, 0, day), ...extra } });
  await proof('Checkout screens', builders.open, 1, { skillCategoryId: design!.id, skills: { create: [{ skillId: figma!.id }] }, metric: { create: { views: 50 } } });
  await proof('Brand refresh', builders.open, 2, { skillCategoryId: design!.id, roleTitle: 'Art director', metric: { create: { views: 5 } } });
  await proof('Storage engine', builders.companyOnly, 3, { skillCategoryId: code!.id, skills: { create: [{ skillId: rust!.id }] } });
  await proof('Draft work', builders.open, 4, { status: 'DRAFT' });
  await proof('Private work', builders.open, 5, { visibility: 'PRIVATE' });
  await proof('Archived work', builders.open, 6, { archivedAt: new Date() });
  await proof('Hidden builder work', builders.hidden, 7);
  await proof('Suspended builder work', builders.suspended, 8);
});
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); });

describe('Find Talent lists proofs', () => {
  it('shows published work from public and company-only builders, newest first, and nothing hidden', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { title: string }) => p.title)).toEqual(['Storage engine', 'Brand refresh', 'Checkout screens']);
    expect(res.body.meta).toMatchObject({ totalCount: 3, hasMore: false, nextCursor: null });
    expect(res.body.data[0]).toMatchObject({ owner: { id: builders.companyOnly, displayName: 'Ben Quiet', headline: 'Systems engineer' }, skillCategory: { slug: 'tp-code' }, metrics: { views: 0 } });
  });
  it.each([
    ['category', '?category=tp-design', ['Brand refresh', 'Checkout screens']],
    ['skill', '?skill=tp-figma', ['Checkout screens']],
    ['role in the headline', '?role=engineer', ['Storage engine']],
    ['role on the proof', '?role=art%20director', ['Brand refresh']],
    ['location', '?location=pune', ['Brand refresh', 'Checkout screens']],
    ['availability', '?availability=NOT_AVAILABLE', ['Storage engine']],
    ['all filters together', '?category=tp-design&skill=tp-figma&role=designer&location=pune&availability=OPEN_TO_WORK', ['Checkout screens']],
    ['a search for a title', '?q=brand', ['Brand refresh']],
    ['a search for a builder', '?q=ben', ['Storage engine']],
    ['a search for a skill', '?q=tp%20figma', ['Checkout screens']],
    ['a search and a role, both required', '?q=checkout&role=art%20director', []],
  ])('filters by %s', async (_name, query, expected) => { expect(await titles(query)).toEqual(expected); });

  it('sorts by views with unviewed work last', async () => {
    const res = await list('?sort=views');
    expect(res.body.data.map((p: { title: string }) => p.title)).toEqual(['Checkout screens', 'Brand refresh', 'Storage engine']);
  });
  it('pages through every proof once, in both orders', async () => {
    for (const sort of ['publishedAt', 'views']) {
      const seen: string[] = []; let cursor = '';
      do {
        const res = await list('?limit=1&sort=' + sort + (cursor && '&cursor=' + cursor));
        expect(res.status).toBe(200); seen.push(...res.body.data.map((p: { title: string }) => p.title)); cursor = res.body.meta.nextCursor ?? '';
      } while (cursor && seen.length < 10);
      expect([...seen].sort()).toEqual(['Brand refresh', 'Checkout screens', 'Storage engine']);
    }
  });
  it('refuses unknown cursors and availability values', async () => {
    expect((await list('?cursor=' + randomUUID())).status).toBe(422);
    expect((await list('?availability=MAYBE')).status).toBe(422);
  });
  it('is closed to people outside the company', async () => { expect((await list('', otherCompanyId)).status).toBe(403); });
});
