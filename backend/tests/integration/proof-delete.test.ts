import { randomUUID } from 'node:crypto';
import type { ProofStatus } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';

let db: TestDatabase;
let proofs: ReturnType<typeof import('@/modules/proof/proof.service.js').createProofService>;
let attach: typeof import('@/modules/proof/proof.service.js').getAttachableProof;
let applications: typeof import('@/modules/application/application.repository.js');
let mapper: typeof import('@/modules/application/application.mapper.js');
const ownerId = randomUUID(), companyId = randomUUID();
const owner: Actor = { userId: ownerId, platformRole: 'BUILDER', memberships: [] };
const removeStored = vi.fn(async (_key: string) => {});
let skillId = '', n = 0;

async function upload(proofId: string, sortOrder: number) {
  const id = randomUUID();
  await db.prisma.storageObject.create({ data: { id, purpose: 'PROOF_EVIDENCE', key: 'proofs/' + id, status: 'READY', originalName: 'file.png', mimeType: 'image/png', sizeBytes: 100, uploadedById: ownerId, bucket: 'test' } });
  await db.prisma.proofFile.create({ data: { proofId, kind: 'FILE', objectId: id, sortOrder } });
  return id;
}
/** A proof with one picture on its page and one upload that is not placed, so it is never sent to a company. */
async function makeProof(status: ProofStatus = 'PUBLISHED') {
  const { id } = await db.prisma.proof.create({ data: { ownerId, slug: 'delete-' + ++n, title: 'Delete ' + n, summary: 'Summary', description: 'Text', status, publishedAt: status === 'DRAFT' ? null : new Date(), archivedAt: status === 'ARCHIVED' ? new Date() : null, skills: { create: [{ skillId }] } } });
  const placed = await upload(id, 0), loose = await upload(id, 1);
  await db.prisma.proof.update({ where: { id }, data: { contentBlocks: [{ id: 'c-1', type: 'image', objectId: placed }] } });
  return { id, placed, loose };
}
const storedIds = async (ids: string[]) => (await db.prisma.storageObject.findMany({ where: { id: { in: ids } } })).map(o => o.id);

beforeAll(async () => {
  db = await startTestDatabase(); process.env.DATABASE_URL = db.databaseUrl;
  const [service, { createFileService }, { isFileInUse }] = await Promise.all([import('@/modules/proof/proof.service.js'), import('@/modules/file/file.service.js'), import('@/modules/file/file-usage.js')]);
  const storage = { delete: removeStored, createSignedReadUrl: async (key: string) => 'https://media.test/' + key };
  const fileService = createFileService({ storage: storage as never, bucket: 'test', publicUrlTtlSeconds: 60, privateUrlTtlSeconds: 60, isInUse: isFileInUse });
  proofs = service.createProofService({ fileService }); attach = service.getAttachableProof;
  applications = await import('@/modules/application/application.repository.js');
  mapper = await import('@/modules/application/application.mapper.js');
  await db.prisma.user.create({ data: { id: ownerId, email: ownerId + '@delete.test', displayName: 'Owner', role: 'BUILDER', builderProfile: { create: { username: 'dl-' + ownerId.slice(0, 8), visibility: 'PUBLIC' } } } });
  await db.prisma.company.create({ data: { id: companyId, slug: 'delete-co', legalName: 'Co', displayName: 'Co' } });
  const categoryId = (await db.prisma.skillCategory.create({ data: { slug: 'dl-cat', name: 'DL cat', colorToken: 'blue' } })).id;
  skillId = (await db.prisma.skill.create({ data: { slug: 'dl-skill', name: 'DL skill', categoryId } })).id;
}, 120_000);
afterAll(async () => { const { prisma } = await import('@/lib/prisma.js'); await prisma.$disconnect(); if (db) await stopTestDatabase(db); });
beforeEach(() => { removeStored.mockReset(); removeStored.mockResolvedValue(undefined); });

describe('deleting a proof', () => {
  it.each(['DRAFT', 'PUBLISHED', 'FEATURED', 'ARCHIVED'] as const)('removes a %s proof and the files only it used', async status => {
    const p = await makeProof(status);
    await proofs.deleteProof(owner, p.id);
    expect(await db.prisma.proof.findUnique({ where: { id: p.id } })).toBeNull();
    expect(await storedIds([p.placed, p.loose])).toEqual([]);
    expect(removeStored).toHaveBeenCalledWith('proofs/' + p.placed);
  });

  it('tells another builder that the proof does not exist, and keeps it', async () => {
    const p = await makeProof();
    await expect(proofs.deleteProof({ ...owner, userId: randomUUID() }, p.id)).rejects.toMatchObject({ status: 404, code: 'PROOF_NOT_FOUND' });
    expect(await db.prisma.proof.findUnique({ where: { id: p.id } })).not.toBeNull();
  });

  it('still deletes the proof when a file cannot be removed from storage', async () => {
    const p = await makeProof();
    removeStored.mockRejectedValue(new Error('storage is down'));
    await proofs.deleteProof(owner, p.id);
    expect(await db.prisma.proof.findUnique({ where: { id: p.id } })).toBeNull();
  });

  it('leaves a company the copy that was sent with an application', async () => {
    const p = await makeProof();
    const job = await db.prisma.opportunity.create({ data: { companyId, slug: 'delete-job', title: 'Job', type: 'FULL_TIME', workMode: 'REMOTE', experienceLevel: 'JUNIOR', status: 'PUBLISHED', publishedAt: new Date() } });
    const sent = await applications.createApplication({ opportunityId: job.id, builderId: ownerId, proofs: [await attach(p.id, ownerId)] });
    expect(mapper.toCompanyApplicationDto(sent).proofs[0]).toMatchObject({ proofId: p.id, proofAvailable: true });

    await proofs.deleteProof(owner, p.id);

    const after = (await applications.findById(sent.id))!;
    for (const dto of [mapper.toCompanyApplicationDto(after), mapper.toBuilderApplicationDto(after)]) {
      expect(dto.proofs).toHaveLength(1);
      expect(dto.proofs[0]).toMatchObject({ proofId: p.id, snapshotTitle: sent.proofs[0]!.snapshotTitle, proofAvailable: false });
    }
    expect(await storedIds([p.placed, p.loose])).toEqual([p.placed]);
  });

  it('leaves a company the copy that was entered in a challenge', async () => {
    const p = await makeProof(), copy = await attach(p.id, ownerId);
    const challenge = await db.prisma.companyChallenge.create({ data: { companyId, title: 'Challenge', brief: {} } });
    const entry = await db.prisma.challengeSubmission.create({ data: { challengeId: challenge.id, builderId: ownerId, proofId: p.id, snapshot: copy.snapshot, evidenceObjectIds: copy.evidenceObjectIds } });
    await proofs.deleteProof(owner, p.id);
    expect(await db.prisma.challengeSubmission.findUnique({ where: { id: entry.id } })).toMatchObject({ proofId: p.id, snapshot: { title: copy.snapshotTitle } });
    expect(await storedIds([p.placed, p.loose])).toEqual([p.placed]);
  });
});
