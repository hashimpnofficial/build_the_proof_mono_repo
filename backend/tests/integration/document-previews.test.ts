import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import { createLocalDriver } from '@/lib/storage/local.driver.js';

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
let db: TestDatabase, rootDir: string, server: express.Express, previews: { run(): Promise<void> };
let files: ReturnType<typeof import('@/modules/file/file.service.js').createFileService>;
let storage: ReturnType<typeof createLocalDriver>;
const ownerId = randomUUID(), convert = vi.fn();
const owner = { userId: ownerId, platformRole: 'BUILDER' as const, memberships: [] };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

async function document(data: { mimeType?: string; status?: 'READY' | 'PENDING'; purpose?: 'PROOF_EVIDENCE' | 'RESUME'; readyAt?: Date; previewAttempts?: number } = {}) {
  const id = randomUUID(), key = 'proofs/p/evidence/' + id + '.pptx';
  await storage.write(key, Buffer.from('body of ' + id), PPTX);
  await db.prisma.storageObject.create({ data: { id, key, bucket: 'local', purpose: 'PROOF_EVIDENCE', status: 'READY', readyAt: new Date(), originalName: 'Deck.pptx', mimeType: PPTX, sizeBytes: 9, uploadedById: ownerId, ...data } });
  return { id, key };
}
const row = (id: string) => db.prisma.storageObject.findUniqueOrThrow({ where: { id } });

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  rootDir = await mkdtemp(path.join(tmpdir(), 'previews-')); storage = createLocalDriver({ rootDir, baseUrl: 'http://files.test', secret: 'a'.repeat(32) });
  const [{ createFileService }, { createDocumentPreviews }, { createProofPublicController }, { createProofController }, { createProofService }] = await Promise.all([import('@/modules/file/file.service.js'), import('@/modules/file/document-preview.js'), import('@/modules/proof/proof-public.controller.js'), import('@/modules/proof/proof.controller.js'), import('@/modules/proof/proof.service.js')]);
  previews = createDocumentPreviews({ storage, converter: { convert }, logger });
  files = createFileService({ storage, bucket: 'local', publicUrlTtlSeconds: 3600, privateUrlTtlSeconds: 300, onDocument: () => {} });
  const pub = createProofPublicController(files.resolveUrl);
  server = express(); server.get('/proofs', (req, _res, next) => { Object.defineProperty(req, 'query', { value: { limit: 20 } }); next(); }, pub.listPublicProofs); server.get('/proofs/:slug', pub.getPublicProofBySlug);
  const own = createProofController({ resolve: files.resolveUrl, proofService: createProofService({ fileService: files }) });
  server.get('/own/:id', (req, _res, next) => { req.auth = owner; next(); }, own.getProof);
  await db.prisma.user.create({ data: { id: ownerId, email: 'previews@demo.test', displayName: 'Builder', role: 'BUILDER', builderProfile: { create: { username: 'previews', visibility: 'PUBLIC' } } } });
}, 120_000);
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); await rm(rootDir, { recursive: true, force: true }); });
beforeEach(async () => { vi.clearAllMocks(); await db.prisma.proofFile.deleteMany(); await db.prisma.storageObject.deleteMany(); convert.mockResolvedValue({ pageCount: 12, pages: [{ width: 1800, height: 1013, body: Buffer.from('p1') }, { width: 1800, height: 1013, body: Buffer.from('p2') }] }); });

describe('page pictures of proof documents', () => {
  it('picks up documents that were there before, and only finished proof documents', async () => {
    const old = await document({ readyAt: new Date('2026-01-01') }), pending = await document({ status: 'PENDING' }), zip = await document({ mimeType: 'application/zip' }), resume = await document({ purpose: 'RESUME' });
    await previews.run();
    expect(convert).toHaveBeenCalledTimes(1);
    expect(await row(old.id)).toMatchObject({ previewStatus: 'READY', previewPageCount: 12, previewPages: [{ width: 1800, height: 1013 }, { width: 1800, height: 1013 }], previewAttempts: 1 });
    for (const other of [pending, zip, resume]) expect((await row(other.id)).previewStatus).toBeNull();
    expect((await storage.read(old.key + '.pages/2.jpg')).toString()).toBe('p2');
    await previews.run(); expect(convert).toHaveBeenCalledTimes(1);
  });
  it('starts with the newest, and leaves a document that failed before for last', async () => {
    const bad = await document({ previewAttempts: 1 }), old = await document({ readyAt: new Date('2026-01-01') }), fresh = await document({ readyAt: new Date('2026-06-01') });
    await previews.run();
    expect(convert.mock.calls.map(call => String(call[1]))).toEqual([fresh, old, bad].map(d => 'body of ' + d.id));
  });
  it('stops after three tries, also when the API went down during the last one', async () => {
    convert.mockRejectedValue(new Error('crash'));
    const failing = await document(), crashed = await document({ previewAttempts: 3 });
    for (let n = 0; n < 5; n++) await previews.run();
    expect(convert).toHaveBeenCalledTimes(3);
    for (const { id } of [failing, crashed]) expect((await row(id)).previewStatus).toBe('FAILED');
  });
  it('shows the pages on the proof and the first one on its card, and deletes them with the file', async () => {
    const deck = await document();
    const proof = await db.prisma.proof.create({ data: { ownerId, slug: 'deck-proof', title: 'Deck', summary: 'Summary', description: 'Text', status: 'PUBLISHED', visibility: 'PUBLIC', publishedAt: new Date(), contentBlocks: [{ id: 'c-1', type: 'file', objectId: deck.id }], files: { create: [{ kind: 'FILE', objectId: deck.id, sortOrder: 0 }] } } });
    const preview = async () => (await request(server).get('/proofs/deck-proof')).body.data.files[0].preview;
    expect(await preview()).toEqual({ status: 'PENDING', pageCount: null, pages: [] });
    await previews.run();
    const shown = await preview();
    expect(shown).toMatchObject({ status: 'READY', pageCount: 12, pages: [{ width: 1800, height: 1013 }, { width: 1800, height: 1013 }] });
    expect(shown.pages[0].url).toContain(deck.key + '.pages/1.jpg?exp=');
    // The editor asks through another query, which has to load the same columns.
    expect((await request(server).get('/own/' + proof.id)).body.data.files[0].preview).toMatchObject({ status: 'READY', pageCount: 12 });
    const [card] = (await request(server).get('/proofs')).body.data;
    expect(card.thumbnailUrl).toContain('.pages/1.jpg?exp='); expect(card.files[0]).not.toHaveProperty('preview');
    await db.prisma.proof.delete({ where: { id: proof.id } });
    await files.deleteObject(deck.id, owner);
    for (const key of [deck.key, deck.key + '.pages/1.jpg', deck.key + '.pages/2.jpg']) expect(await storage.head(key)).toBeNull();
  });
});
