import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '@/lib/prisma.js';
import { validate } from '@/middleware/validate.js';

export function createContactRoutes(recipient: string) {
  const router = Router();
  const body = z.object({ name: z.string().trim().min(2).max(100), email: z.string().email().max(254), subject: z.string().trim().min(2).max(200), message: z.string().trim().min(10).max(5000) }).strict();
  router.post('/contact', rateLimit({ windowMs: 3600000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false }), validate({ body }), async (req, res) => {
    const input = body.parse(req.body);
    await prisma.$transaction(async tx => {
      await tx.contactSubmission.create({ data: input });
      await tx.emailOutbox.create({ data: { recipient, subject: 'New Build Proof contact request', body: `From: ${input.name} <${input.email}>\nSubject: ${input.subject}\n\n${input.message}` } });
    });
    res.status(202).json({ data: { received: true } });
  });
  return router;
}
