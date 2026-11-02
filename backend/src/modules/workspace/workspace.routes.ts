import { getAttachableProof } from '@/modules/proof/proof.service.js';
import { createPortfolioRoutes } from './portfolio.routes.js';
import { challengeMediaBody, validateChallengeMedia, withChallengeMedia } from './challenge-media.js';
import { Router, type Request, type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { requireAuth, requireCompanyRole, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors.js';
import { hasCompanyRole } from '@/lib/policy.js';
import type { Actor } from '@/types/actor.js';
import type { createFileService } from '@/modules/file/file.service.js';
import { assertCompanyAccess, canReadConversation, challengeTransition } from './workspace.policy.js';
import { talentPage } from './talent.repository.js';
import { notify } from './workspace.notifications.js';
import { challengeBody, messageBody, notificationPreferences, pageQuery } from './workspace.schema.js';

type FileService = ReturnType<typeof createFileService>;
const id = (req: Request, key: string) => z.string().uuid().parse(req.params[key]);
const body = (req: Request) => req.body as Record<string, unknown>;
const companyParam = z.object({ companyId: z.string().uuid() });
const pagination = (req: Request) => pageQuery.parse(req.query);
const pageOptions = (req: Request) => { const p = pagination(req); return { take: p.limit + 1, ...(p.cursor ? { cursor: { id: p.cursor }, skip: 1 } : {}) }; };
function page<T extends { id: string }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  return okList(items, { nextCursor: rows.length > limit ? items.at(-1)!.id : null, hasMore: rows.length > limit });
}
const eligibleBuilder = { status: 'ACTIVE', role: 'BUILDER', builderProfile: { visibility: { in: ['PUBLIC', 'COMPANY_ONLY'] } } } satisfies Prisma.UserWhereInput;
const eligibleProof = { visibility:'PUBLIC', status: { in: ['PUBLISHED', 'FEATURED'] }, archivedAt: null } satisfies Prisma.ProofWhereInput;


export function createWorkspaceRoutes(files: FileService, enabled = true) {
  const router = Router();
  router.use(createPortfolioRoutes(files));
  router.get('/companies/:companyId/capabilities', requireAuth, requireCompanyRole('VIEWER'), async (_req, res) => {
    const available = enabled;
    res.json(ok({ talent: available, savedTalent: available, challenges: available, messages: available, media: available, notifications: available }));
  });
  router.get('/companies/:companyId/dashboard-summary', requireAuth, requireCompanyRole('VIEWER'), async (req, res) => {
    const companyId = id(req, 'companyId');
    const [stages, opportunities, recent] = await Promise.all([
      prisma.application.groupBy({ by: ['stage'], where: { opportunity: { companyId }, withdrawnAt: null }, _count: true }),
      prisma.opportunity.count({ where: { companyId } }),
      prisma.opportunity.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, title: true, status: true, createdAt: true, _count: { select: { applications: true } } } }),
    ]);
    const stageCounts = Object.fromEntries(stages.map(s => [s.stage, s._count]));
    res.json(ok({ applications: stages.reduce((sum, s) => sum + s._count, 0), shortlisted: stageCounts.SHORTLISTED ?? 0, interviews: stageCounts.INTERVIEW ?? 0, hired: stageCounts.HIRED ?? 0, opportunities, stageCounts, recent }));
  });

  router.get('/companies/:companyId/talent', requireAuth, requireCompanyRole('VIEWER'), async (req, res) => {
    const companyId = id(req, 'companyId');
    const query = z.object({ q: z.string().max(100).default(''), skill: z.string().max(80).default(''), category: z.string().max(80).default(''), role: z.string().max(100).default(''), location: z.string().max(100).default(''), minYears: z.coerce.number().min(0).max(80).default(0), sort: z.enum(['publishedAt','views','savedAt']).default('publishedAt'), saved: z.enum(['true','false']).default('false'), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().uuid().optional() }).parse(req.query);
    const result = await talentPage(companyId,query);
    const selectedIds=result.rows.map(r=>r.id);
    const selected=await prisma.user.findMany({where:{id:{in:result.rows.filter(r=>r.eligible).map(r=>r.id)},...eligibleBuilder,proofs:{some:eligibleProof}},select:{id:true,displayName:true,builderProfile:{include:{skills:{include:{skill:true}}}},savedTalent:{where:{companyId},select:{createdAt:true}},proofs:{where:eligibleProof,orderBy:[{publishedAt:'desc'},{id:'desc'}],take:3,select:{id:true,slug:true,title:true,publishedAt:true,files:{include:{object:true}},metric:{select:{views:true}}}}}});
    const items = await Promise.all(selected.map(async u => ({
      id: u.id, name: u.displayName, username: u.builderProfile!.username, headline: u.builderProfile!.headline, location: u.builderProfile!.location,
      avatarUrl: u.builderProfile!.avatarObjectId ? await files.resolveUrl(u.builderProfile!.avatarObjectId) : null,
      years: result.rows.find(r=>r.id===u.id)!.years, skills: u.builderProfile!.skills.map(s => ({ name: s.skill.name, slug: s.skill.slug })),
      saved: u.savedTalent.length > 0, proofCount: result.rows.find(r=>r.id===u.id)!.proofCount,
      proofs: await Promise.all(u.proofs.slice(0,3).map(async p => {
        const image = [...p.files].sort((a,b)=>a.sortOrder-b.sortOrder).find(f => f.object?.status==='READY' && f.object.mimeType.startsWith('image/'));
        return { id: p.id, slug: p.slug, title: p.title, thumbnailUrl: image?.objectId ? await files.resolveUrlFromObject(image.object) : null };
      })),
    })));
    const visible=new Map(items.map(item=>[item.id,item]));
    const data=selectedIds.map(builderId=>visible.get(builderId)??{id:builderId,name:'Unavailable profile',username:'',headline:null,location:null,avatarUrl:null,years:0,skills:[],saved:true,proofCount:0,proofs:[],unavailable:true});
    res.json({data,meta:{totalCount:result.total,hasMore:result.hasMore,nextCursor:result.hasMore?selectedIds.at(-1)??null:null}});
  });
  router.get('/companies/:companyId/talent/:builderId', requireAuth, requireCompanyRole('VIEWER'), async(req,res)=>{
    const user=await prisma.user.findFirst({where:{id:id(req,'builderId'),...eligibleBuilder,proofs:{some:eligibleProof}},select:{displayName:true,builderProfile:{include:{skills:{include:{skill:true}},experience:true,education:true}},proofs:{take:20,where:eligibleProof,include:{files:true},orderBy:{publishedAt:'desc'}}}});
    if(!user||!user.builderProfile)throw new NotFoundError('PROFILE_NOT_FOUND');
    const profile=user.builderProfile;
    res.json(ok({name:user.displayName,headline:profile.headline,bio:profile.bio,location:profile.location,skills:profile.skills.map(s=>s.skill.name),experience:profile.experience,education:profile.education,proofs:await Promise.all(user.proofs.map(async p=>({id:p.id,title:p.title,summary:p.summary,description:p.description,files:await Promise.all(p.files.map(async f=>({id:f.id,label:f.label,url:f.objectId?await files.resolveUrl(f.objectId):f.url})))})))}));
  });
  router.put('/companies/:companyId/saved-talent/:builderId', requireAuth, requireCompanyRole('RECRUITER'), async (req, res) => {
    const companyId = id(req,'companyId'), builderId = id(req,'builderId');
    if (!await prisma.user.findFirst({ where: { id: builderId, ...eligibleBuilder } })) throw new NotFoundError('PROFILE_NOT_FOUND');
    res.json(ok(await prisma.savedTalent.upsert({ where: { companyId_builderId: { companyId,builderId } }, create: { companyId,builderId }, update: {} })));
  });
  router.delete('/companies/:companyId/saved-talent/:builderId', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    await prisma.savedTalent.deleteMany({ where: { companyId: id(req,'companyId'), builderId: id(req,'builderId') } }); res.sendStatus(204);
  });
  router.post('/companies/:companyId/saved-talent/bulk-remove', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    const input = z.object({ builderIds: z.array(z.string().uuid()).min(1).max(100) }).parse(req.body);
    await prisma.savedTalent.deleteMany({ where: { companyId: id(req,'companyId'), builderId: { in: input.builderIds } } }); res.sendStatus(204);
  });

  router.get('/companies/:companyId/media', requireAuth, requireCompanyRole('VIEWER'), async (req,res) => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: id(req,'companyId') } });
    res.json(ok({ coverObjectId: company.coverObjectId, coverUrl: company.coverObjectId ? await files.resolveUrl(company.coverObjectId) : null, gallery: await Promise.all(company.galleryObjectIds.map(async objectId => ({ objectId, url: await files.resolveUrl(objectId) }))), socialLinks: company.socialLinks }));
  });
  router.patch('/companies/:companyId/media', requireAuth, requireCompanyRole('ADMIN'), async (req,res) => {
    const input = z.object({ socialLinks: z.array(z.object({ label: z.string().max(40), url: z.string().url().refine(v => v.startsWith('https://')) })).max(8).optional(), removeObjectId: z.string().uuid().optional() }).strict().parse(req.body);
    const companyId=id(req,'companyId');
    await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`;
      const company=await tx.company.findUniqueOrThrow({where:{id:companyId}});
      await tx.company.update({ where: { id: company.id }, data: { ...(input.socialLinks ? { socialLinks: input.socialLinks } : {}), ...(input.removeObjectId ? { galleryObjectIds: company.galleryObjectIds.filter(i => i !== input.removeObjectId), ...(company.coverObjectId === input.removeObjectId ? { coverObjectId: null } : {}) } : {}) } });
    });
    res.json(ok({ saved: true }));
  });
  router.post('/companies/:companyId/media/upload-url', requireAuth, requireCompanyRole('ADMIN'), async (req,res) => {
    const input = z.object({ filename: z.string().max(255), mimeType: z.string(), sizeBytes: z.number().int().positive(), kind: z.enum(['cover','gallery']) }).parse(req.body);
    res.json(ok(await files.createUpload({ ...input, purpose: 'COMPANY_MEDIA', entityId: id(req,'companyId'), uploadedById: req.auth!.userId })));
  });
  router.post('/companies/:companyId/media/:objectId/complete', requireAuth, requireCompanyRole('ADMIN'), async (req,res) => {
    const companyId = id(req,'companyId'), objectId = id(req,'objectId');
    const kind = z.enum(['cover','gallery']).parse(body(req).kind);
    const object = await prisma.storageObject.findUnique({ where: { id: objectId } });
    if (!object || object.purpose !== 'COMPANY_MEDIA' || !object.key.startsWith('companies/' + companyId + '/media/')) throw new NotFoundError('NOT_FOUND');
    await files.completeUpload(objectId, req.auth!);
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`;
      const company = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
      if (kind === 'gallery' && !company.galleryObjectIds.includes(objectId) && company.galleryObjectIds.length >= 8) throw new ValidationError('VALIDATION_FAILED',{ message: 'The gallery holds up to eight images.' });
      await tx.company.update({ where: { id: companyId }, data: kind === 'cover' ? { coverObjectId: objectId } : { galleryObjectIds: [...new Set([...company.galleryObjectIds,objectId])] } });
    });
    res.json(ok({ objectId, url: await files.resolveUrl(objectId) }));
  });

  router.get('/companies/:companyId/challenges', requireAuth, requireCompanyRole('VIEWER'), async (req,res) => {
    const rows = await prisma.companyChallenge.findMany({ where: { companyId: id(req,'companyId') }, orderBy: [{ createdAt:'desc' },{ id:'desc' }], ...pageOptions(req), include: { _count: { select: { submissions:true } } } }); res.json(page(await Promise.all(rows.map(row => withChallengeMedia(row, files))),pagination(req).limit));
  });
  router.post('/companies/:companyId/challenges', requireAuth, requireCompanyRole('RECRUITER'), validate({ params: companyParam, body: challengeBody }), async (req,res) => {
    const input = challengeBody.parse(req.body);
    res.status(201).json(ok(await prisma.companyChallenge.create({ data: { companyId: id(req,'companyId'), title:input.title, brief:input.brief, startsAt:input.startsAt ? new Date(input.startsAt) : null, deadline:input.deadline ? new Date(input.deadline) : null } })));
  });
  async function challenge(req: Request, write = false) {
    const item = await prisma.companyChallenge.findUnique({ where: { id: id(req,'challengeId') }, include: { company: true, _count: { select: { submissions:true } } } });
    if (!item) throw new NotFoundError('NOT_FOUND');
    assertCompanyAccess(req.auth!,item.companyId,write);
    return item;
  }
  router.get('/challenges/:challengeId', requireAuth, async (req,res) => { const item = await challenge(req); res.json(ok(await withChallengeMedia(item, files))); });
  router.patch('/challenges/:challengeId', requireAuth, validate({ body: challengeBody }), async (req,res) => {
    const item = await challenge(req,true), input = challengeBody.parse(req.body);
    if (item.status !== 'DRAFT' && (item.status !== 'PUBLISHED' || item._count.submissions > 0)) throw new ConflictError('CONCURRENT_MODIFICATION',{ message:'This brief is frozen after submissions begin.' });
    res.json(ok(await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id},include:{_count:{select:{submissions:true}}}});
      if(current.updatedAt.getTime()!==item.updatedAt.getTime() || (current.status!=='DRAFT' && (current.status!=='PUBLISHED'||current._count.submissions>0)))throw new ConflictError('CONCURRENT_MODIFICATION');
      return tx.companyChallenge.update({where:{id:item.id},data:{title:input.title,brief:input.brief,startsAt:input.startsAt?new Date(input.startsAt):null,deadline:input.deadline?new Date(input.deadline):null}});
    })));
  });
  router.post('/challenges/:challengeId/resources/upload-url', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    if (item.status !== 'DRAFT' || item.resourceObjectIds.length >= 10) throw new ConflictError('CONCURRENT_MODIFICATION');
    const input = z.object({ filename:z.string().max(255), mimeType:z.string(), sizeBytes:z.number().int().positive() }).parse(req.body);
    res.json(ok(await files.createUpload({ ...input,purpose:'CHALLENGE_RESOURCE',entityId:item.id,uploadedById:req.auth!.userId })));
  });
  router.post('/challenges/:challengeId/resources/:objectId/complete', requireAuth, async (req,res) => {
    const item = await challenge(req,true), objectId = id(req,'objectId');
    const object = await prisma.storageObject.findUnique({ where:{id:objectId} });
    if (!object || object.purpose !== 'CHALLENGE_RESOURCE' || !object.key.startsWith('challenges/' + item.id + '/resources/')) throw new NotFoundError('NOT_FOUND');
    await files.completeUpload(objectId,req.auth!);
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id}});
      if (current.status !== 'DRAFT' || (!current.resourceObjectIds.includes(objectId) && current.resourceObjectIds.length >= 10)) throw new ConflictError('CONCURRENT_MODIFICATION');
      await tx.companyChallenge.update({where:{id:item.id},data:{resourceObjectIds:[...new Set([...current.resourceObjectIds,objectId])]}});
    });
    res.json(ok({objectId, url: await files.resolveUrl(objectId)}));
  });
  router.patch('/challenges/:challengeId/media', requireAuth, async (req, res) => {
    const item = await challenge(req, true), input = challengeMediaBody.parse(req.body);
    const updated = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({ where: { id: item.id } });
      if (current.status !== 'DRAFT') throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'Challenge media can only be edited in a draft.' });
      await validateChallengeMedia(item.id, current.resourceObjectIds, input);
      return tx.companyChallenge.update({ where: { id: item.id }, data: input });
    });
    res.json(ok(await withChallengeMedia(updated, files)));
  });
  router.post('/challenges/:challengeId/lifecycle', requireAuth, async (req,res) => {
    const item = await challenge(req,true), action = z.enum(['publish','close','complete','archive']).parse(body(req).action);
    const next = challengeTransition(item.status,action);
    if (!next) throw new ConflictError('CONCURRENT_MODIFICATION');
    const brief = challengeBody.shape.brief.parse(item.brief);
    if (action === 'publish') {
      if (item.company.isSuspended) throw new ForbiddenError('COMPANY_SUSPENDED');
      if (!item.deadline || item.deadline <= new Date() || (item.startsAt && item.startsAt >= item.deadline) || brief.objective.trim().length < 20 || !brief.deliverables.trim() || !brief.criteria.length || !brief.skills.length) throw new ValidationError('VALIDATION_FAILED',{message:'Add the brief, skills, deliverables, criteria, and a future deadline before publishing.'});
    }
    if (action === 'complete' && !await prisma.challengeSubmission.count({where:{challengeId:item.id,winnerRank:{not:null}}})) throw new ValidationError('VALIDATION_FAILED',{message:'Select winners before completing the challenge.'});
    res.json(ok(await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current=await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id}});
      if(current.updatedAt.getTime()!==item.updatedAt.getTime()||challengeTransition(current.status,action)!==next)throw new ConflictError('CONCURRENT_MODIFICATION');
      if(action==='complete'&&!await tx.challengeSubmission.count({where:{challengeId:item.id,winnerRank:{not:null}}}))throw new ConflictError('CONCURRENT_MODIFICATION');
      return tx.companyChallenge.update({where:{id:item.id},data:{status:next as 'PUBLISHED'|'CLOSED'|'COMPLETED'|'ARCHIVED'}});
    })));
  });
  router.get('/public/companies/:slug', async (req,res) => {
    const company = await prisma.company.findFirst({where:{slug:z.string().max(160).parse(req.params.slug),isSuspended:false,isCareerPageLive:true},select:{id:true,slug:true,displayName:true,description:true,website:true,industry:true,sizeBand:true,careerHeadline:true,careerAbout:true,logoObjectId:true,coverObjectId:true,galleryObjectIds:true,socialLinks:true}});
    if(!company)throw new NotFoundError('NOT_FOUND');
    const {logoObjectId,coverObjectId,galleryObjectIds,...profile}=company;
    const opportunities=await prisma.opportunity.findMany({where:{companyId:company.id,status:'PUBLISHED'},select:{id:true,title:true,slug:true,type:true,workMode:true},orderBy:{createdAt:'desc'}});
    const challenges=await prisma.companyChallenge.findMany({where:{companyId:company.id,status:{in:['PUBLISHED','CLOSED','COMPLETED']}},select:{id:true,title:true,status:true,deadline:true},orderBy:{createdAt:'desc'}});
    res.json(ok({...profile,logoUrl:logoObjectId?await files.resolveUrl(logoObjectId):null,coverUrl:coverObjectId?await files.resolveUrl(coverObjectId):null,gallery:await Promise.all(galleryObjectIds.map(async objectId=>({objectId,url:await files.resolveUrl(objectId)}))),opportunities,challenges}));
  });
  router.get('/public/challenges', async (req,res) => {
    const rows = await prisma.companyChallenge.findMany({where:{status:{in:['PUBLISHED','CLOSED','COMPLETED']},company:{isSuspended:false}},include:{company:{select:{displayName:true,slug:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    res.json(page(await Promise.all(rows.map(row => withChallengeMedia(row, files))),pagination(req).limit));
  });
  router.get('/public/challenges/:challengeId', async (req,res) => {
    const item = await prisma.companyChallenge.findFirst({where:{id:id(req,'challengeId'),status:{in:['PUBLISHED','CLOSED','COMPLETED']},company:{isSuspended:false}},include:{company:{select:{displayName:true,slug:true}}}});
    if (!item) throw new NotFoundError('NOT_FOUND');
    res.json(ok(await withChallengeMedia(item, files)));
  });
  router.put('/challenges/:challengeId/submission', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const input = z.object({proofId:z.string().uuid(),note:z.string().max(2000).default(''),shareConsent:z.literal(true)}).parse(req.body);
    const result = await prisma.$transaction(async tx => {
      const challengeId = id(req,'challengeId');
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${challengeId} FOR UPDATE`;
      const item = await tx.companyChallenge.findUnique({where:{id:challengeId},include:{company:true}});
      if (!item || item.status !== 'PUBLISHED' || !item.deadline || item.deadline <= new Date() || (item.startsAt && item.startsAt > new Date()) || item.company.isSuspended) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'This challenge is not accepting submissions.'});
      const proof = await getAttachableProof(input.proofId,req.auth!.userId,tx);
      const data = {proofId:proof.proofId,snapshot:proof.snapshot,evidenceObjectIds:proof.evidenceObjectIds,note:input.note};
      return tx.challengeSubmission.upsert({where:{challengeId_builderId:{challengeId,builderId:req.auth!.userId}},create:{...data,challengeId,builderId:req.auth!.userId},update:data});
    });
    const shared={id:result.id,proofId:result.proofId,note:result.note,snapshot:result.snapshot,winnerRank:result.winnerRank,createdAt:result.createdAt,updatedAt:result.updatedAt};
    res.json(ok(shared));
  });
  router.get('/challenges/:challengeId/submission', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => { const result=await prisma.challengeSubmission.findUnique({where:{challengeId_builderId:{challengeId:id(req,'challengeId'),builderId:req.auth!.userId}},select:{id:true,proofId:true,note:true,snapshot:true,winnerRank:true,createdAt:true,updatedAt:true}});res.json(ok(result)); });
  router.get('/challenges/:challengeId/submissions', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const rows = await prisma.challengeSubmission.findMany({where:{challengeId:item.id},include:{builder:{select:{displayName:true,id:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    res.json(page(rows,pagination(req).limit));
  });
  router.patch('/challenges/:challengeId/submissions/:submissionId', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const input = z.object({reviewNote:z.string().max(4000)}).parse(req.body);
    const submission = await prisma.challengeSubmission.findFirst({where:{id:id(req,'submissionId'),challengeId:item.id}});
    if (!submission) throw new NotFoundError('NOT_FOUND');
    res.json(ok(await prisma.challengeSubmission.update({where:{id:submission.id},data:input})));
  });
  router.put('/challenges/:challengeId/winners', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const input = z.object({winners:z.array(z.object({submissionId:z.string().uuid(),rank:z.number().int().min(1).max(20)})).min(1).max(20)}).parse(req.body);
    if (new Set(input.winners.map(w=>w.rank)).size !== input.winners.length || new Set(input.winners.map(w=>w.submissionId)).size !== input.winners.length) throw new ValidationError('VALIDATION_FAILED');
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id}});
      if (current.status !== 'CLOSED') throw new ConflictError('CONCURRENT_MODIFICATION');
      const submissions = await tx.challengeSubmission.findMany({where:{challengeId:item.id,id:{in:input.winners.map(w=>w.submissionId)}}});
      if (submissions.length !== input.winners.length) throw new NotFoundError('NOT_FOUND');
      await tx.challengeSubmission.updateMany({where:{challengeId:item.id},data:{winnerRank:null}});
      for (const winner of input.winners) await tx.challengeSubmission.update({where:{id:winner.submissionId},data:{winnerRank:winner.rank}});
      await notify(tx,submissions.map(s=>s.builderId),'challenges','You were selected as a challenge winner','/user/challenges/' + item.id);
    }); res.json(ok({saved:true}));
  });

  async function conversation(req: Request) {
    const item = await prisma.conversation.findUnique({where:{id:id(req,'conversationId')}});
    if (!item || !canReadConversation(req.auth!,item)) throw new NotFoundError('NOT_FOUND');
    return item;
  }
  router.post('/companies/:companyId/conversations', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    const companyId=id(req,'companyId'), builderId=z.string().uuid().parse(body(req).builderId);
    if (!await prisma.user.findFirst({where:{id:builderId,...eligibleBuilder}})) throw new NotFoundError('PROFILE_NOT_FOUND');
    res.json(ok(await prisma.conversation.upsert({where:{companyId_builderId:{companyId,builderId}},create:{companyId,builderId},update:{}})));
  });
  router.get('/conversations', requireAuth, async (req,res) => {
    const companyId = typeof req.query.companyId === 'string' ? z.string().uuid().parse(req.query.companyId) : null;
    if (companyId) assertCompanyAccess(req.auth!,companyId,true);
    else if (req.auth!.platformRole !== 'BUILDER') throw new ForbiddenError('FORBIDDEN');
    const q = z.string().max(100).parse(req.query.q ?? '');
    const source = z.enum(['all','applicants','saved']).parse(req.query.source ?? 'all');
    const rows = await prisma.conversation.findMany({
      where: { ...(companyId ? {companyId} : {builderId:req.auth!.userId}),
        ...(companyId && source === 'saved' ? {builder:{savedTalent:{some:{companyId}}}} : {}),
        ...(companyId && source === 'applicants' ? {builder:{applications:{some:{opportunity:{companyId},withdrawnAt:null}}}} : {}),
        ...(q ? { OR: [
          {builder:{displayName:{contains:q,mode:'insensitive'}}},
          {company:{displayName:{contains:q,mode:'insensitive'}}},
        ] } : {}),
      },
      include: {
        builder:{select:{displayName:true,id:true,builderProfile:{select:{headline:true,username:true}}}},
        company:{select:{displayName:true}},
        messages:{take:1,orderBy:[{createdAt:'desc'},{id:'desc'}]},
        reads:{where:{userId:req.auth!.userId}},
      },
      orderBy:[{updatedAt:'desc'},{id:'desc'}], ...pageOptions(req),
    });
    const enriched = await Promise.all(rows.map(async row => ({
      ...row,
      unread: await prisma.conversationMessage.count({
        where: { conversationId:row.id, senderId:{not:req.auth!.userId}, createdAt:{gt:row.reads[0]?.readAt ?? new Date(0)} },
      }),
    })));
    res.json(page(enriched,pagination(req).limit));
  });
  router.get('/conversations/:conversationId/messages', requireAuth, async (req,res) => {
    const item=await conversation(req);
    const rows=await prisma.conversationMessage.findMany({where:{conversationId:item.id},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    res.json(page(rows,pagination(req).limit));
  });
  router.post('/conversations/:conversationId/messages', requireAuth, validate({body:messageBody}), async (req,res) => {
    const item=await conversation(req), input=messageBody.parse(req.body), senderId=req.auth!.userId;
    const result=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${item.id} FOR UPDATE`;
      const existing=await tx.conversationMessage.findUnique({where:{conversationId_senderId_clientMessageId:{conversationId:item.id,senderId,clientMessageId:input.clientMessageId}}});
      if(existing)return existing;
      const last=await tx.conversationMessage.findFirst({where:{conversationId:item.id},orderBy:{createdAt:'desc'},select:{createdAt:true}});
      const createdAt=new Date(Math.max(Date.now(),(last?.createdAt.getTime()??0)+1));
      const message=await tx.conversationMessage.create({data:{...input,conversationId:item.id,senderId,createdAt}});
      await tx.conversation.update({where:{id:item.id},data:{updatedAt:message.createdAt}});
      const users=senderId===item.builderId?(await tx.companyMember.findMany({where:{companyId:item.companyId,status:'ACTIVE',role:{in:['RECRUITER','ADMIN','OWNER']}},select:{userId:true}})).map(m=>m.userId):[item.builderId];
      await notify(tx,users,'messages','New hiring message',senderId===item.builderId?'/company/messages?conversation='+item.id:'/user/messages?conversation='+item.id,senderId===item.builderId?item.companyId:null);
      return message;
    }); res.status(201).json(ok(result));
  });
  router.post('/conversations/:conversationId/read', requireAuth, async (req,res) => {
    const item=await conversation(req), messageId=z.string().uuid().parse(body(req).messageId);
    const message=await prisma.conversationMessage.findFirst({where:{id:messageId,conversationId:item.id}});
    if(!message)throw new NotFoundError('NOT_FOUND');
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.conversationRead.findUnique({where:{conversationId_userId:{conversationId:item.id,userId:req.auth!.userId}}});
      if (!current || current.readAt < message.createdAt) await tx.conversationRead.upsert({where:{conversationId_userId:{conversationId:item.id,userId:req.auth!.userId}},create:{conversationId:item.id,userId:req.auth!.userId,readAt:message.createdAt},update:{readAt:message.createdAt}});
    });
    res.json(ok({read:true}));
  });
  router.get('/notifications', requireAuth, async (req,res) => {
    const companies=req.auth!.memberships.map(m=>m.companyId);
    const where={userId:req.auth!.userId,OR:[{companyId:null},{companyId:{in:companies}}]};
    const [rows,unread]=await Promise.all([prisma.workspaceNotification.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)}),prisma.workspaceNotification.count({where:{...where,readAt:null}})]);
    res.json({...page(rows,pagination(req).limit),unread});
  });
  router.post('/notifications/:notificationId/read', requireAuth, async (req,res) => { await prisma.workspaceNotification.updateMany({where:{id:id(req,'notificationId'),userId:req.auth!.userId},data:{readAt:new Date()}});res.json(ok({read:true})); });
  router.get('/notification-preferences', requireAuth, async (req,res) => { const user=await prisma.user.findUniqueOrThrow({where:{id:req.auth!.userId},select:{notificationPreferences:true}});res.json(ok(notificationPreferences.parse(user.notificationPreferences))); });
  router.patch('/notification-preferences', requireAuth, validate({body:notificationPreferences}), async (req,res) => {const input=notificationPreferences.parse(req.body);await prisma.user.update({where:{id:req.auth!.userId},data:{notificationPreferences:input}});res.json(ok(input));});
  const errors: ErrorRequestHandler = (error,_req,_res,next) => next(error instanceof z.ZodError ? new ValidationError("VALIDATION_FAILED",{issues:error.issues}) : error);
  router.use(errors);
  return router;
}

