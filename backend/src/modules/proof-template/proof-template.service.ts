import { proofTemplateRepository } from './proof-template.repository.js';
import { toProofTemplateDto } from './proof-template.mapper.js';
import type { ProofTemplateDto } from './proof-template.schema.js';

export class ProofTemplateService {
  async getActiveTemplates(): Promise<ProofTemplateDto[]> {
    const templates = await proofTemplateRepository.getActiveTemplates();
    return templates.map(toProofTemplateDto);
  }
}

export const proofTemplateService = new ProofTemplateService();
