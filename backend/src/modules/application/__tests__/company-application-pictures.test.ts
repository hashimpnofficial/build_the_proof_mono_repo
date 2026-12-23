import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

const service = vi.hoisted(() => ({ getApplicationById: vi.fn(), getCompanyApplications: vi.fn() }));
vi.mock('../application.service.js', () => service);
const { getApplicationById, listCompanyApplications, setApplicationFileResolver } = await import('../application.controller.js');

const proof = (id: string) => ({ id, proof: { visibility: 'PUBLIC', status: 'PUBLISHED' }, proofId: `live-${id}`, snapshotTitle: id, snapshot: { files: [{ objectId: `file-${id}`, mimeType: 'image/png' }] } });
const application = (id: string, avatarObjectId: string | null) => ({
  id, opportunityId: 'job', stage: 'APPLIED', stageEvents: [], interviews: [], proofs: [proof(`${id}-one`), proof(`${id}-two`)],
  opportunity: { company: { logoObjectId: null } },
  builder: { id: `builder-${id}`, displayName: 'Builder', email: 'private@example.com', phone: '12345', builderProfile: { username: 'b', headline: null, avatarObjectId } },
});
const send = async (handler: (req: Request, res: Response) => Promise<unknown>, req: object) => {
  const json = vi.fn();
  await handler({ auth: { userId: 'recruiter' }, query: {}, ...req } as unknown as Request, { json } as unknown as Response);
  return json.mock.calls[0]![0].data;
};
const resolve = vi.fn(async (objectId: string) => `https://files.example.com/${objectId}.png`);

describe('photos and work pictures in the company view', () => {
  beforeEach(() => { vi.clearAllMocks(); setApplicationFileResolver(resolve); });

  it('opening one application links the candidate photo and every proof picture', async () => {
    service.getApplicationById.mockResolvedValue({ application: application('a', 'photo-a'), viewAs: 'COMPANY' });
    const data = await send(getApplicationById, { params: { id: 'a' } });
    expect(data.applicant.avatarUrl).toBe('https://files.example.com/photo-a.png');
    expect(data.proofs.map((p: { thumbnailUrl: string }) => p.thumbnailUrl)).toEqual(['https://files.example.com/file-a-one.png', 'https://files.example.com/file-a-two.png']);
    expect(JSON.stringify(data)).not.toMatch(/private@example\.com|12345/);
  });

  it('a list links only the photo and first picture of each candidate', async () => {
    service.getCompanyApplications.mockResolvedValue([application('a', 'photo-a'), application('b', null)]);
    const data = await send(listCompanyApplications, { params: { companyId: 'c' } });
    expect(data.map((a: { applicant: { avatarUrl: string | null } }) => a.applicant.avatarUrl)).toEqual(['https://files.example.com/photo-a.png', null]);
    expect(data.map((a: { proofs: { thumbnailUrl: string | null }[] }) => a.proofs.map(p => p.thumbnailUrl))).toEqual([['https://files.example.com/file-a-one.png', null], ['https://files.example.com/file-b-one.png', null]]);
    expect(resolve).toHaveBeenCalledTimes(3);
  });
});
