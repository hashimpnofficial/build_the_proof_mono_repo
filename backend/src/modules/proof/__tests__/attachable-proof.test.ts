import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../proof.repository.js', () => ({ findById: vi.fn() }));

import * as repo from '../proof.repository.js';
import { getAttachableProof } from '../proof.service.js';

const tx = { $queryRaw: vi.fn() } as never;

/** A proof that passes every publish rule; tests break one rule at a time. */
function completeProof(over: Record<string, unknown> = {}) {
  return {
    id: 'p1', ownerId: 'owner', status: 'DRAFT', slug: 'p1', publishedAt: null,
    title: 'A real project', summary: 'Built a thing that worked', description: 'd'.repeat(60),
    skillCategoryId: 'cat', skills: [{ skill: { id: 's1', name: 'APIs' } }],
    files: [{ id: 'f1', kind: 'LINK', url: 'https://example.com', object: null, objectId: null }],
    contentBlocks: [], showClientName: false, clientName: null,
    ...over,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('what a builder may attach to an application or challenge (BTP-QA-050)', () => {
  it('accepts a complete proof and snapshots it', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof() as never);
    const result = await getAttachableProof('p1', 'owner', tx);
    expect(result.proofId).toBe('p1');
    expect(result.snapshotTitle).toBe('A real project');
  });

  it('rejects a draft that has not met the publish checklist, and says what is missing', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof({ skills: [] }) as never);
    await expect(getAttachableProof('p1', 'owner', tx)).rejects.toMatchObject({
      code: 'PROOF_NOT_ATTACHABLE',
      status: 422,
      details: { failures: expect.arrayContaining([expect.stringMatching(/skill/)]) },
    });
  });

  it('accepts a proof without a description', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof({ description: '' }) as never);
    await expect(getAttachableProof('p1', 'owner', tx)).resolves.toMatchObject({ proofId: 'p1' });
  });

  it('accepts a proof without a title, and gives the company something to call it', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof({ title: ' ', summary: '', skillCategoryId: null }) as never);
    const result = await getAttachableProof('p1', 'owner', tx);
    expect([result.snapshotTitle, result.snapshot.title]).toEqual(['Untitled proof', 'Untitled proof']);
  });

  it('rejects a proof with no evidence', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof({ files: [] }) as never);
    await expect(getAttachableProof('p1', 'owner', tx)).rejects.toMatchObject({ code: 'PROOF_NOT_ATTACHABLE' });
  });

  it('rejects an archived proof', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof({ status: 'ARCHIVED' }) as never);
    await expect(getAttachableProof('p1', 'owner', tx)).rejects.toMatchObject({ code: 'PROOF_NOT_ATTACHABLE' });
  });

  it('answers someone else\'s proof exactly like a missing one', async () => {
    vi.mocked(repo.findById).mockResolvedValue(completeProof() as never);
    await expect(getAttachableProof('p1', 'stranger', tx)).rejects.toMatchObject({ code: 'PROOF_NOT_FOUND', status: 404 });
  });
});
