import type { Request, Response } from 'express';
import * as service from './interview.service.js';

export async function createInterview(req: Request, res: Response) {
  const { id: applicationId } = req.params as { id: string };
  const interview = await service.createInterview(req.auth!, applicationId, req.body);
  res.status(201).json({ data: interview });
}

export async function updateInterview(req: Request, res: Response) {
  const { id, interviewId } = req.params as { id: string; interviewId: string };
  const interview = await service.updateInterview(req.auth!, id, interviewId, req.body);
  res.json({ data: interview });
}

export async function deleteInterview(req: Request, res: Response) {
  const { id, interviewId } = req.params as { id: string; interviewId: string };
  const interview = await service.cancelInterview(req.auth!, id, interviewId);
  res.json({ data: interview });
}

export async function listInterviewsByApplication(req: Request, res: Response) {
  const { id: applicationId } = req.params as { id: string };
  const interviews = await service.listInterviewsByApplication(req.auth!, applicationId);
  res.json({ data: interviews });
}
