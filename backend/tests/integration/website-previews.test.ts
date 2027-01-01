import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import { ConverterUnavailableError, UnreadableFileError } from '@/modules/file/converter.client.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase, server: express.Express, websites: ReturnType<typeof import('@/modules/website/website.service.js').createWebsiteService>;
let snapshotThumbnail: typeof import('@/modules/application/snapshot-thumbnail.js').snapshotThumbnail;
const ownerId = randomUUID(), camera = vi.fn(), write = vi.fn(), logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
let actor: Actor | null = null;
const resolve = Object.assign(async () => null, { fromObject: async () => null, website: (url: string) => websites.lookup(url) });
const shot = (url: string, more = {}) => ({ url, title: 'A site', allowsFraming: true, width: 1280, height: 3000, page: Buffer.from('page'), card: Buffer.from('card'), ...more });
const row = (url: string) => db.prisma.websitePreview.findUnique({ where: { url } });
const settled = (url: string) => vi.waitFor(async () => expect((await row(url))?.status).not.toBeNull());
const ask = (url: string, refresh?: boolean) => request(server).post('/website-previews').send({ url, ...(refresh ? { refresh } : {}) });
const proof = (slug: string, blocks: object[]) => db.prisma.proof.create({ data: { ownerId, slug, title: slug, summary: 'Summary', description: 'Text', status: 'PUBLISHED', visibility: 'PUBLIC', publishedAt: new Date(), contentBlocks: blocks as never } });

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  const [{ createWebsiteService }, { createWebsiteRoutes }, { createProofPublicController }] = await Promise.all([import('@/modules/website/website.service.js'), import('@/modules/website/website.routes.js'), import('@/modules/proof/proof-public.controller.js')]);
  ({ snapshotThumbnail } = await import('@/modules/application/snapshot-thumbnail.js'));
  websites = createWebsiteService({ storage: { write }, camera, sign: async ({ key }) => 'https://files.test/' + key, ownHosts: ['www.ours.test', '.ours.test'], logger });
  const pub = createProofPublicController(resolve as never);
  server = express(); server.use(express.json()); server.use((req, _res, next) => { if (actor) req.auth = actor; next(); });
  server.use(createWebsiteRoutes(websites));
  server.get('/proofs', (req, _res, next) => { Object.defineProperty(req, 'query', { value: { limit: 20 } }); next(); }, pub.listPublicProofs); server.get('/proofs/:slug', pub.getPublicProofBySlug);
  server.use(((error: { status?: number }, _req, res, _next) => res.status(error.status ?? 500).json({ message: String(error) })) as express.ErrorRequestHandler);
  await db.prisma.user.create({ data: { id: ownerId, email: 'sites@demo.test', displayName: 'Builder', role: 'BUILDER', builderProfile: { create: { username: 'sites', visibility: 'PUBLIC' } } } });
}, 120_000);
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); });
beforeEach(async () => { await websites.run(); vi.resetAllMocks(); camera.mockImplementation(async (url: string) => shot(url)); actor = { userId: ownerId, platformRole: 'BUILDER', memberships: [] }; await db.prisma.proof.deleteMany(); await db.prisma.websitePreview.deleteMany(); });

