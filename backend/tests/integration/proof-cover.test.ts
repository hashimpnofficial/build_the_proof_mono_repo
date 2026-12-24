import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import { snapshotThumbnail } from '@/modules/application/snapshot-thumbnail.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase, server: express.Express;
let proofs: ReturnType<typeof import('@/modules/proof/proof.service.js').createProofService>;
let attach: typeof import('@/modules/proof/proof.service.js').getAttachableProof;
const ownerId = randomUUID(), otherId = randomUUID(), companyId = randomUUID();
const owner: Actor = { userId: ownerId, platformRole: 'BUILDER', memberships: [] };
const recruiter: Actor = { userId: randomUUID(), platformRole: 'COMPANY_USER', memberships: [{ companyId, role: 'RECRUITER' }] };
let actor: Actor = owner, skillId = '', n = 0;
const link = (id: string) => 'https://media.test/' + id + '.png';
const fromObject = async (o: { id: string } | null) => (o ? link(o.id) : null);
// Like the real file service: the same signing is also reachable from resolveUrl.
const files = { resolveUrl: Object.assign(async (id: string) => link(id), { fromObject }), resolveUrlFromObject: fromObject };

async function upload(proofId: string, sortOrder: number, extra: { mimeType?: string; status?: 'READY' | 'PENDING' } = {}) {
  const id = randomUUID();
  await db.prisma.storageObject.create({ data: { id, purpose: 'PROOF_EVIDENCE', key: 'proofs/' + proofId + '/evidence/' + id, status: 'READY', originalName: 'file.png', mimeType: 'image/png', sizeBytes: 100, uploadedById: ownerId, bucket: 'test', ...extra } });
  const file = await db.prisma.proofFile.create({ data: { proofId, kind: 'FILE', objectId: id, sortOrder } });
  return { id, fileId: file.id };
}
/** A published proof whose page places one picture, plus a second upload that is not placed. */
async function published() {
  const slug = 'cover-' + ++n;
  const proof = await db.prisma.proof.create({ data: { ownerId, slug, title: 'Cover ' + n, summary: 'Summary', description: 'Text', status: 'PUBLISHED', publishedAt: new Date(2026, 0, n), skills: { create: [{ skillId }] } } });
  const placed = await upload(proof.id, 0), cover = await upload(proof.id, 1);
  await db.prisma.proof.update({ where: { id: proof.id }, data: { contentBlocks: [{ id: 'c-1', type: 'image', objectId: placed.id }] } });
  return { id: proof.id, slug, placed, cover };
}

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  const service = await import('@/modules/proof/proof.service.js');
  proofs = service.createProofService({ fileService: files as never }); attach = service.getAttachableProof;
  const [{ createProofPublicController }, { createBookmarkRoutes }, { createWorkspaceRoutes }, { createPortfolioRoutes }] = await Promise.all([
    import('@/modules/proof/proof-public.controller.js'), import('@/modules/workspace/bookmarks.routes.js'), import('@/modules/workspace/workspace.routes.js'), import('@/modules/workspace/portfolio.routes.js')]);
  const pub = createProofPublicController(files.resolveUrl as never);
  server = express(); server.use(express.json());
  server.use((req, _res, next) => { req.auth = actor; next(); });
  server.get('/public/proofs/:slug', pub.getPublicProofBySlug);
  server.use(createBookmarkRoutes(files.resolveUrl as never)); server.use(createPortfolioRoutes(files as never)); server.use(createWorkspaceRoutes(files as never));
  server.use(((e: { status?: number; code?: string; message?: string }, _req, res, _next) => res.status(e.status ?? 500).json({ error: e.code ?? e.message })) as express.ErrorRequestHandler);
  for (const id of [ownerId, otherId]) await db.prisma.user.create({ data: { id, email: id + '@cover.test', displayName: 'Cover Builder', role: 'BUILDER', builderProfile: { create: { username: 'cv-' + id.slice(0, 8), visibility: 'PUBLIC' } } } });
  await db.prisma.company.create({ data: { id: companyId, slug: 'cover-co', legalName: 'Co', displayName: 'Co' } });
  const category = await db.prisma.skillCategory.create({ data: { slug: 'cv-cat', name: 'CV cat', colorToken: 'blue' } });
  skillId = (await db.prisma.skill.create({ data: { slug: 'cv-skill', name: 'CV skill', categoryId: category.id } })).id;
}, 120_000);
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); });
beforeEach(() => { actor = owner; });

