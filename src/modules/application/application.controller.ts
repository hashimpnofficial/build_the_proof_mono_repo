import type { Request, Response } from 'express';
import * as service from './application.service.js';
import { toCompanyApplicationDto, toBuilderApplicationDto } from './application.mapper.js';

export async function createApplication(req: Request, res: Response) {
  const { opportunityId } = req.params as { opportunityId: string };
  const application = await service.createApplication(req.auth!, opportunityId, req.body);
  res.status(201).json({ data: toBuilderApplicationDto(application) });
}

export async function updateStage(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const application = await service.updateStage(
    req.auth!,
    id,
    req.body.toStage,
    req.body.note,
    new Date(req.body.expectedUpdatedAt)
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
  const applications = await service.getCompanyApplications(req.auth!, companyId, req.query);
  res.json({
    data: applications.map(toCompanyApplicationDto),
    meta: { nextCursor: null, hasMore: false }, // stub pagination
  });
}

export async function listBuilderApplications(req: Request, res: Response) {
  const applications = await service.getBuilderApplications(req.auth!, req.query);
  res.json({
    data: applications.map(toBuilderApplicationDto),
    meta: { nextCursor: null, hasMore: false }, // stub pagination
  });
}

export async function getStageCounts(req: Request, res: Response) {
  const { companyId } = req.params as { companyId: string };
  const counts = await service.getStageCounts(req.auth!, companyId, req.query.opportunityId as string);
  res.json({ data: counts });
}

export async function attachProofs(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  await service.attachProofs(req.auth!, id, req.body.proofIds);
  res.json({ success: true });
}

export async function detachProof(req: Request, res: Response) {
  const { id, attachmentId } = req.params as { id: string; attachmentId: string };
  await service.detachProof(req.auth!, id, attachmentId);
  res.json({ success: true });
}

export async function withdrawApplication(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  await service.withdrawApplication(req.auth!, id);
  res.json({ success: true });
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
    res.json({ data: toCompanyApplicationDto(application) });
  } else {
    res.json({ data: toBuilderApplicationDto(application) });
  }
}

export async function getApplicantProfile(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const profile = await service.getApplicantProfile(req.auth!, id);
  res.json({ data: profile });
}
