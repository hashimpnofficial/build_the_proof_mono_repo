import type { ProofTemplate, Prisma } from '@prisma/client';
import type { ProofTemplateDto } from './proof-template.schema.js';

type PromptEntry = { field: string; prompt: string; hint: string };

export function toProofTemplateDto(template: ProofTemplate): ProofTemplateDto {
  return {
    id: template.id,
    slug: template.slug,
    name: template.name,
    description: template.description,
    prompts: (template.prompts as Prisma.JsonArray).map((p) => p as unknown as PromptEntry),
    evidenceChecklist: template.evidenceChecklist,
  };
}