describe('choosing a cover', () => {
  it('saves an uploaded image as the cover and clears it again', async () => {
    const p = await published();
    expect((await proofs.updateProof(owner, p.id, { coverObjectId: p.cover.id })).coverObjectId).toBe(p.cover.id);
    expect((await proofs.updateProof(owner, p.id, { title: 'Renamed' })).coverObjectId).toBe(p.cover.id);
    expect((await proofs.updateProof(owner, p.id, { coverObjectId: null })).coverObjectId).toBeNull();
  });

  it('refuses a file that is on another proof, is not an image, or has not finished uploading', async () => {
    const p = await published(), other = await published();
    const pdf = await upload(p.id, 2, { mimeType: 'application/pdf' }), pending = await upload(p.id, 3, { status: 'PENDING' });
    for (const coverObjectId of [other.cover.id, pdf.id, pending.id, randomUUID()]) {
      await expect(proofs.updateProof(owner, p.id, { coverObjectId })).rejects.toMatchObject({ status: 422, code: 'EVIDENCE_NOT_FOUND' });
    }
  });

  it('refuses another builder, and a cover on a proof that does not exist yet', async () => {
    const p = await published();
    await expect(proofs.updateProof({ ...owner, userId: otherId }, p.id, { coverObjectId: p.cover.id })).rejects.toMatchObject({ status: 404 });
    await expect(proofs.createProof(owner, { title: 'New', summary: '', description: '', skillIds: [], coverObjectId: p.cover.id })).rejects.toMatchObject({ status: 422 });
  });

  it('does not count a cover as the work itself', async () => {
    const proof = await db.prisma.proof.create({ data: { ownerId, slug: 'cover-only', title: 'Only a cover', summary: '', description: '', skills: { create: [{ skillId }] } } });
    const cover = await upload(proof.id, 0);
    await proofs.updateProof(owner, proof.id, { coverObjectId: cover.id });
    await expect(proofs.submitProof(owner, proof.id)).rejects.toMatchObject({ code: 'PROOF_INCOMPLETE' });
  });

  it('forgets the cover when its file is removed', async () => {
    const p = await published();
    await proofs.updateProof(owner, p.id, { coverObjectId: p.cover.id });
    await proofs.removeEvidence(owner, p.id, p.cover.fileId);
    expect((await proofs.getProof(owner, p.id)).coverObjectId).toBeNull();
  });
});

describe('where the cover shows', () => {
  it('is the picture of the public proof but not part of its page', async () => {
    const p = await published();
    expect((await request(server).get('/public/proofs/' + p.slug)).body.data.thumbnailUrl).toBe(link(p.placed.id));
    await proofs.updateProof(owner, p.id, { coverObjectId: p.cover.id });
    const { body } = await request(server).get('/public/proofs/' + p.slug);
    expect(body.data.thumbnailUrl).toBe(link(p.cover.id));
    expect(body.data.files.map((f: { objectId: string }) => f.objectId)).toEqual([p.placed.id]);
  });

  it('stays off the page of a proof whose files are listed outside its blocks', async () => {
    const p = await published();
    await db.prisma.proof.update({ where: { id: p.id }, data: { contentBlocks: [{ id: 'old', type: 'text', value: 'Older layout' }], coverObjectId: p.cover.id } });
    const { body } = await request(server).get('/public/proofs/' + p.slug);
    expect(body.data.thumbnailUrl).toBe(link(p.cover.id));
    expect(body.data.files.map((f: { objectId: string }) => f.objectId)).toEqual([p.placed.id]);
  });

  it('is the picture in bookmarks, which otherwise use the first placed image', async () => {
    const p = await published();
    await db.prisma.proofSave.create({ data: { userId: otherId, proofId: p.id } });
    actor = { ...owner, userId: otherId };
    const picture = async () => (await request(server).get('/bookmarks?type=proof')).body.data.find((i: { id: string }) => i.id === p.id).imageUrl;
    expect(await picture()).toBe(link(p.placed.id));
    await db.prisma.proof.update({ where: { id: p.id }, data: { coverObjectId: p.cover.id } });
    expect(await picture()).toBe(link(p.cover.id));
  });

  it('is the picture in both company talent lists', async () => {
    const p = await published();
    await proofs.updateProof(owner, p.id, { coverObjectId: p.cover.id });
    actor = recruiter;
    const list = await request(server).get('/companies/' + companyId + '/talent-proofs');
    expect(list.body.data.find((i: { id: string }) => i.id === p.id).thumbnailUrl).toBe(link(p.cover.id));
    const people = await request(server).get('/companies/' + companyId + '/talent');
    expect(people.body.data.find((i: { id: string }) => i.id === ownerId).proofs.find((i: { id: string }) => i.id === p.id).thumbnailUrl).toBe(link(p.cover.id));
  });

  it('goes with an application, without joining the files the company reads', async () => {
    const p = await published();
    await proofs.updateProof(owner, p.id, { coverObjectId: p.cover.id });
    const sent = await attach(p.id, ownerId);
    expect(sent.snapshot.files.map(f => f.objectId)).toEqual([p.placed.id]);
    expect(sent.evidenceObjectIds).toEqual([p.placed.id, p.cover.id]);
    expect(await snapshotThumbnail(sent.snapshot, files.resolveUrl)).toBe(link(p.cover.id));
    expect(await snapshotThumbnail(sent.snapshot, async id => (id === p.cover.id ? null : link(id)))).toBe(link(p.placed.id));
  });
});
