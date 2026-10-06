import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditLog } from '@prisma/client';

vi.mock('@/modules/audit/audit.repository.js', () => ({
  createEntry: vi.fn(),
  findEntries: vi.fn(),
}));

const repo = await import('@/modules/audit/audit.repository.js');
const { record, listEntries } = await import('@/modules/audit/audit.service.js');

function anEntry(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: 'log-1',
    actorId: 'user-1',
    action: 'x.y',
    entityType: 'X',
    entityId: 'x-1',
    before: null,
    after: null,
    metadata: null,
    createdAt: new Date('2026-08-06T10:00:00.000Z'),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('record', () => {
  it('delegates to the repository, forwarding the given tx', async () => {
    const fakeTx = { marker: 'fake-tx' } as never;
    const entry = { actorId: 'user-1', action: 'x.y', entityType: 'X', entityId: 'x-1' };

    await record(entry, fakeTx);

    expect(repo.createEntry).toHaveBeenCalledWith(entry, fakeTx);
  });

  it('passes tx through as undefined when omitted, so the repository default (the shared prisma client) applies', async () => {
    const entry = { actorId: null, action: 'x.y', entityType: 'X', entityId: 'x-1' };

    await record(entry);

    expect(repo.createEntry).toHaveBeenCalledWith(entry, undefined);
  });
});

describe('listEntries', () => {
  it('AC-5: returns hasMore=false and nextCursor=null when the page is not full', async () => {
    vi.mocked(repo.findEntries).mockResolvedValue([anEntry()]);

    const page = await listEntries({ limit: 20 });

    expect(page.entries).toHaveLength(1);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
    expect(repo.findEntries).toHaveBeenCalledWith(expect.objectContaining({ limit: 21 }));
  });

  it('returns hasMore=true and a usable nextCursor when more rows exist than the limit', async () => {
    vi.mocked(repo.findEntries).mockResolvedValue([
      anEntry({ id: 'a', createdAt: new Date('2026-08-06T12:00:00.000Z') }),
      anEntry({ id: 'b', createdAt: new Date('2026-08-06T11:00:00.000Z') }),
      anEntry({ id: 'c', createdAt: new Date('2026-08-06T10:00:00.000Z') }), // the extra row
    ]);

    const page = await listEntries({ limit: 2 });

    expect(page.entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).not.toBeNull();
  });

  it('decodes an incoming cursor into a Date and passes it to the repository', async () => {
    vi.mocked(repo.findEntries).mockResolvedValue([]);
    const { encodeCursor } = await import('@/lib/cursor.js');
    const cursor = encodeCursor({ createdAt: '2026-08-06T10:00:00.000Z', id: 'a' });

    await listEntries({ limit: 20, cursor });

    expect(repo.findEntries).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: { createdAt: new Date('2026-08-06T10:00:00.000Z'), id: 'a' } }),
    );
  });

  it('passes entityType and entityId through to the repository', async () => {
    vi.mocked(repo.findEntries).mockResolvedValue([]);

    await listEntries({ limit: 20, entityType: 'Company', entityId: 'company-1' });

    expect(repo.findEntries).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: 'Company', entityId: 'company-1' }),
    );
  });
});
