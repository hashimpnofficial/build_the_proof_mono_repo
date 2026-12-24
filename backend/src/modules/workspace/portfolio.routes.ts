import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { NotFoundError, ValidationError } from '@/lib/errors.js';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { withProofMedia } from '@/lib/media.js';
import { toPublicProofDto } from '@/modules/proof/proof-public.mapper.js';
import type { createFileService } from '@/modules/file/file.service.js';
import { getApplicantProfile } from '@/modules/application/application.service.js';
import { talentProofsPage, talentProofsQuery } from './talent-proofs.repository.js';

const eligibleProof: Prisma.ProofWhereInput = { visibility: 'PUBLIC', status: { in: ['PUBLISHED', 'FEATURED'] }, archivedAt: null };
const profileInclude = { user: true, skills: { include: { skill: true } }, experience: true, education: true, socialLinks: true } as const;
export function createPortfolioRoutes(files: ReturnType<typeof createFileService>) {
  const router = Router();
  async function sharedProof(proofId:string,snapshot:Prisma.JsonValue){
    const dto=z.object({files:z.array(z.object({kind:z.string().default('FILE'),objectId:z.string().guid().nullable().default(null),url:z.string().nullable().default(null)}).passthrough()).default([])}).passthrough().parse(snapshot);
    const objectIds=dto.files.flatMap(file=>file.objectId?[file.objectId]:[]);
    const objects=await prisma.storageObject.findMany({where:{id:{in:objectIds},status:'READY'}});
    return withProofMedia({...dto,id:proofId},files.resolveUrl,objects.map(object=>({objectId:object.id,object})),{pages:true});
  }
  router.get('/companies/:companyId/builders/:builderId/context', requireAuth, requireCompanyRole('VIEWER'), async (req,res) => {
    const query=z.object({applicationId:z.string().guid().optional(),challengeId:z.string().guid().optional(),submissionId:z.string().guid().optional()}).strict().parse(req.query);
    const companyId=z.string().guid().parse(req.params.companyId),builderId=z.string().guid().parse(req.params.builderId);
    if(query.applicationId){
      const application=await prisma.application.findFirst({where:{id:query.applicationId,builderId,opportunity:{companyId}},include:{proofs:true,builder:{select:{displayName:true}}}});
      if(!application)throw new NotFoundError('APPLICATION_NOT_FOUND');
      const profile=await getApplicantProfile(req.auth!,application.id);
      res.json(ok({kind:'application',name:application.builder.displayName,profile,proofs:await Promise.all(application.proofs.map(p=>sharedProof(p.proofId,p.snapshot))),sourceHref:'/company/applications'}));return;
    }
    if(query.challengeId&&query.submissionId){
      if(!req.auth!.memberships.some(m=>m.companyId===companyId&&['OWNER','ADMIN','RECRUITER'].includes(m.role)))throw new NotFoundError('NOT_FOUND');
      const submission=await prisma.challengeSubmission.findFirst({where:{id:query.submissionId,challengeId:query.challengeId,builderId,challenge:{companyId}},include:{builder:{select:{displayName:true}}}});
      if(!submission)throw new NotFoundError('NOT_FOUND');
      res.json(ok({kind:'challenge',name:submission.builder.displayName,profile:null,proofs:[await sharedProof(submission.proofId,submission.snapshot)],sourceHref:'/company/challenges/'+query.challengeId}));return;
    }
    throw new ValidationError('VALIDATION_FAILED');
  });
  router.get('/companies/:companyId/talent-proofs', requireAuth, requireCompanyRole('VIEWER'), async (req, res) => {
    const page = await talentProofsPage(talentProofsQuery.parse(req.query));
    const data = await Promise.all(page.proofs.map(async proof => {
      const dto = toPublicProofDto(proof), profile = proof.owner.builderProfile;
      return { ...await withProofMedia(dto, files.resolveUrl, proof.files), owner: { ...dto.owner, headline: profile?.headline ?? null, avatarUrl: profile?.avatarObjectId ? await files.resolveUrl(profile.avatarObjectId) : null } };
    }));
    res.json({ data, meta: { nextCursor: page.nextCursor, hasMore: page.hasMore, totalCount: page.total } });
  });
  router.use('/companies/:companyId/talent/:builderId', requireAuth, requireCompanyRole('VIEWER'));
  async function visible(builderId: string) {
    const profile = await prisma.builderProfile.findFirst({ where: { userId: z.string().guid().parse(builderId), visibility: { in: ['PUBLIC', 'COMPANY_ONLY'] }, user: { status: 'ACTIVE', role: 'BUILDER' } }, include: profileInclude });
    if (!profile) throw new NotFoundError('PROFILE_NOT_FOUND');
    return profile;
  }
  router.get('/companies/:companyId/talent/:builderId/profile', async (req, res) => {
    const p = await visible(req.params.builderId!);
    const [proofCount, featuredCount, saved] = await Promise.all([
      prisma.proof.count({ where: { ownerId: p.userId, ...eligibleProof, status: { in: ['PUBLISHED', 'FEATURED'] } } }),
      prisma.proof.count({ where: { ownerId: p.userId, ...eligibleProof, status: 'FEATURED' } }),
      prisma.savedTalent.findUnique({ where: { companyId_builderId: { companyId: req.params.companyId!, builderId: p.userId } } }),
    ]);
    res.json(ok({ id: p.userId, name: p.user.displayName, username: p.username, headline: p.headline, bio: p.bio, location: p.location, avatarUrl: p.avatarObjectId ? await files.resolveUrl(p.avatarObjectId) : null, visibility: p.visibility, email: p.showEmail ? p.user.email : null, phone: p.showPhone ? p.phone : null, skills: p.skills.map(s => ({ id: s.skillId, name: s.skill.name, slug: s.skill.slug })), experience: p.experience, education: p.education, socialLinks: p.socialLinks, proofCount, featuredCount, saved: Boolean(saved) }));
  });
  router.get('/companies/:companyId/talent/:builderId/proofs', async (req, res) => {
    const p = await visible(req.params.builderId!);
    const query = z.object({ limit: z.coerce.number().int().min(1).max(50).default(12), cursor: z.string().guid().optional(), featured: z.enum(['true', 'false']).default('false') }).parse(req.query);
    const where: Prisma.ProofWhereInput = { ownerId: p.userId, ...eligibleProof, status: { in: query.featured === 'true' ? ['FEATURED'] : ['PUBLISHED', 'FEATURED'] } };
    if (query.cursor && !await prisma.proof.findFirst({ where: { ...where, id: query.cursor } })) throw new ValidationError('INVALID_CURSOR');
    const rows = await prisma.proof.findMany({ where, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: query.limit + 1, ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}), include: { files: { include: { object: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, owner: { include: { builderProfile: true } }, skillCategory: true, skills: { include: { skill: true } }, metric: true } });
    const items = rows.slice(0, query.limit);
    res.json(okList(await Promise.all(items.map(row => withProofMedia(toPublicProofDto(row), files.resolveUrl, row.files))), { nextCursor: rows.length > query.limit ? items.at(-1)!.id : null, hasMore: rows.length > query.limit }));
  });
  router.get('/companies/:companyId/talent/:builderId/proofs/:proofId', async (req, res) => {
    const p = await visible(req.params.builderId!);
    const proof = await prisma.proof.findFirst({ where: { id: z.string().guid().parse(req.params.proofId), ownerId: p.userId, ...eligibleProof, status: { in: ['PUBLISHED', 'FEATURED'] } }, include: { files: { include: { object: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, owner: { include: { builderProfile: true } }, skillCategory: true, skills: { include: { skill: true } }, metric: true } });
    if (!proof) throw new NotFoundError('PROOF_NOT_FOUND');
    res.json(ok(await withProofMedia(toPublicProofDto(proof), files.resolveUrl, proof.files, { pages: true })));
  });
  return router;
}