it('shows the website of a proof that was there before, on its page, its card and the copy a company has', async () => {
  const blocks = [{ id: 'c-1', type: 'link', url: 'https://portfolio.test' }];
  await proof('old', blocks);
  const block = async () => (await request(server).get('/proofs/old')).body.data.contentBlocks[0];
  expect((await block()).site).toMatchObject({ status: 'PENDING', picture: null, cardUrl: null });
  await settled('https://portfolio.test/');
  const { id } = (await row('https://portfolio.test/'))!;
  expect(await block()).toMatchObject({ url: 'https://portfolio.test', site: { status: 'READY', title: 'A site', canEmbed: true, picture: { url: `https://files.test/websites/${id}.page.jpg`, width: 1280, height: 3000 } } });
  expect(write.mock.calls.map(call => call[0])).toEqual([`websites/${id}.page.jpg`, `websites/${id}.card.jpg`]);
  const [listed] = (await request(server).get('/proofs')).body.data;
  expect(listed.thumbnailUrl).toBe(`https://files.test/websites/${id}.card.jpg`); expect(listed.contentBlocks?.[0]).not.toHaveProperty('site');
  expect(await snapshotThumbnail({ contentBlocks: blocks, files: [] }, resolve)).toBe(`https://files.test/websites/${id}.card.jpg`);
  expect(camera).toHaveBeenCalledTimes(1);
});
it('leaves the card without a picture when the builder shows the website as a link', async () => {
  await proof('as-link', [{ id: 'c-1', type: 'link', url: 'https://login.test/', display: 'link' }]);
  await request(server).get('/proofs/as-link'); await settled('https://login.test/');
  expect((await request(server).get('/proofs')).body.data[0].thumbnailUrl).toBeNull();
});
it('never lets our own sites, or a site that redirects to them, run inside a proof', async () => {
  camera.mockImplementation(async (url: string) => shot(url.includes('sneaky') ? 'https://api.ours.test/' : url.includes('plain') ? 'http://plain.test/' : url));
  for (const url of ['https://www.ours.test/', 'https://ours.test/', 'https://builder.ours.test/x', 'https://sneaky.test/', 'https://plain.test/']) { await ask(url); await settled(url); expect((await ask(url)).body.data.canEmbed, url).toBe(false); }
  await ask('https://notours.test/'); await settled('https://notours.test/'); expect((await ask('https://notours.test/')).body.data.canEmbed).toBe(true);
});
it('tries a failing site three times and a site without a page once, and waits while the camera is away', async () => {
  camera.mockImplementation(async (url: string) => { if (url.includes('gone')) throw new UnreadableFileError('422'); throw new Error('crash'); });
  await db.prisma.websitePreview.createMany({ data: [{ url: 'https://gone.test/' }, { url: 'https://crash.test/' }] });
  for (let n = 0; n < 5; n++) await websites.run();
  expect(await row('https://gone.test/')).toMatchObject({ status: 'FAILED', attempts: 1 }); expect(await row('https://crash.test/')).toMatchObject({ status: 'FAILED', attempts: 3 });
  camera.mockRejectedValue(new ConverterUnavailableError('off'));
  await db.prisma.websitePreview.create({ data: { url: 'https://later.test/' } }); await websites.run();
  expect(await row('https://later.test/')).toMatchObject({ status: null, attempts: 0 });
});
it('takes a new picture when asked, and keeps the old one when that fails', async () => {
  const url = 'https://portfolio.test/';
  await ask(url); await settled(url);
  // Taken a moment ago: asking again at once does nothing.
  expect((await ask(url, true)).body.data.isWaiting).toBe(false);
  await db.prisma.websitePreview.update({ where: { url }, data: { checkedAt: new Date('2026-01-01') } });
  camera.mockRejectedValue(new UnreadableFileError('422'));
  await ask(url, true); await settled(url);
  expect((await ask(url)).body.data).toMatchObject({ status: 'READY', isWaiting: false, checkedAt: '2026-01-01T00:00:00.000Z' });
  camera.mockResolvedValue(shot(url, { title: 'New title' }));
  await ask(url, true); await settled(url);
  expect((await ask(url)).body.data.title).toBe('New title');
});
it('answers only signed-in builders, and only for https addresses', async () => {
  for (const url of ['http://plain.test/', 'file:///etc/passwd', 'https://user:secret@site.test/', 'nonsense']) expect((await ask(url)).status, url).toBe(422);
  actor = { userId: randomUUID(), platformRole: 'COMPANY_USER', memberships: [] }; expect((await ask('https://site.test/')).status).toBe(403);
  actor = null; expect((await ask('https://site.test/')).status).toBe(401);
  expect(await db.prisma.websitePreview.count()).toBe(0);
});
it('asks the database once for a whole list', async () => {
  const query = vi.spyOn((await import('@/lib/prisma.js')).prisma.websitePreview, 'findMany');
  await db.prisma.websitePreview.createMany({ data: ['a', 'b', 'c'].map(name => ({ url: `https://${name}.test/`, status: 'FAILED' as const })) });
  await Promise.all(['a', 'b', 'c', 'a'].map(name => websites.lookup(`https://${name}.test`)));
  expect(query).toHaveBeenCalledTimes(1); query.mockRestore();
});
