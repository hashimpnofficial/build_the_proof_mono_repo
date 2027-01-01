import { Router } from 'express';
import { z } from 'zod';
import { ValidationError } from '@/lib/errors.js';
import { ok } from '@/lib/response.js';
import { websiteUrl } from '@/lib/website.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { createRateLimiter } from '@/middleware/rate-limit.js';
import { validate } from '@/middleware/validate.js';
import type { WebsiteService } from './website.service.js';

const body = z.object({ url: z.string().max(2000), refresh: z.boolean().default(false) }).strict();

/** The editor asks how far a pasted website is, every few seconds until it is ready. Without a camera the answer is null: show the link. */
export function createWebsiteRoutes(websites: Pick<WebsiteService, 'request'> | null, limit = 300) {
  const router = Router(), perBuilder = createRateLimiter({ windowMs: 10 * 60_000, limit, keyGenerator: req => `website:${req.auth!.userId}` });
  router.post('/website-previews', requireAuth, requirePlatformRole('BUILDER'), perBuilder, validate({ body }), async (req, res) => {
    const input = req.body as z.infer<typeof body>, url = websiteUrl(input.url);
    if (!url) throw new ValidationError('VALIDATION_FAILED', { fieldErrors: { url: ['Use an HTTPS address'] } });
    res.json(ok(websites && await websites.request(url, input.refresh)));
  });
  return router;
}
