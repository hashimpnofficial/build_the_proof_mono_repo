import { beforeEach, describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn();
vi.mock('@/lib/prisma.js', () => {
  const tx = { $queryRaw: vi.fn() };
  return { prisma: { storageObject: { findFirst: (...args: unknown[]) => findFirst(...args) }, $transaction: (fn: (t: unknown) => unknown) => fn(tx) } };
});
vi.mock('../proof.repository.js', () => ({ findById: vi.fn(), update: vi.fn() }));

import * as repo from '../proof.repository.js';
import { contentBlock } from '../proof.schema.js';
import { assertPublishable, createProofService } from '../proof.service.js';

const owner = { userId: 'owner', platformRole: 'BUILDER' as const, memberships: [] };
const PROOF_ID = '11111111-1111-4111-8111-111111111111';
const VIDEO_ID = '22222222-2222-4222-8222-222222222222';
const service = createProofService({ fileService: {} as never });
const stored = (mimeType: string) => ({ id: VIDEO_ID, key: `proofs/${PROOF_ID}/evidence/${VIDEO_ID}.mp4`, mimeType });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repo.findById).mockResolvedValue({ id: PROOF_ID, ownerId: 'owner', status: 'DRAFT' } as never);
  vi.mocked(repo.update).mockResolvedValue({ id: PROOF_ID, status: 'DRAFT' } as never);
});

describe('video content blocks', () => {
  it('accepts a link or an uploaded file in the schema', () => {
    expect(contentBlock.safeParse({ id: 'v', type: 'video', url: 'https://youtu.be/abc' }).success).toBe(true);
    expect(contentBlock.safeParse({ id: 'v', type: 'video', objectId: VIDEO_ID }).success).toBe(true);
    expect(contentBlock.safeParse({ id: 'v', type: 'video', url: 'http://youtu.be/abc' }).success).toBe(false);
  });

  it('saves a block that shows a READY video uploaded to this proof', async () => {
    findFirst.mockResolvedValue(stored('video/mp4'));
    await service.updateProof(owner, PROOF_ID, { contentBlocks: [{ id: 'v', type: 'video', objectId: VIDEO_ID }] });
    expect(findFirst).toHaveBeenCalledWith({ where: expect.objectContaining({ id: VIDEO_ID, status: 'READY', uploadedById: 'owner' }) });
    expect(repo.update).toHaveBeenCalled();
  });

  it('rejects a block with both a link and a file, or with neither', async () => {
    for (const block of [{ id: 'v', type: 'video' as const, url: 'https://youtu.be/abc', objectId: VIDEO_ID }, { id: 'v', type: 'video' as const }]) {
      await expect(service.updateProof(owner, PROOF_ID, { contentBlocks: [block] })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    }
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('rejects a file that is not on this proof, and a file that is not a video', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.updateProof(owner, PROOF_ID, { contentBlocks: [{ id: 'v', type: 'video', objectId: VIDEO_ID }] })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    findFirst.mockResolvedValue(stored('image/png'));
    await expect(service.updateProof(owner, PROOF_ID, { contentBlocks: [{ id: 'v', type: 'video', objectId: VIDEO_ID }] })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    findFirst.mockResolvedValue(stored('video/mp4'));
    await expect(service.updateProof(owner, PROOF_ID, { contentBlocks: [{ id: 'i', type: 'image', objectId: VIDEO_ID }] })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('counts an uploaded video block as evidence only once its file is READY', () => {
    const base = { title: 'Video proof', summary: 'A short summary', description: 'x'.repeat(60), skillCategoryId: 'c', skills: [{}], contentBlocks: [{ id: 'v', type: 'video', objectId: VIDEO_ID }] };
    // A block whose upload is not on the proof, or not READY yet, must not satisfy the publish gate.
    const withFile = (status: string) => ({ ...base, files: [{ kind: 'FILE', objectId: VIDEO_ID, object: { status } }] });
    expect(() => assertPublishable({ ...withFile('READY'), files: [] } as never)).toThrow();
    expect(() => assertPublishable(withFile('PENDING') as never)).toThrow();
    expect(() => assertPublishable(withFile('READY') as never)).not.toThrow();
  });
});
