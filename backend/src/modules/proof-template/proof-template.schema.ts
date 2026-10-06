import { z } from 'zod';

export const ProofTemplateDtoSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  prompts: z.array(
    z.object({
      field: z.string(),
      prompt: z.string(),
      hint: z.string(),
    })
  ),
  evidenceChecklist: z.array(z.string()),
});

export type ProofTemplateDto = z.infer<typeof ProofTemplateDtoSchema>;
