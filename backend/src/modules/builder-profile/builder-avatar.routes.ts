import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ok } from '@/lib/response.js';
import { NotFoundError } from '@/lib/errors.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { uploadUrlBody } from '@/modules/proof/proof-evidence.schema.js';
import type { createFileService } from '@/modules/file/file.service.js';

export function createBuilderAvatarRoutes(files: ReturnType<typeof createFileService>) {
  const router = Router();
  router.use(requireAuth, requirePlatformRole('BUILDER'));
  router.post('/upload-url', async (req, res) => {
    if (!await prisma.builderProfile.findUnique({ where: { userId: req.auth!.userId } })) throw new NotFoundError('PROFILE_NOT_FOUND');
    res.json(ok(await files.createUpload({ ...uploadUrlBody.parse(req.body), purpose: 'AVATAR', entityId: req.auth!.userId, uploadedById: req.auth!.userId })));
  });
  router.post('/:objectId/complete', async (req, res) => {
    const objectId = z.string().uuid().parse(req.params.objectId);
    if (!await prisma.builderProfile.findUnique({ where: { userId: req.auth!.userId } })) throw new NotFoundError('PROFILE_NOT_FOUND');
    await files.completeUpload(objectId, req.auth!, { expectedPurpose: 'AVATAR', entityId: req.auth!.userId });
    await prisma.builderProfile.update({ where: { userId: req.auth!.userId }, data: { avatarObjectId: objectId } });
    res.json(ok({ objectId, url: await files.resolveUrl(objectId) }));
  });
  router.delete('/', async (req, res) => {
    await prisma.builderProfile.update({ where: { userId: req.auth!.userId }, data: { avatarObjectId: null } });
    res.status(204).end();
  });
  return router;
}
