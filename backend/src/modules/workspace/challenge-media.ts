import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ValidationError } from '@/lib/errors.js';
import type { createFileService } from '@/modules/file/file.service.js';

export const challengeMediaBody = z.object({ resourceObjectIds: z.array(z.string().uuid()).max(10).refine(ids => new Set(ids).size === ids.length, 'Duplicate resources'), coverObjectId: z.string().uuid().nullable() }).strict();
export async function validateChallengeMedia(challengeId: string, attached: string[], input: z.infer<typeof challengeMediaBody>) {
  if (input.resourceObjectIds.some(id => !attached.includes(id))) throw new ValidationError('VALIDATION_FAILED', { message: 'Only attached resources may be reordered or retained.' });
  const objects = await prisma.storageObject.findMany({ where: { id: { in: input.resourceObjectIds }, purpose: 'CHALLENGE_RESOURCE', status: 'READY' } });
  if (objects.length !== input.resourceObjectIds.length || objects.some(o => !o.key.startsWith('challenges/' + challengeId + '/resources/'))) throw new ValidationError('VALIDATION_FAILED');
  if (input.coverObjectId && !objects.some(o => o.id === input.coverObjectId && o.mimeType.startsWith('image/'))) throw new ValidationError('VALIDATION_FAILED', { message: 'Choose an attached image as the cover.' });
}
export async function withChallengeMedia<T extends { resourceObjectIds: string[]; coverObjectId: string | null }>(item: T, files: ReturnType<typeof createFileService>) {
  const objects = await prisma.storageObject.findMany({ where: { id: { in: item.resourceObjectIds }, status: 'READY' } });
  const byId = new Map(objects.map(o => [o.id, o]));
  const resources = await Promise.all(item.resourceObjectIds.map(async objectId => {
    const object = byId.get(objectId);
    return { objectId, filename: object?.originalName ?? 'Unavailable resource', mimeType: object?.mimeType ?? null, sizeBytes: object?.sizeBytes ?? null, url: object ? await files.resolveUrlFromObject(object) : null };
  }));
  return { ...item, resources, coverUrl: resources.find(r => r.objectId === item.coverObjectId)?.url ?? null };
}
