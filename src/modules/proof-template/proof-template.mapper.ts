import type { ProofTemplate } from '@prisma/client';
import type { ProofTemplateDto } from './proof-template.schema.js';

export function toProofTemplateDto(template: ProofTemplate): ProofTemplateDto {
  return {
    id: template.id,
    slug: template.slug,
    name: template.name,
    description: template.description,
    prompts: template.prompts as any,
    evidenceChecklist: template.evidenceChecklist,
  };
}
