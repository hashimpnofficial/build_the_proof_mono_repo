import { z } from 'zod';
import { uuid } from '@/lib/validators.js';

export const objectIdParam = z
  .object({
    objectId: uuid,
  })
  .strict();
