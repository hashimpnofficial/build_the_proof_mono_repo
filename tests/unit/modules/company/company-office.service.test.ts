import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anOffice } from '../../../fixtures/offices.js';

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn('fake-tx')),
  },
}));

vi.mock('@/modules/company/company-office.repository.js', () => ({
  create: vi.fn(),
  findById: vi.fn(),
  findManyByCompanyId: vi.fn(),
  countByCompanyId: vi.fn(),
  demotePrimary: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));

const repo = await import('@/modules/company/company-office.repository.js');
const { createCompanyOfficeService } = await import('@/modules/company/company-office.service.js');

// isUniqueConstraintOn checks `instanceof Prisma.PrismaClientKnownRequestError`,
// so the rejection must be constructed via the real class, not a plain Error.
async function realP2002OnCompanyId(): Promise<unknown> {
  const { Prisma } = await import('@prisma/client');
  return new Prisma.PrismaClientKnownRequestError('unique violation', {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target: ['companyId'] },
  });
}

const VALID_INPUT = { label: 'Bengaluru HQ', addressLine1: '42 Indiranagar 100ft Road', city: 'Bengaluru', country: 'IN' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.countByCompanyId).mockResolvedValue(0);
});

describe('createOffice', () => {
  it('creates without a transaction when isPrimary is omitted', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.create).mockResolvedValue(anOffice());

    await service.createOffice('c1', VALID_INPUT);

    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'c1', label: 'Bengaluru HQ' }));
    expect(repo.demotePrimary).not.toHaveBeenCalled();
  });

  it('VR-74: AC-3 a 51st office is rejected with VALIDATION_FAILED, before any write', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.countByCompanyId).mockResolvedValue(50);

    await expect(service.createOffice('c1', VALID_INPUT)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('AC-1: isPrimary true demotes the existing primary in the same transaction as the insert', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.create).mockResolvedValue(anOffice({ isPrimary: true }));

    await service.createOffice('c1', { ...VALID_INPUT, isPrimary: true });

    expect(repo.demotePrimary).toHaveBeenCalledWith('c1', 'fake-tx');
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ isPrimary: true }), 'fake-tx');
  });

  it('retries once on a partial-index P2002 (companyId), then succeeds', async () => {
    const service = createCompanyOfficeService();
    const conflict = await realP2002OnCompanyId();
    vi.mocked(repo.create).mockRejectedValueOnce(conflict).mockResolvedValueOnce(anOffice({ isPrimary: true }));

    await service.createOffice('c1', { ...VALID_INPUT, isPrimary: true });

    expect(repo.create).toHaveBeenCalledTimes(2);
    expect(repo.demotePrimary).toHaveBeenCalledTimes(2);
  });

  it('409 CONCURRENT_MODIFICATION after exhausting retries', async () => {
    const service = createCompanyOfficeService();
    const conflict = await realP2002OnCompanyId();
    vi.mocked(repo.create).mockRejectedValue(conflict);

    await expect(service.createOffice('c1', { ...VALID_INPUT, isPrimary: true })).rejects.toMatchObject({
      code: 'CONCURRENT_MODIFICATION',
    });
    expect(repo.create).toHaveBeenCalledTimes(3);
  });

  it('a non-companyId error is not retried and propagates as-is', async () => {
    const service = createCompanyOfficeService();
    const otherError = new Error('boom');
    vi.mocked(repo.create).mockRejectedValue(otherError);

    await expect(service.createOffice('c1', { ...VALID_INPUT, isPrimary: true })).rejects.toBe(otherError);
    expect(repo.create).toHaveBeenCalledTimes(1);
  });
});

describe('updateOffice', () => {
  it('throws NOT_FOUND for an unknown office', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.updateOffice('c1', 'ghost', { label: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('throws NOT_FOUND when the office belongs to a different company', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'other-company' }));

    await expect(service.updateOffice('c1', 'o1', { label: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('plain field update when isPrimary is not being newly set to true', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1', isPrimary: false }));
    vi.mocked(repo.update).mockResolvedValue(anOffice({ id: 'o1', label: 'New Label' }));

    await service.updateOffice('c1', 'o1', { label: 'New Label' });

    expect(repo.update).toHaveBeenCalledWith('o1', { label: 'New Label' });
    expect(repo.demotePrimary).not.toHaveBeenCalled();
  });

  it('setting isPrimary:false is a plain update, not a transaction', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1', isPrimary: true }));
    vi.mocked(repo.update).mockResolvedValue(anOffice({ id: 'o1', isPrimary: false }));

    await service.updateOffice('c1', 'o1', { isPrimary: false });

    expect(repo.update).toHaveBeenCalledWith('o1', { isPrimary: false });
    expect(repo.demotePrimary).not.toHaveBeenCalled();
  });

  it('re-affirming isPrimary:true on an already-primary office is a plain update (no-op demotion)', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1', isPrimary: true }));
    vi.mocked(repo.update).mockResolvedValue(anOffice({ id: 'o1', isPrimary: true }));

    await service.updateOffice('c1', 'o1', { isPrimary: true });

    expect(repo.demotePrimary).not.toHaveBeenCalled();
  });

  it('AC-1: setting isPrimary:true on a non-primary office demotes the current primary in the same transaction', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1', isPrimary: false }));
    vi.mocked(repo.update).mockResolvedValue(anOffice({ id: 'o1', isPrimary: true }));

    await service.updateOffice('c1', 'o1', { isPrimary: true });

    expect(repo.demotePrimary).toHaveBeenCalledWith('c1', 'fake-tx');
    expect(repo.update).toHaveBeenCalledWith('o1', expect.objectContaining({ isPrimary: true }), 'fake-tx');
  });

  it('retries on a partial-index P2002 the same way create does', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1', isPrimary: false }));
    const conflict = await realP2002OnCompanyId();
    vi.mocked(repo.update).mockRejectedValueOnce(conflict).mockResolvedValueOnce(anOffice({ id: 'o1', isPrimary: true }));

    await service.updateOffice('c1', 'o1', { isPrimary: true });

    expect(repo.update).toHaveBeenCalledTimes(2);
  });
});

describe('deleteOffice', () => {
  it('throws NOT_FOUND for an unknown office', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.deleteOffice('c1', 'ghost')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('throws NOT_FOUND when the office belongs to a different company', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'other-company' }));

    await expect(service.deleteOffice('c1', 'o1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('AC-2: 409 OFFICE_IN_USE with the referencing count when the injected check reports one', async () => {
    const service = createCompanyOfficeService({ countReferencingOpportunities: async () => 3 });
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1' }));

    await expect(service.deleteOffice('c1', 'o1')).rejects.toMatchObject({
      code: 'OFFICE_IN_USE',
      details: { opportunityCount: 3 },
    });
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('deletes when nothing references it (default stub: 0)', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findById).mockResolvedValue(anOffice({ id: 'o1', companyId: 'c1' }));
    vi.mocked(repo.remove).mockResolvedValue(anOffice({ id: 'o1' }));

    await service.deleteOffice('c1', 'o1');
    expect(repo.remove).toHaveBeenCalledWith('o1');
  });
});

describe('listOffices', () => {
  it('delegates to the repository', async () => {
    const service = createCompanyOfficeService();
    vi.mocked(repo.findManyByCompanyId).mockResolvedValue([anOffice()]);

    const result = await service.listOffices('c1');
    expect(result).toHaveLength(1);
    expect(repo.findManyByCompanyId).toHaveBeenCalledWith('c1');
  });
});
