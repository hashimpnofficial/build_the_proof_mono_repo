import type { Request, Response } from 'express';
import type { OpportunityStatus } from '@prisma/client';
import * as service from './application.service.js';
import { toCompanyApplicationDto, toBuilderApplicationDto, type ApplicationFull } from './application.mapper.js';
import { snapshotThumbnail } from './snapshot-thumbnail.js';
import type { MediaResolver } from '@/lib/media.js';

let resolveFile: MediaResolver = async () => null;

/** The routes are a shared module instance, so the file service is handed over once at startup. */
export function setApplicationFileResolver(resolve: typeof resolveFile) {
  resolveFile = resolve;
}

async function builderDto(application: ApplicationFull) {
  const { logoObjectId } = application.opportunity.company;
  return toBuilderApplicationDto(application, logoObjectId ? await resolveFile(logoObjectId) : null);
}

/** Pictures are only linked when one application is opened; a list of them would sign hundreds of links. */
async function builderDetailDto(application: ApplicationFull) {
  const [dto, pictures] = await Promise.all([builderDto(application), Promise.all(application.proofs.map(p => snapshotThumbnail(p.snapshot, resolveFile)))]);
  return { ...dto, proofs: dto.proofs.map((proof, i) => ({ ...proof, thumbnailUrl: pictures[i] ?? null })) };
}

/** A list links one picture for each candidate, their first proof. Opening one application links them all. */
async function companyDto(application: ApplicationFull, pictures: 'first' | 'all') {
  const avatarId = application.builder.builderProfile?.avatarObjectId;
  const [avatarUrl, thumbnails] = await Promise.all([
    avatarId ? resolveFile(avatarId) : null,
    Promise.all(application.proofs.map((p, i) => (pictures === 'all' || i === 0 ? snapshotThumbnail(p.snapshot, resolveFile) : null))),
  ]);
  const dto = toCompanyApplicationDto(application, avatarUrl);
  return { ...dto, proofs: dto.proofs.map((proof, i) => ({ ...proof, thumbnailUrl: thumbnails[i] ?? null })) };
}

export async function createApplication(req: Request, res: Response) {
  const { opportunityId } = req.params as { opportunityId: string };
  const application = await service.createApplication(req.auth!, opportunityId, req.body);
  res.status(201).json({ data: await builderDto(application) });
}

export async function updateStage(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const application = await service.updateStage(
    req.auth!,
    id,
    req.body.toStage,
    req.body.note,
    new Date(req.body.expectedUpdatedAt),
    req.body.candidateMessage
  );
  res.json({ data: toCompanyApplicationDto(application) });
}

export async function rejectApplication(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const application = await service.rejectApplication(req.auth!, id, req.body);
  res.json({ data: toCompanyApplicationDto(application) });
}

export async function bulkStage(req: Request, res: Response) {
  const result = await service.bulkStage(req.auth!, req.body.applicationIds, req.body.toStage);
  res.json({ data: result });
}

export async function listCompanyApplications(req: Request, res: Response) {
  const { companyId } = req.params as { companyId: string };
  const limit=Number(req.query.limit??20);
  if (req.query.page) {
    const page=Number(req.query.page);
    const [applications,total]=await Promise.all([
      service.getCompanyApplications(req.auth!, companyId, {...req.query,page,limit}),
      service.countCompanyApplications(req.auth!, companyId, req.query),
    ]);
    return res.json({
      data: await Promise.all(applications.map(item => companyDto(item, 'first'))),
      meta: { nextCursor: null, hasMore: page*limit<total, page, total },
    });
  }
  const applications = await service.getCompanyApplications(req.auth!, companyId, {...req.query,limit:limit+1});
  const hasMore=applications.length>limit,items=applications.slice(0,limit);
  res.json({
    data: await Promise.all(items.map(item => companyDto(item, 'first'))),
    meta: { nextCursor: hasMore?items.at(-1)!.id:null, hasMore },
  });
}

export async function listBuilderApplications(req: Request, res: Response) {
  const limit=Number(req.query.limit??20);
  const applications = await service.getBuilderApplications(req.auth!, {...req.query,limit:limit+1});
  const hasMore=applications.length>limit,items=applications.slice(0,limit);
  res.json({
    data: await Promise.all(items.map(builderDto)),
    meta: { nextCursor: hasMore?items.at(-1)!.id:null, hasMore },
  });
}

export async function getStageCounts(req: Request, res: Response) {
  const { companyId } = req.params as { companyId: string };
  const counts = await service.getStageCounts(req.auth!, companyId, req.query.opportunityId as string, req.query.jobStatus as OpportunityStatus | OpportunityStatus[]);
  res.json({ data: counts });
}

export async function getStageCountsByRole(req: Request, res: Response) {
  const { companyId } = req.params as { companyId: string };
  res.json({ data: await service.getStageCountsByRole(req.auth!, companyId) });
}

export async function attachProofs(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  await service.attachProofs(req.auth!, id, req.body.proofIds, req.body.shareConsent);
  res.status(204).end();
}

export async function detachProof(req: Request, res: Response) {
  const { id, attachmentId } = req.params as { id: string; attachmentId: string };
  await service.detachProof(req.auth!, id, attachmentId);
  res.status(204).end();
}

export async function withdrawApplication(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  await service.withdrawApplication(req.auth!, id);
  res.status(204).end();
}

export async function updateNotes(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const application = await service.updateNotes(req.auth!, id, req.body.internalNote);
  res.json({ data: toCompanyApplicationDto(application) });
}

export async function getHistory(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const history = await service.getHistory(req.auth!, id);
  res.json({ data: history });
}

export async function getApplicationById(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const { application, viewAs } = await service.getApplicationById(req.auth!, id);
  if (viewAs === 'COMPANY') {
    res.json({ data: await companyDto(application, 'all') });
  } else {
    res.json({ data: await builderDetailDto(application) });
  }
}

export async function getApplicantProfile(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const profile = await service.getApplicantProfile(req.auth!, id);
  res.json({ data: profile });
}
