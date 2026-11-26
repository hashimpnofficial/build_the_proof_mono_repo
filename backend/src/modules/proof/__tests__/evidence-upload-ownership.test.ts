import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../proof.repository.js', () => ({
  findById: vi.fn(),
  countEvidence: vi.fn(),
  sumStorageBytes: vi.fn(),
}));

import * as repo from '../proof.repository.js';
import { createProofService } from '../proof.service.js';

const owner = { userId: 'owner', platformRole: 'BUILDER' as const, memberships: [] };
const stranger = { userId: 'stranger', platformRole: 'BUILDER' as const, memberships: [] };
const upload = { filename: 'a.png', mimeType: 'image/png', sizeBytes: 1000 };

const createUpload = vi.fn();
const service = createProofService({ fileService: { createUpload } as never });
const proof = (over: Record<string, unknown> = {}) => ({ id: 'p1', ownerId: 'owner', status: 'DRAFT', ...over });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repo.countEvidence).mockResolvedValue(0);
  vi.mocked(repo.sumStorageBytes).mockResolvedValue(0);
  createUpload.mockResolvedValue({ objectId: 'o1', uploadUrl: 'https://example.test/put' });
});

describe('evidence upload tickets (BTP-QA-049)', () => {
  it('answers a non-owner exactly like a missing proof, without revealing it exists or its state', async () => {
    vi.mocked(repo.findById).mockResolvedValue(proof({ status: 'ARCHIVED' }) as never);
    await expect(service.createEvidenceUploadUrl(stranger, 'p1', upload)).rejects.toMatchObject({ code: 'PROOF_NOT_FOUND', status: 404 });
    expect(createUpload).not.toHaveBeenCalled();
  });

  it('tells the owner when the proof is in a state that cannot be edited', async () => {
    vi.mocked(repo.findById).mockResolvedValue(proof({ status: 'ARCHIVED' }) as never);
    await expect(service.createEvidenceUploadUrl(owner, 'p1', upload)).rejects.toMatchObject({ code: 'PROOF_NOT_EDITABLE', status: 409 });
  });

  it('issues a ticket bound to the declared size for the owner', async () => {
    vi.mocked(repo.findById).mockResolvedValue(proof() as never);
    await service.createEvidenceUploadUrl(owner, 'p1', upload);
    expect(createUpload).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'PROOF_EVIDENCE', sizeBytes: 1000, uploadedById: 'owner' }));
  });
});