export async function workspaceFileVisible(objectId: string, actor: Actor | null) {
  const company=await prisma.company.findFirst({where:{OR:[{coverObjectId:objectId},{galleryObjectIds:{has:objectId}}]}});
  if(company && ((!company.isSuspended&&company.isCareerPageLive)||(actor&&hasCompanyRole(actor,company.id,'VIEWER'))))return true;
  const challenge=await prisma.companyChallenge.findFirst({where:{resourceObjectIds:{has:objectId}},include:{company:true}});
  if(challenge && ((['PUBLISHED','CLOSED','COMPLETED'].includes(challenge.status)&&!challenge.company.isSuspended)||(actor&&hasCompanyRole(actor,challenge.companyId,'VIEWER'))))return true;
  if(actor){
    const attachments=await prisma.applicationProof.findMany({where:{evidenceObjectIds:{has:objectId}},select:{application:{select:{builderId:true,opportunity:{select:{companyId:true}}}}}});
    if(attachments.some(a=>a.application.builderId===actor.userId||hasCompanyRole(actor,a.application.opportunity.companyId,'VIEWER')))return true;
    const submissions=await prisma.challengeSubmission.findMany({where:{evidenceObjectIds:{has:objectId}},select:{builderId:true,challenge:{select:{companyId:true}}}});
    if(submissions.some(s=>s.builderId===actor.userId||hasCompanyRole(actor,s.challenge.companyId,'RECRUITER')))return true;
  }
  return false;
}
