import { z } from 'zod';

export const takedownBody = z
  .object({
    reason: z.string().trim().min(20).max(2000),
  })
  .strict();
