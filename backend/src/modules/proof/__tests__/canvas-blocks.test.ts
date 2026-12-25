import { beforeEach, describe, expect, it, vi } from 'vitest';

const findFirst = vi.fn();
const deleteFile = vi.fn();
vi.mock('@/lib/prisma.js', () => {
  const tx = { $queryRaw: vi.fn(), proofFile: { delete: (...args: unknown[]) => deleteFile(...args) } };
  return { prisma: { storageObject: { findFirst: (...args: unknown[]) => findFirst(...args) }, $transaction: (fn: (t: unknown) => unknown) => fn(tx) } };
});
vi.mock('../proof.repository.js', () => ({ findById: vi.fn(), update: vi.fn() }));

import { placedFiles } from '@/lib/content-blocks.js';
import { withProofMedia } from '@/lib/media.js';
import * as repo from '../proof.repository.js';
import { contentBlock } from '../proof.schema.js';
import { assertPublishable, createProofService } from '../proof.service.js';

const owner = { userId: 'owner', platformRole: 'BUILDER' as const, memberships: [] };
const PROOF_ID = '11111111-1111-4111-8111-111111111111';
const ONE = '22222222-2222-4222-8222-222222222222';
const TWO = '33333333-3333-4333-8333-333333333333';
const service = createProofService({ fileService: {} as never });
const valid = (block: unknown) => contentBlock.safeParse(block).success;
const items = (n: number) => Array.from({ length: n }, () => ({ objectId: ONE }));
/** Files on this proof, by id. Anything not listed is missing, as another person's file would be. */
const stored = (types: Record<string, string>) => findFirst.mockImplementation(({ where }: { where: { id: string } }) =>
  Promise.resolve(types[where.id] ? { id: where.id, key: `proofs/${PROOF_ID}/evidence/${where.id}`, mimeType: types[where.id] } : null));
const save = (block: unknown) => service.updateProof(owner, PROOF_ID, { contentBlocks: [block] as never });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repo.findById).mockResolvedValue({ id: PROOF_ID, ownerId: 'owner', status: 'DRAFT' } as never);
  vi.mocked(repo.update).mockResolvedValue({ id: PROOF_ID, status: 'DRAFT' } as never);
});

describe('canvas block schema', () => {
  it('accepts grid, file, link and a text heading', () => {
    expect(valid({ id: 'c-1', type: 'grid', items: [{ objectId: ONE, caption: 'First' }, { objectId: TWO }] })).toBe(true);
    expect(valid({ id: 'c-2', type: 'file', objectId: ONE, caption: 'Report' })).toBe(true);
    expect(valid({ id: 'c-3', type: 'link', url: 'https://example.com', title: 'Demo', note: 'Try the filters' })).toBe(true);
    expect(valid({ id: 'c-4', type: 'text', value: '', heading: 'Why' })).toBe(true);
  });

  it('holds a grid to 2 to 10 images', () => {
    expect([1, 2, 10, 11].map(n => valid({ id: 'g', type: 'grid', items: items(n) }))).toEqual([false, true, true, false]);
  });

  it('takes a gap choice on every kind of block', () => {
    for (const block of [{ type: 'grid', items: items(2) }, { type: 'image', objectId: ONE }, { type: 'video', objectId: ONE }, { type: 'file', objectId: ONE }, { type: 'link', url: 'https://example.com' }, { type: 'text', value: 'Hi' }, { type: 'heading', value: 'Hi' }]) {
      expect(valid({ id: 'c-1', ...block, gap: true }), block.type).toBe(true);
      expect(valid({ id: 'c-1', ...block, gap: 12 }), block.type).toBe(false);
    }
  });

  it('keeps the shape of an image or a video, as a sensible number', () => {
    const image = (ratio: unknown) => valid({ id: 'i', type: 'image', objectId: ONE, ratio }), video = (ratio: unknown) => valid({ id: 'v', type: 'video', objectId: ONE, ratio }), grid = (ratio: unknown) => valid({ id: 'g', type: 'grid', items: [{ objectId: ONE, ratio }, { objectId: TWO }] });
    for (const check of [image, video, grid]) expect([0.8, 1.7778, 0, -1, 1e9, '0.8', Number.NaN].map(check)).toEqual([true, true, false, false, false, false, false]);
  });

  it('rejects plain http links, long titles and unknown keys', () => {
    expect(valid({ id: 'l', type: 'link', url: 'http://example.com' })).toBe(false);
    expect(valid({ id: 'l', type: 'link', url: 'https://example.com', title: 'x'.repeat(121) })).toBe(false);
    expect(valid({ id: 'f', type: 'file', objectId: ONE, url: 'https://example.com/signed' })).toBe(false);
  });
});

