import { NotFoundError } from '@/lib/errors.js';
import type { Actor } from '@/types/actor.js';
import { prisma } from '@/lib/prisma.js';
import type { FileUrlDto } from '@/modules/file/file.mapper.js';
import type { createFileService } from '@/modules/file/file.service.js';

type FileService = ReturnType<typeof createFileService>;

export function createBuilderResumeService(deps: { fileService: FileService }) {
  const { fileService } = deps;

  return {
    async createUploadUrl(actor: Actor, filename: string, contentType: string, sizeBytes: number) {
      // fileService enforces size and mime limits based on StoragePurpose.RESUME
      return fileService.createUpload({
        purpose: 'RESUME',
        entityId: actor.userId,
        filename,
        mimeType: contentType,
        sizeBytes,
        uploadedById: actor.userId,
      });
    },

    async completeUpload(actor: Actor, objectId: string) {
      const profile = await prisma.builderProfile.findUnique({ where: { userId: actor.userId } });
      if (!profile) {
        throw new NotFoundError('PROFILE_NOT_FOUND');
      }

      // Complete the upload in file service, marking it READY.
      // Supersede the old resume object if one exists.
      await fileService.completeUpload(objectId, actor, {
        supersedes: profile.resumeObjectId
      });

      // Update the profile to point to the new resume
      await prisma.builderProfile.update({
        where: { userId: actor.userId },
        data: { resumeObjectId: objectId }
      });

      return { success: true };
    },

    async getResumeUrl(actor: Actor, username?: string): Promise<FileUrlDto> {
      let targetUserId = actor.userId;
      
      if (username) {
         if (actor.platformRole !== 'ADMIN') {
           throw new NotFoundError('PROFILE_NOT_FOUND');
         }
         const profile = await prisma.builderProfile.findUnique({ where: { username }});
         if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');
         targetUserId = profile.userId;
      }

      const profile = await prisma.builderProfile.findUnique({ where: { userId: targetUserId }});
      if (!profile || !profile.resumeObjectId) {
        throw new NotFoundError('RESUME_NOT_FOUND');
      }

      return fileService.getSignedUrl(profile.resumeObjectId, actor);
    },

    async deleteResume(actor: Actor) {
      const profile = await prisma.builderProfile.findUnique({ where: { userId: actor.userId } });
      if (!profile || !profile.resumeObjectId) {
        throw new NotFoundError('RESUME_NOT_FOUND');
      }

      const oldResumeId = profile.resumeObjectId;

      await prisma.builderProfile.update({
        where: { userId: actor.userId },
        data: { resumeObjectId: null }
      });

      // Actually delete the object via fileService
      await fileService.deleteObject(oldResumeId, actor);
      
      return { success: true };
    }
  };
}
