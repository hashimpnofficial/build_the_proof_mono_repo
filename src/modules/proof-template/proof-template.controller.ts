import type { Request, Response } from 'express';
import { proofTemplateService } from './proof-template.service.js';

export class ProofTemplateController {
  async getActiveTemplates(req: Request, res: Response) {
    const templates = await proofTemplateService.getActiveTemplates();
    res.json(templates);
  }
}

export const proofTemplateController = new ProofTemplateController();
