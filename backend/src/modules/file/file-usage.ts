import { prisma } from '@/lib/prisma.js';

/** Whether anything still shows this file, including the copies kept with applications and challenge entries. */
export async function isFileInUse(objectId: string): Promise<boolean> {
  if (await prisma.company.count({ where: { OR: [{ logoObjectId: objectId }, { coverObjectId: objectId }, { galleryObjectIds: { has: objectId } }] } })) return true;
  if (await prisma.companyChallenge.count({ where: { resourceObjectIds: { has: objectId } } })) return true;
  if (await prisma.messageAttachment.count({ where: { objectId } })) return true;
  if (await prisma.challengeSubmission.count({ where: { evidenceObjectIds: { has: objectId } } })) return true;
  if (await prisma.applicationProof.count({ where: { evidenceObjectIds: { has: objectId } } })) return true;
  if (await prisma.builderProfile.count({ where: { OR: [{avatarObjectId: objectId}, {resumeObjectId: objectId}] } })) return true;
  return (await prisma.proofFile.count({ where: { objectId } })) > 0;
}
