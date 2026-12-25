import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorageObject } from '@prisma/client';

vi.mock('@/modules/file/file.repository.js', () => ({
  findPendingOlderThan: vi.fn(),
  deleteById: vi.fn(),
}));

const repo = await import('@/modules/file/file.repository.js');
const { sweepOrphans } = await import('@/lib/storage/orphan-sweep.js');

function anOrphan(overrides: Partial<StorageObject> = {}): StorageObject {
  return {
    id: 'object-1',
    key: 'users/1/avatar/object-1.png',
    bucket: 'test-bucket',
    purpose: 'AVATAR',
    status: 'PENDING',
    originalName: 'avatar.png',
    mimeType: 'image/png',
    sizeBytes: 100,
    checksum: null,
    uploadedById: 'user-1',
    createdAt: new Date(),
    readyAt: null,
    previewStatus: null,
    previewAttempts: 0,
    previewPageCount: null,
    previewPages: null, cardStatus: null, cardAttempts: 0,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('sweepOrphans', () => {
  it('AC-3: deletes both the row and the bytes for a PENDING object older than the cutoff', async () => {
    vi.mocked(repo.findPendingOlderThan).mockResolvedValue([anOrphan({ id: 'orphan-1' })]);
    const deleteFn = vi.fn().mockResolvedValue(undefined);

    const result = await sweepOrphans({ storage: { delete: deleteFn } as never });

    expect(deleteFn).toHaveBeenCalledWith('users/1/avatar/object-1.png');
    expect(repo.deleteById).toHaveBeenCalledWith('orphan-1');
    expect(result.deletedCount).toBe(1);
  });

  it('queries with a cutoff 60 minutes in the past by default', async () => {
    vi.mocked(repo.findPendingOlderThan).mockResolvedValue([]);
    const fixedNow = new Date('2026-08-07T12:00:00.000Z');

    await sweepOrphans({ storage: { delete: vi.fn() } as never, now: () => fixedNow });

    const [cutoff] = vi.mocked(repo.findPendingOlderThan).mock.calls[0]!;
    expect(cutoff.toISOString()).toBe('2026-08-07T11:00:00.000Z');
  });

  it('retains the row when storage deletion fails so the next sweep retries', async () => {
    vi.mocked(repo.findPendingOlderThan).mockResolvedValue([anOrphan({ id: 'orphan-1' })]);
    const deleteFn = vi.fn().mockRejectedValue(new Error('object already gone'));

    await sweepOrphans({ storage: { delete: deleteFn } as never });

    expect(repo.deleteById).not.toHaveBeenCalled();
  });

  it('sweeps every orphan found, not just the first', async () => {
    vi.mocked(repo.findPendingOlderThan).mockResolvedValue([
      anOrphan({ id: 'orphan-1', key: 'a' }),
      anOrphan({ id: 'orphan-2', key: 'b' }),
    ]);
    const deleteFn = vi.fn().mockResolvedValue(undefined);

    const result = await sweepOrphans({ storage: { delete: deleteFn } as never });

    expect(repo.deleteById).toHaveBeenCalledWith('orphan-1');
    expect(repo.deleteById).toHaveBeenCalledWith('orphan-2');
    expect(result.deletedCount).toBe(2);
  });

  it('does nothing when there are no orphans', async () => {
    vi.mocked(repo.findPendingOlderThan).mockResolvedValue([]);
    const result = await sweepOrphans({ storage: { delete: vi.fn() } as never });
    expect(result.deletedCount).toBe(0);
    expect(repo.deleteById).not.toHaveBeenCalled();
  });
});