describe('saving canvas blocks', () => {
  it('saves a grid whose images all belong to this proof', async () => {
    stored({ [ONE]: 'image/png', [TWO]: 'image/webp' });
    await save({ id: 'g', type: 'grid', items: [{ objectId: ONE }, { objectId: TWO }] });
    expect(repo.update).toHaveBeenCalledOnce();
  });

  it('checks every grid item, not only the first', async () => {
    stored({ [ONE]: 'image/png' });
    await expect(save({ id: 'g', type: 'grid', items: [{ objectId: ONE }, { objectId: TWO }] })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    stored({ [ONE]: 'image/png', [TWO]: 'application/pdf' });
    await expect(save({ id: 'g', type: 'grid', items: [{ objectId: ONE }, { objectId: TWO }] })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('takes documents in a file block, and not images or videos', async () => {
    stored({ [ONE]: 'application/pdf' });
    await save({ id: 'f', type: 'file', objectId: ONE });
    for (const type of ['image/png', 'video/mp4']) {
      stored({ [ONE]: type });
      await expect(save({ id: 'f', type: 'file', objectId: ONE })).rejects.toMatchObject({ code: 'EVIDENCE_NOT_FOUND' });
    }
    expect(repo.update).toHaveBeenCalledOnce();
  });
});

describe('publishing with canvas blocks', () => {
  const file = (objectId: string, status = 'READY') => ({ kind: 'FILE', objectId, object: { status } });
  const proof = (contentBlocks: unknown[], files: unknown[] = []) => ({ title: 'Canvas proof', summary: 'A short summary', skillCategoryId: 'c', skills: [{}], files, contentBlocks }) as never;

  it('counts a link, a text heading or a finished grid as work', () => {
    expect(() => assertPublishable(proof([{ id: 'l', type: 'link', url: 'https://example.com' }]))).not.toThrow();
    expect(() => assertPublishable(proof([{ id: 't', type: 'text', value: '', heading: 'Why it matters' }]))).not.toThrow();
    expect(() => assertPublishable(proof([{ id: 'g', type: 'grid', items: [{ objectId: ONE }, { objectId: TWO }] }], [file(ONE), file(TWO)]))).not.toThrow();
  });

  it('does not count empty text or a file that is not ready', () => {
    expect(() => assertPublishable(proof([{ id: 't', type: 'text', value: ' ', heading: ' ' }]))).toThrow();
    expect(() => assertPublishable(proof([{ id: 'f', type: 'file', objectId: ONE }], [file(ONE, 'PENDING')]))).toThrow();
  });
});

describe('removing a file', () => {
  it('refuses while a grid or file block still shows it', async () => {
    for (const block of [{ id: 'g', type: 'grid', items: [{ objectId: TWO }, { objectId: ONE }] }, { id: 'f', type: 'file', objectId: ONE }]) {
      vi.mocked(repo.findById).mockResolvedValue({ id: PROOF_ID, ownerId: 'owner', status: 'DRAFT', files: [{ id: 'file-1', objectId: ONE }], contentBlocks: [block] } as never);
      await expect(service.removeEvidence(owner, PROOF_ID, 'file-1')).rejects.toMatchObject({ code: 'PROOF_INCOMPLETE' });
    }
    expect(deleteFile).not.toHaveBeenCalled();
  });
});

describe('what viewers receive', () => {
  it('signs grid images and file blocks', async () => {
    const resolve = vi.fn(async (id: string) => `https://files.test/${id}`);
    const dto = await withProofMedia({ files: [], contentBlocks: [
      { id: 'g', type: 'grid', items: [{ objectId: ONE, caption: 'First' }, { objectId: TWO }], gap: true },
      { id: 'f', type: 'file', objectId: ONE },
      { id: 'l', type: 'link', url: 'https://example.com' },
    ] }, resolve);
    expect(dto.contentBlocks).toEqual([
      { id: 'g', type: 'grid', items: [{ objectId: ONE, caption: 'First', url: `https://files.test/${ONE}` }, { objectId: TWO, url: `https://files.test/${TWO}` }], gap: true },
      { id: 'f', type: 'file', objectId: ONE, url: `https://files.test/${ONE}` },
      { id: 'l', type: 'link', url: 'https://example.com' },
    ]);
  });

  it('leaves out files a canvas proof does not place, and keeps every file of an older proof', () => {
    const files = [{ objectId: ONE }, { objectId: TWO }, { objectId: null }];
    expect(placedFiles([{ id: 'c-1', type: 'image', objectId: ONE }], files)).toEqual([{ objectId: ONE }]);
    expect(placedFiles([{ id: 'a1b2', type: 'image', objectId: ONE }], files)).toEqual(files);
    expect(placedFiles([], files)).toEqual(files);
    expect(placedFiles(null, files)).toEqual(files);
  });
});
