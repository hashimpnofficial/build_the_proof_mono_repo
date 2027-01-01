import { getAttachableProof } from '@/modules/proof/proof.service.js';
import { placedFiles, proofPicture } from '@/lib/content-blocks.js';
import { websiteCard } from '@/lib/website.js';
import { snapshotThumbnail } from '@/modules/application/snapshot-thumbnail.js';
import { createPortfolioRoutes } from './portfolio.routes.js';
import { challengeMediaBody, validateChallengeMedia, withChallengeMedia } from './challenge-media.js';
import { Router, type Request, type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { Prisma, Industry, type ChallengeStatus, type BuilderBadgeType } from '@prisma/client';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { requireAuth, requireCompanyRole, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import { ConflictError, ForbiddenError, NotFoundError, RateLimitError, ValidationError } from '@/lib/errors.js';
import { hasCompanyRole } from '@/lib/policy.js';
import type { Actor } from '@/types/actor.js';
import type { createFileService } from '@/modules/file/file.service.js';
import { assertCompanyAccess, canReadConversation, challengeResultsDelayed, challengeTransition, CHALLENGE_VISIBLE_STATUSES, isChallengePublic, participationStatus } from './workspace.policy.js';
import { talentPage } from './talent.repository.js';
import { notify, notifyChallengeOpened } from './workspace.notifications.js';
import { beforeDirectMessage, otherSide, requestState } from './direct-messages.js';
import { attachmentUploadBody, challengeBody, challengePatchBody, messageBody, notificationPreferences, pageQuery } from './workspace.schema.js';

type FileService = ReturnType<typeof createFileService>;
const id = (req: Request, key: string) => z.string().guid().parse(req.params[key]);
const body = (req: Request) => req.body as Record<string, unknown>;
const companyParam = z.object({ companyId: z.string().guid() });
const pagination = (req: Request) => pageQuery.parse(req.query);
const pageOptions = (req: Request) => { const p = pagination(req); return { take: p.limit + 1, ...(p.cursor ? { cursor: { id: p.cursor }, skip: 1 } : {}) }; };
function page<T extends { id: string }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  return okList(items, { nextCursor: rows.length > limit ? items.at(-1)!.id : null, hasMore: rows.length > limit });
}
const eligibleBuilder = { status: 'ACTIVE', role: 'BUILDER', builderProfile: { visibility: { in: ['PUBLIC', 'COMPANY_ONLY'] } } } satisfies Prisma.UserWhereInput;
const eligibleProof = { visibility:'PUBLIC', status: { in: ['PUBLISHED', 'FEATURED'] }, archivedAt: null } satisfies Prisma.ProofWhereInput;
/** Recruiters, admins and owners of a company, who receive challenge activity alerts. */
async function challengeStaff(tx: Prisma.TransactionClient, companyId: string): Promise<string[]> {
  const members = await tx.companyMember.findMany({ where: { companyId, status: 'ACTIVE', role: { in: ['RECRUITER', 'ADMIN', 'OWNER'] } }, select: { userId: true } });
  return members.map(m => m.userId);
}
async function displayNameOf(tx: Prisma.TransactionClient, userId: string): Promise<string> {
  return (await tx.user.findUnique({ where: { id: userId }, select: { displayName: true } }))?.displayName ?? 'A builder';
}
const resultsDueFor = (deadline: Date | null | undefined) => deadline ? new Date(deadline.getTime() + 7 * 86400000) : null;
const publicChallengeWhere = { visibility: 'PUBLIC', status: { in: CHALLENGE_VISIBLE_STATUSES }, company: { isSuspended: false } } satisfies Prisma.CompanyChallengeWhereInput;
const challengeEditableStatuses: ChallengeStatus[] = ['DRAFT', 'UPCOMING', 'LIVE'];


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
    // Month-over-month: applications received, and how many candidates were moved to each stage, this month vs last (UTC).
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const moved = (from: Date, to?: Date) => prisma.applicationStageEvent.groupBy({ by: ['toStage'], where: { application: { opportunity: { companyId } }, toStage: { in: ['SHORTLISTED', 'INTERVIEW', 'HIRED'] }, createdAt: { gte: from, ...(to ? { lt: to } : {}) } }, _count: true });
    const [receivedNow, receivedPrev, movedNow, movedPrev] = await Promise.all([
      prisma.application.count({ where: { opportunity: { companyId }, createdAt: { gte: monthStart } } }),
      prisma.application.count({ where: { opportunity: { companyId }, createdAt: { gte: prevStart, lt: monthStart } } }),
      moved(monthStart),
      moved(prevStart, monthStart),
    ]);
    const pick = (rows: { toStage: string; _count: number }[], stage: string) => rows.find(r => r.toStage === stage)?._count ?? 0;
    const change = {
      applications: { thisMonth: receivedNow, lastMonth: receivedPrev },
      shortlisted: { thisMonth: pick(movedNow, 'SHORTLISTED'), lastMonth: pick(movedPrev, 'SHORTLISTED') },
      interviews: { thisMonth: pick(movedNow, 'INTERVIEW'), lastMonth: pick(movedPrev, 'INTERVIEW') },
      hired: { thisMonth: pick(movedNow, 'HIRED'), lastMonth: pick(movedPrev, 'HIRED') },
    };
    res.json(ok({ applications: stages.reduce((sum, s) => sum + s._count, 0), shortlisted: stageCounts.SHORTLISTED ?? 0, interviews: stageCounts.INTERVIEW ?? 0, hired: stageCounts.HIRED ?? 0, opportunities, stageCounts, recent, change }));
  });

  router.get('/companies/:companyId/talent', requireAuth, requireCompanyRole('VIEWER'), async (req, res) => {
    const companyId = id(req, 'companyId');
    const query = z.object({ q: z.string().max(100).default(''), skill: z.string().max(80).default(''), category: z.string().max(80).default(''), role: z.string().max(100).default(''), location: z.string().max(100).default(''), minYears: z.coerce.number().min(0).max(80).default(0), sort: z.enum(['relevance','publishedAt','views','savedAt']).default('relevance'), profileType: z.enum(['STUDENT','EXPERIENCED']).or(z.literal('')).default(''), education: z.string().max(100).default(''), availability: z.enum(['OPEN_TO_WORK','OPEN_TO_OFFERS','NOT_AVAILABLE']).or(z.literal('')).default(''), saved: z.enum(['true','false']).default('false'), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().guid().optional() }).parse(req.query);
    const result = await talentPage(companyId,query);
    const selectedIds=result.rows.map(r=>r.id);
    const selected=await prisma.user.findMany({where:{id:{in:result.rows.filter(r=>r.eligible).map(r=>r.id)},...eligibleBuilder,proofs:{some:eligibleProof}},select:{id:true,displayName:true,builderProfile:{include:{skills:{include:{skill:true}}}},savedTalent:{where:{companyId},select:{createdAt:true,sourceTag:true}},proofs:{where:eligibleProof,orderBy:[{publishedAt:'desc'},{id:'desc'}],take:3,select:{id:true,slug:true,title:true,summary:true,outcome:true,publishedAt:true,contentBlocks:true,coverObjectId:true,files:{include:{object:true}},metric:{select:{views:true}}}}}});
    const items = await Promise.all(selected.map(async u => ({
      id: u.id, name: u.displayName, username: u.builderProfile!.username, headline: u.builderProfile!.headline, location: u.builderProfile!.location,
      avatarUrl: u.builderProfile!.avatarObjectId ? await files.resolveUrl(u.builderProfile!.avatarObjectId) : null,
      years: result.rows.find(r=>r.id===u.id)!.years, skills: u.builderProfile!.skills.map(s => ({ name: s.skill.name, slug: s.skill.slug })),
      saved: u.savedTalent.length > 0, savedTag: u.savedTalent[0]?.sourceTag ?? null, savedAt: u.savedTalent[0]?.createdAt ?? null,
      availability: u.builderProfile!.availability, profileType: u.builderProfile!.builderType,
      topProof: u.proofs[0] ? { title: u.proofs[0].title, line: (u.proofs[0].outcome || u.proofs[0].summary).slice(0, 140) } : null,
      allowMessages: u.builderProfile?.allowMessages ?? true, proofCount: result.rows.find(r=>r.id===u.id)!.proofCount,
      proofs: await Promise.all(u.proofs.slice(0,3).map(async p => {
        return { id: p.id, slug: p.slug, title: p.title, thumbnailUrl: await files.resolveUrlFromObject(proofPicture(p)) ?? await websiteCard(p.contentBlocks, files.resolveUrl.website) };
      })),
    })));
    const visible=new Map(items.map(item=>[item.id,item]));
    const data=selectedIds.map(builderId=>visible.get(builderId)??{id:builderId,name:'Unavailable profile',username:'',headline:null,location:null,avatarUrl:null,years:0,skills:[],saved:true,savedTag:null,allowMessages:true,proofCount:0,proofs:[],unavailable:true});
    res.json({data,meta:{totalCount:result.total,hasMore:result.hasMore,nextCursor:result.hasMore?selectedIds.at(-1)??null:null}});
  });
  router.get('/companies/:companyId/talent/:builderId', requireAuth, requireCompanyRole('VIEWER'), async(req,res)=>{
    const user=await prisma.user.findFirst({where:{id:id(req,'builderId'),...eligibleBuilder,proofs:{some:eligibleProof}},select:{displayName:true,builderProfile:{include:{skills:{include:{skill:true}},experience:true,education:true}},proofs:{take:20,where:eligibleProof,include:{files:true},orderBy:{publishedAt:'desc'}}}});
    if(!user||!user.builderProfile)throw new NotFoundError('PROFILE_NOT_FOUND');
    const profile=user.builderProfile;
    res.json(ok({name:user.displayName,headline:profile.headline,bio:profile.bio,location:profile.location,allowMessages:profile.allowMessages,skills:profile.skills.map(s=>s.skill.name),experience:profile.experience,education:profile.education,proofs:await Promise.all(user.proofs.map(async p=>({id:p.id,title:p.title,summary:p.summary,description:p.description,files:await Promise.all(placedFiles(p.contentBlocks,p.files,p.coverObjectId).map(async f=>({id:f.id,label:f.label,url:f.objectId?await files.resolveUrl(f.objectId):f.url})))})))}));
  });
  router.get('/companies/:companyId/saved-talent/skill-counts', requireAuth, requireCompanyRole('VIEWER'), async (req, res) => {
    const companyId = id(req, 'companyId');
    const rows = await prisma.$queryRaw<{ slug: string; name: string; count: number }[]>`
      SELECT s.slug, s.name, COUNT(*)::int AS count
      FROM saved_talent st
      JOIN users u ON u.id = st."builderId" AND u.status = 'ACTIVE'
      JOIN builder_profiles bp ON bp."userId" = st."builderId" AND bp.visibility IN ('PUBLIC','COMPANY_ONLY')
      JOIN builder_skills bs ON bs."profileId" = bp.id
      JOIN skills s ON s.id = bs."skillId"
      WHERE st."companyId" = ${companyId}
      GROUP BY s.slug, s.name
      ORDER BY count DESC, s.name
      LIMIT 50`;
    res.json(okList(rows, { nextCursor: null, hasMore: false }));
  });
  router.put('/companies/:companyId/saved-talent/:builderId', requireAuth, requireCompanyRole('RECRUITER'), async (req, res) => {
    const companyId = id(req,'companyId'), builderId = id(req,'builderId');
    const sourceTag = typeof req.body?.sourceTag === 'string' ? req.body.sourceTag.slice(0, 100) : null;
    const sourceChallengeId = typeof req.body?.sourceChallengeId === 'string' ? req.body.sourceChallengeId : null;
    if (!await prisma.user.findFirst({ where: { id: builderId, ...eligibleBuilder } })) throw new NotFoundError('PROFILE_NOT_FOUND');
    res.json(ok(await prisma.savedTalent.upsert({ where: { companyId_builderId: { companyId,builderId } }, create: { companyId,builderId,sourceTag,sourceChallengeId }, update: { ...(sourceTag ? { sourceTag } : {}), ...(sourceChallengeId ? { sourceChallengeId } : {}) } })));
  });
  router.delete('/companies/:companyId/saved-talent/:builderId', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    await prisma.savedTalent.deleteMany({ where: { companyId: id(req,'companyId'), builderId: id(req,'builderId') } }); res.sendStatus(204);
  });
  router.post('/companies/:companyId/saved-talent/bulk-remove', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    const input = z.object({ builderIds: z.array(z.string().guid()).min(1).max(100) }).parse(req.body);
    await prisma.savedTalent.deleteMany({ where: { companyId: id(req,'companyId'), builderId: { in: input.builderIds } } }); res.sendStatus(204);
  });

  router.get('/companies/:companyId/media', requireAuth, requireCompanyRole('VIEWER'), async (req,res) => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: id(req,'companyId') } });
    res.json(ok({ coverObjectId: company.coverObjectId, coverUrl: company.coverObjectId ? await files.resolveUrl(company.coverObjectId) : null, gallery: await Promise.all(company.galleryObjectIds.map(async objectId => ({ objectId, url: await files.resolveUrl(objectId) }))), socialLinks: company.socialLinks }));
  });
  router.patch('/companies/:companyId/media', requireAuth, requireCompanyRole('ADMIN'), async (req,res) => {
    const input = z.object({ socialLinks: z.array(z.object({ label: z.string().max(40), url: z.string().url().refine(v => v.startsWith('https://')) })).max(8).optional(), removeObjectId: z.string().guid().optional() }).strict().parse(req.body);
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
    const rows = await prisma.companyChallenge.findMany({ where: { companyId: id(req,'companyId') }, orderBy: [{ createdAt:'desc' },{ id:'desc' }], ...pageOptions(req), include: { _count: { select: { submissions:true, participants:true, interests:true } } } });
    const enriched = await Promise.all(rows.map(async row => ({ ...(await withChallengeMedia(row, files)), resultsDelayed: challengeResultsDelayed(row) })));
    res.json(page(enriched,pagination(req).limit));
  });
  router.post('/companies/:companyId/challenges', requireAuth, requireCompanyRole('RECRUITER'), validate({ params: companyParam, body: challengeBody }), async (req,res) => {
    const companyId = id(req,'companyId');
    const input = challengeBody.parse(req.body);
    const deadline = input.deadline ? new Date(input.deadline) : null;
    if (input.linkedOpportunityId && !await prisma.opportunity.findFirst({ where: { id: input.linkedOpportunityId, companyId }, select: { id: true } })) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    const item = await prisma.companyChallenge.create({
      data: {
        companyId,
        title: input.title,
        brief: input.brief,
        visibility: input.visibility,
        format: input.format,
        linkedOpportunityId: input.linkedOpportunityId ?? null,
        startsAt: input.startsAt ? new Date(input.startsAt) : null,
        deadline,
        resultsDueAt: input.resultsDueAt ? new Date(input.resultsDueAt) : resultsDueFor(deadline),
      },
      include: { _count: { select: { submissions: true, participants: true, interests: true } } },
    });
    res.status(201).json(ok(item));
  });
  async function challenge(req: Request, write = false) {
    const item = await prisma.companyChallenge.findUnique({ where: { id: id(req,'challengeId') }, include: { company: true, _count: { select: { submissions:true, participants:true, interests:true } } } });
    if (!item) throw new NotFoundError('NOT_FOUND');
    if (write) { assertCompanyAccess(req.auth!,item.companyId,true); return item; }
    if (hasCompanyRole(req.auth!,item.companyId,'VIEWER')) return item;
    if (isChallengePublic(item.status) && item.visibility === 'PUBLIC' && !item.company.isSuspended) return item;
    const [participant, invite] = await Promise.all([
      prisma.challengeParticipant.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, select: { id: true } }),
      prisma.challengeInvite.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, select: { id: true } }),
    ]);
    if (participant || invite) return item;
    throw new NotFoundError('NOT_FOUND');
  }
  router.get('/challenges/:challengeId', requireAuth, async (req,res) => {
    const item = await challenge(req);
    const companyView = hasCompanyRole(req.auth!,item.companyId,'VIEWER');
    const [submission, participant, interest] = companyView ? [null,null,null] : await Promise.all([
      prisma.challengeSubmission.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, select: { id:true, proofId:true, note:true, winnerRank:true, status:true, createdAt:true, updatedAt:true } }),
      prisma.challengeParticipant.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, select: { status:true, joinedAt:true, draft:true } }),
      prisma.challengeInterest.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, select: { createdAt:true } }),
    ]);
    const winners = item.resultsPublishedAt || ['RESULTS_ANNOUNCED','COMPLETED'].includes(item.status)
      ? await prisma.challengeSubmission.findMany({
          where: { challengeId: item.id, winnerRank: { not: null } },
          include: { builder: { select: { displayName: true } } },
          orderBy: { winnerRank: 'asc' },
        })
      : [];
    res.json(ok({ ...(await withChallengeMedia(item, files)), resultsDelayed: challengeResultsDelayed(item), joined: participant?.status === 'JOINED', interested: Boolean(interest), submission, draft: participant?.draft ?? null, winners: winners.map(s => ({ rank: s.winnerRank!, builderName: s.builder.displayName, proofTitle: ((s.snapshot as Record<string, unknown>).title as string | undefined) ?? 'Submitted proof' })) }));
  });
  router.patch('/challenges/:challengeId', requireAuth, validate({ body: challengePatchBody }), async (req,res) => {
    const item = await challenge(req,true), input = challengePatchBody.parse(req.body);
    if (!challengeEditableStatuses.includes(item.status) || (item.status !== 'DRAFT' && item._count.submissions > 0)) throw new ConflictError('CONCURRENT_MODIFICATION',{ message:'This brief is frozen after submissions begin.' });
    if (input.linkedOpportunityId && !await prisma.opportunity.findFirst({ where: { id: input.linkedOpportunityId, companyId: item.companyId }, select: { id: true } })) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    const deadline = input.deadline !== undefined ? (input.deadline ? new Date(input.deadline) : null) : undefined;
    const resultsDueAt = input.resultsDueAt !== undefined
      ? (input.resultsDueAt ? new Date(input.resultsDueAt) : null)
      : deadline !== undefined ? resultsDueFor(deadline) : undefined;
    res.json(ok(await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id},include:{_count:{select:{submissions:true}}}});
      if(current.updatedAt.getTime()!==item.updatedAt.getTime() || !challengeEditableStatuses.includes(current.status) || (current.status !== 'DRAFT' && current._count.submissions > 0))throw new ConflictError('CONCURRENT_MODIFICATION');
      return tx.companyChallenge.update({where:{id:item.id},data:{
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.brief !== undefined ? { brief: input.brief } : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt ? new Date(input.startsAt) : null } : {}),
        ...(deadline !== undefined ? { deadline } : {}),
        ...(resultsDueAt !== undefined ? { resultsDueAt } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.format !== undefined ? { format: input.format } : {}),
        ...(input.linkedOpportunityId !== undefined ? { linkedOpportunityId: input.linkedOpportunityId } : {}),
      }, include: { _count: { select: { submissions:true, participants:true, interests:true } } }});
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
    const item = await challenge(req,true), action = z.enum(['publish','start','close','judge','announce','complete','archive']).parse(body(req).action);
    const now = new Date();
    let next = challengeTransition(item.status,action);
    if (!next) throw new ConflictError('CONCURRENT_MODIFICATION');
    const brief = challengeBody.shape.brief.parse(item.brief);
    if (action === 'publish') {
      if (item.company.isSuspended) throw new ForbiddenError('COMPANY_SUSPENDED');
      if (!item.deadline || item.deadline <= now || (item.startsAt && item.startsAt >= item.deadline) || brief.objective.trim().length < 20 || !brief.deliverables.trim() || !brief.criteria.length || !brief.skills.length) throw new ValidationError('VALIDATION_FAILED',{message:'Add the brief, skills, deliverables, criteria, and a future deadline before publishing.'});
      next = item.startsAt && item.startsAt > now ? 'UPCOMING' : 'LIVE';
    }
    if (action === 'start' && item.startsAt && item.startsAt > now) throw new ValidationError('VALIDATION_FAILED',{message:'This challenge cannot start before its scheduled start time.'});
    if (action === 'announce' && !await prisma.challengeSubmission.count({where:{challengeId:item.id,winnerRank:{not:null}}})) throw new ValidationError('VALIDATION_FAILED',{message:'Select winners before publishing results.'});
    res.json(ok(await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current=await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id}});
      if(current.updatedAt.getTime()!==item.updatedAt.getTime()||challengeTransition(current.status,action)!==(next === 'LIVE' && action === 'publish' ? 'UPCOMING' : next))throw new ConflictError('CONCURRENT_MODIFICATION');
      if(action==='announce'&&!await tx.challengeSubmission.count({where:{challengeId:item.id,winnerRank:{not:null}}}))throw new ConflictError('CONCURRENT_MODIFICATION');
      const updated = await tx.companyChallenge.update({where:{id:item.id},data:{
        status: next,
        ...(action === 'publish' ? { publishedAt: now, resultsDueAt: current.resultsDueAt ?? resultsDueFor(current.deadline) } : {}),
        ...(action === 'close' ? { submissionsClosedAt: now } : {}),
        ...(action === 'announce' ? { resultsPublishedAt: now } : {}),
        ...(action === 'complete' ? { completedAt: now } : {}),
      }});
      if (updated.status === 'LIVE' && current.status !== 'LIVE') await notifyChallengeOpened(tx, updated);
      if (action === 'announce') {
        const [participants, submissions] = await Promise.all([
          tx.challengeParticipant.findMany({ where: { challengeId: item.id, status: 'JOINED' }, select: { builderId: true } }),
          tx.challengeSubmission.findMany({ where: { challengeId: item.id }, select: { builderId: true, winnerRank: true, status: true } }),
        ]);
        const builderIds = [...new Set([...participants.map(p => p.builderId), ...submissions.map(s => s.builderId)])];
        const badges: Array<{ builderId: string; challengeId: string; type: BuilderBadgeType; label: string }> = [];
        for (const submission of submissions) {
          if (submission.winnerRank) badges.push({ builderId: submission.builderId, challengeId: item.id, type: 'CHALLENGE_WINNER', label: `${item.title} winner` });
          else if (submission.status === 'SHORTLISTED') badges.push({ builderId: submission.builderId, challengeId: item.id, type: 'CHALLENGE_FINALIST', label: `${item.title} finalist` });
        }
        for (const builderId of builderIds) badges.push({ builderId, challengeId: item.id, type: 'CHALLENGE_PARTICIPANT', label: `${item.title} participant` });
        await tx.builderBadge.createMany({ data: badges, skipDuplicates: true });
        await notify(tx, builderIds, 'challenges', `Results are live for ${item.title}`, '/user/challenges/' + item.id, item.companyId, {
          dedupeKey: `challenge-results:${item.id}`,
          email: { subject: `Results are live for ${item.title}`, body: `The results for ${item.title} have been published. View them at ${process.env.BUILDER_APP_URL ?? ''}/user/challenges/${item.id}` },
        });
      }
      return updated;
    })));
  });
  router.post('/challenges/:challengeId/extend', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const input = z.object({ deadline: z.string().datetime() }).strict().parse(req.body);
    const next = new Date(input.deadline);
    if (!['UPCOMING','LIVE'].includes(item.status)) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'Only upcoming or live challenges can be extended.'});
    if (!item.deadline || next <= item.deadline) throw new ValidationError('VALIDATION_FAILED',{message:'The new deadline must be later than the current one.'});
    res.json(ok(await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({ where: { id: item.id } });
      if (!['UPCOMING','LIVE'].includes(current.status) || !current.deadline || next <= current.deadline) throw new ConflictError('CONCURRENT_MODIFICATION');
      const updated = await tx.companyChallenge.update({ where: { id: item.id }, data: { deadline: next, resultsDueAt: resultsDueFor(next) }, include: { _count: { select: { submissions: true, participants: true, interests: true } } } });
      const [participants, submissions] = await Promise.all([
        tx.challengeParticipant.findMany({ where: { challengeId: item.id, status: 'JOINED' }, select: { builderId: true } }),
        tx.challengeSubmission.findMany({ where: { challengeId: item.id }, select: { builderId: true } }),
      ]);
      await notify(tx, [...new Set([...participants.map(p => p.builderId), ...submissions.map(s => s.builderId)])], 'challenges', `Deadline extended for ${item.title}`, '/user/challenges/' + item.id, item.companyId, { dedupeKey: `challenge-extended:${item.id}:${next.getTime()}` });
      return updated;
    })));
  });
  router.get('/public/companies', async (req,res) => {
    const filters = z.object({ q: z.string().trim().max(100).optional(), industry: z.nativeEnum(Industry).optional() }).parse(req.query);
    const rows = await prisma.company.findMany({
      where: {
        isSuspended: false,
        isCareerPageLive: true,
        ...(filters.industry ? { industry: filters.industry } : {}),
        ...(filters.q ? { displayName: { contains: filters.q, mode: 'insensitive' as const } } : {}),
      },
      select: {
        id: true, slug: true, displayName: true, industry: true, sizeBand: true, careerHeadline: true, description: true, logoObjectId: true, coverObjectId: true,
        _count: { select: { followers: true, opportunities: { where: { status: 'PUBLISHED' } }, challenges: { where: { visibility: 'PUBLIC', status: { in: CHALLENGE_VISIBLE_STATUSES } } } } },
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      ...pageOptions(req),
    });
    const items = await Promise.all(rows.map(async ({ logoObjectId, coverObjectId, description, _count, ...company }) => ({
      ...company,
      summary: company.careerHeadline || (description ? description.slice(0, 160) : null),
      logoUrl: logoObjectId ? await files.resolveUrl(logoObjectId) : null,
      coverUrl: coverObjectId ? await files.resolveUrl(coverObjectId) : null,
      followers: _count.followers,
      openJobs: _count.opportunities,
      openChallenges: _count.challenges,
    })));
    res.json(page(items, pagination(req).limit));
  });
  router.get('/public/companies/:slug', async (req,res) => {
    const company = await prisma.company.findFirst({where:{slug:z.string().max(160).parse(req.params.slug),isSuspended:false,isCareerPageLive:true},select:{id:true,slug:true,displayName:true,description:true,website:true,industry:true,sizeBand:true,careerHeadline:true,careerAbout:true,logoObjectId:true,coverObjectId:true,galleryObjectIds:true,socialLinks:true,_count:{select:{followers:true}}}});
    if(!company)throw new NotFoundError('NOT_FOUND');
    const {logoObjectId,coverObjectId,galleryObjectIds,_count,...profile}=company;
    const followed = req.auth ? Boolean(await prisma.companyFollow.findUnique({ where: { companyId_userId: { companyId: company.id, userId: req.auth.userId } }, select: { id: true } })) : false;
    const opportunities=await prisma.opportunity.findMany({where:{companyId:company.id,status:'PUBLISHED'},select:{id:true,title:true,slug:true,type:true,workMode:true},orderBy:{createdAt:'desc'}});
    const challenges=await prisma.companyChallenge.findMany({where:{companyId:company.id,visibility:'PUBLIC',status:{in:CHALLENGE_VISIBLE_STATUSES}},select:{id:true,title:true,status:true,deadline:true,resultsDueAt:true,resultsPublishedAt:true},orderBy:{createdAt:'desc'}});
    res.json(ok({...profile,followers:_count.followers,followed,logoUrl:logoObjectId?await files.resolveUrl(logoObjectId):null,coverUrl:coverObjectId?await files.resolveUrl(coverObjectId):null,gallery:await Promise.all(galleryObjectIds.map(async objectId=>({objectId,url:await files.resolveUrl(objectId)}))),opportunities,challenges}));
  });
  router.put('/companies/:companyId/follow', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const company = await prisma.company.findFirst({ where: { id: id(req,'companyId'), isSuspended: false }, select: { id: true } });
    if (!company) throw new NotFoundError('NOT_FOUND');
    await prisma.companyFollow.upsert({ where: { companyId_userId: { companyId: company.id, userId: req.auth!.userId } }, create: { companyId: company.id, userId: req.auth!.userId }, update: {} });
    res.json(ok({ followed: true }));
  });
  router.delete('/companies/:companyId/follow', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    await prisma.companyFollow.deleteMany({ where: { companyId: id(req,'companyId'), userId: req.auth!.userId } });
    res.json(ok({ followed: false }));
  });
  router.get('/public/challenges', async (req,res) => {
    const rows = await prisma.companyChallenge.findMany({where:publicChallengeWhere,include:{company:{select:{displayName:true,slug:true,logoObjectId:true}}, _count:{select:{submissions:true,participants:true}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    const enriched = await Promise.all(rows.map(async row => ({ ...(await withChallengeMedia(row, files)), resultsDelayed: challengeResultsDelayed(row) })));
    res.json(page(enriched,pagination(req).limit));
  });
  router.get('/public/challenges/:challengeId', async (req,res) => {
    const item = await prisma.companyChallenge.findFirst({where:{id:id(req,'challengeId'),...publicChallengeWhere},include:{company:{select:{displayName:true,slug:true}}}});
    if (!item) throw new NotFoundError('NOT_FOUND');
    // reviewNote is the company's internal evaluation; it must never be part of a public payload.
    let winners: Array<{ rank: number; builderName: string; proofTitle: string }> = [];
    if (item.resultsPublishedAt || ['RESULTS_ANNOUNCED','COMPLETED'].includes(item.status)) {
      const winningSubs = await prisma.challengeSubmission.findMany({
        where: { challengeId: item.id, winnerRank: { not: null } },
        include: { builder: { select: { displayName: true } } },
        orderBy: { winnerRank: 'asc' }
      });
      winners = winningSubs.map(s => {
        const snap = s.snapshot && typeof s.snapshot === 'object' && !Array.isArray(s.snapshot)
          ? s.snapshot as Record<string, unknown>
          : {};
        return {
          rank: s.winnerRank!,
          builderName: s.builder.displayName,
          proofTitle: typeof snap.title === 'string' ? snap.title : 'Winning Proof'
        };
      });
    }
    res.json(ok({...(await withChallengeMedia(item, files)),resultsDelayed:challengeResultsDelayed(item),winners}));
  });
  router.put('/challenges/:challengeId/draft', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const input = z.object({ proofId: z.string().guid().nullable().default(null), note: z.string().max(2000).default(''), checked: z.array(z.number().int().min(0).max(99)).max(100).default([]) }).strict().parse(req.body);
    const challengeId = id(req,'challengeId'), builderId = req.auth!.userId;
    const item = await prisma.companyChallenge.findUnique({ where: { id: challengeId }, select: { status: true, deadline: true } });
    if (!item || item.status !== 'LIVE' || !item.deadline || item.deadline <= new Date()) throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'This challenge is not accepting submissions.' });
    const participant = await prisma.challengeParticipant.findUnique({ where: { challengeId_builderId: { challengeId, builderId } }, select: { status: true } });
    if (!participant || participant.status !== 'JOINED') throw new ConflictError('CONCURRENT_MODIFICATION', { message: 'Join the challenge before saving a draft.' });
    const draft = { ...input, savedAt: new Date().toISOString() };
    await prisma.challengeParticipant.update({ where: { challengeId_builderId: { challengeId, builderId } }, data: { draft } });
    res.json(ok(draft));
  });
  router.put('/challenges/:challengeId/submission', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const input = z.object({proofId:z.string().guid(),note:z.string().max(2000).default(''),shareConsent:z.literal(true)}).parse(req.body);
    const result = await prisma.$transaction(async tx => {
      const challengeId = id(req,'challengeId'), builderId = req.auth!.userId;
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${challengeId} FOR UPDATE`;
      const item = await tx.companyChallenge.findUnique({where:{id:challengeId},include:{company:true}});
      const now = new Date();
      if (!item || item.status !== 'LIVE' || !item.deadline || item.deadline <= now || (item.startsAt && item.startsAt > now) || item.company.isSuspended) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'This challenge is not accepting submissions.'});
      if (item.visibility !== 'PUBLIC') {
        const [participant, invite] = await Promise.all([
          tx.challengeParticipant.findUnique({ where: { challengeId_builderId: { challengeId, builderId } }, select: { id: true } }),
          tx.challengeInvite.findFirst({ where: { challengeId, builderId, status: { in: ['PENDING','ACCEPTED'] } }, select: { id: true } }),
        ]);
        if (!participant && !invite) throw new NotFoundError('NOT_FOUND');
      }
      const proof = await getAttachableProof(input.proofId,builderId,tx);
      const data = {proofId:proof.proofId,snapshot:proof.snapshot,evidenceObjectIds:proof.evidenceObjectIds,note:input.note};
      const submission = await tx.challengeSubmission.upsert({where:{challengeId_builderId:{challengeId,builderId}},create:{...data,challengeId,builderId},update:data});
      await tx.challengeParticipant.upsert({ where: { challengeId_builderId: { challengeId, builderId } }, create: { challengeId, builderId }, update: { status: 'JOINED', withdrawnAt: null, draft: Prisma.DbNull } });
      await notify(tx, await challengeStaff(tx, item.companyId), 'challenges', `${await displayNameOf(tx, builderId)} submitted to ${item.title}`, '/company/challenges/' + item.id, item.companyId, { dedupeKey: `challenge-submit:${challengeId}:${builderId}` });
      return submission;
    });
    const shared={id:result.id,proofId:result.proofId,note:result.note,snapshot:result.snapshot,winnerRank:result.winnerRank,status:result.status,createdAt:result.createdAt,updatedAt:result.updatedAt};
    res.json(ok(shared));
  });
  router.get('/challenges/:challengeId/submission', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => { const result=await prisma.challengeSubmission.findUnique({where:{challengeId_builderId:{challengeId:id(req,'challengeId'),builderId:req.auth!.userId}},select:{id:true,proofId:true,note:true,snapshot:true,winnerRank:true,status:true,createdAt:true,updatedAt:true}});res.json(ok(result && { ...result, thumbnailUrl: await snapshotThumbnail(result.snapshot, files.resolveUrl) })); });
  router.get('/challenges/:challengeId/submissions', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const rows = await prisma.challengeSubmission.findMany({where:{challengeId:item.id},include:{builder:{select:{displayName:true,id:true,builderProfile:{select:{avatarObjectId:true}}}}},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    // One picture and one photo for each submission, so a company sees the work before opening it.
    const items = await Promise.all(rows.map(async ({ builder: { builderProfile, ...builder }, ...row }) => {
      const [thumbnailUrl, avatarUrl] = await Promise.all([snapshotThumbnail(row.snapshot, files.resolveUrl), builderProfile?.avatarObjectId ? files.resolveUrl(builderProfile.avatarObjectId) : null]);
      return { ...row, builder: { ...builder, avatarUrl }, thumbnailUrl };
    }));
    res.json(page(items,pagination(req).limit));
  });
  router.patch('/challenges/:challengeId/submissions/:submissionId', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const input = z.object({reviewNote:z.string().max(4000).optional(),status:z.enum(['SUBMITTED','SHORTLISTED','NOT_SELECTED','WINNER','DISQUALIFIED']).optional()}).refine(v => v.reviewNote !== undefined || v.status !== undefined).parse(req.body);
    const submission = await prisma.challengeSubmission.findFirst({where:{id:id(req,'submissionId'),challengeId:item.id}});
    if (!submission) throw new NotFoundError('NOT_FOUND');
    if (input.status === 'WINNER') throw new ValidationError('VALIDATION_FAILED',{message:'Use the winners endpoint to assign ranks.'});
    res.json(ok(await prisma.$transaction(async tx => {
      const updated = await tx.challengeSubmission.update({where:{id:submission.id},data:{...(input.reviewNote !== undefined ? { reviewNote: input.reviewNote } : {}), ...(input.status !== undefined ? { status: input.status } : {})}});
      if (input.status === 'SHORTLISTED' && submission.status !== 'SHORTLISTED') {
        await notify(tx, [submission.builderId], 'challenges', `You were shortlisted for ${item.title}`, '/user/challenges/' + item.id, item.companyId, {
          dedupeKey: `challenge-shortlist:${submission.id}`,
          email: { subject: `You were shortlisted for ${item.title}`, body: `${item.company.displayName} shortlisted your submission for "${item.title}". Open the challenge to see where things stand.` },
        });
      }
      return updated;
    })));
  });
  router.put('/challenges/:challengeId/winners', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const input = z.object({winners:z.array(z.object({submissionId:z.string().guid(),rank:z.number().int().min(1).max(20)})).min(1).max(20)}).parse(req.body);
    const prizeRanks = new Set(challengeBody.shape.brief.parse(item.brief).rewards.map(r => r.rank));
    if (prizeRanks.size && input.winners.some(w => !prizeRanks.has(w.rank))) throw new ValidationError('VALIDATION_FAILED',{message:'Ranks must match the prize positions set for this challenge.'});
    if (new Set(input.winners.map(w=>w.rank)).size !== input.winners.length || new Set(input.winners.map(w=>w.submissionId)).size !== input.winners.length) throw new ValidationError('VALIDATION_FAILED');
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM company_challenges WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.companyChallenge.findUniqueOrThrow({where:{id:item.id}});
      if (!['SUBMISSIONS_CLOSED','JUDGING'].includes(current.status)) throw new ConflictError('CONCURRENT_MODIFICATION');
      const submissions = await tx.challengeSubmission.findMany({where:{challengeId:item.id,id:{in:input.winners.map(w=>w.submissionId)}}});
      if (submissions.length !== input.winners.length) throw new NotFoundError('NOT_FOUND');
      await tx.challengeSubmission.updateMany({where:{challengeId:item.id,OR:[{status:'WINNER'},{winnerRank:{not:null}}]},data:{winnerRank:null,status:'SUBMITTED'}});
      for (const winner of input.winners) await tx.challengeSubmission.update({where:{id:winner.submissionId},data:{winnerRank:winner.rank,status:'WINNER'}});
    }); res.json(ok({saved:true}));
  });

  router.get('/me/challenges', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const builderId = req.auth!.userId;
    // A submission counts as participation even when no participant row exists (older submissions).
    const [participants, submissions] = await Promise.all([
      prisma.challengeParticipant.findMany({ where: { builderId, status: 'JOINED' }, select: { challengeId: true, joinedAt: true } }),
      prisma.challengeSubmission.findMany({ where: { builderId }, select: { challengeId: true, status: true, winnerRank: true, createdAt: true } }),
    ]);
    const joinedAt = new Map(participants.map(row => [row.challengeId, row.joinedAt]));
    const mine = new Map(submissions.map(row => [row.challengeId, row]));
    const ids = [...new Set([...joinedAt.keys(), ...mine.keys()])];
    const challenges = await prisma.companyChallenge.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, status: true, deadline: true, company: { select: { displayName: true, slug: true } } },
    });
    const rows = challenges.map(challenge => {
      const submission = mine.get(challenge.id) ?? null;
      const standing = participationStatus(challenge.status, submission);
      const joined = joinedAt.get(challenge.id) ?? submission?.createdAt ?? new Date(0);
      return {
        challengeId: challenge.id,
        title: challenge.title,
        company: challenge.company,
        challengeStatus: challenge.status,
        deadline: challenge.deadline,
        joinedAt: joined,
        submittedAt: submission?.createdAt ?? null,
        participation: standing,
        winnerRank: standing === 'WINNER' ? submission?.winnerRank ?? null : null,
      };
    }).sort((x, y) => y.joinedAt.getTime() - x.joinedAt.getTime()).slice(0, 100);
    res.json(okList(rows, { nextCursor: null, hasMore: false }));
  });
  router.post('/challenges/:challengeId/join', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const item = await challenge(req);
    if (!['UPCOMING','LIVE'].includes(item.status)) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'This challenge is not open to new participants.'});
    const participant = await prisma.$transaction(async tx => {
      const row = await tx.challengeParticipant.upsert({
        where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } },
        create: { challengeId: item.id, builderId: req.auth!.userId },
        update: { status: 'JOINED', withdrawnAt: null },
      });
      await tx.challengeInvite.updateMany({ where: { challengeId: item.id, builderId: req.auth!.userId, status: 'PENDING' }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
      await notify(tx, await challengeStaff(tx, item.companyId), 'challenges', `${await displayNameOf(tx, req.auth!.userId)} joined ${item.title}`, '/company/challenges/' + item.id, item.companyId, { dedupeKey: `challenge-join:${item.id}:${req.auth!.userId}` });
      return row;
    });
    res.json(ok(participant));
  });
  router.delete('/challenges/:challengeId/join', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const item = await challenge(req);
    if (!['UPCOMING','LIVE'].includes(item.status)) throw new ConflictError('CONCURRENT_MODIFICATION');
    if (await prisma.challengeSubmission.count({ where: { challengeId: item.id, builderId: req.auth!.userId } })) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'Withdraw your submission before leaving the challenge.'});
    await prisma.challengeParticipant.updateMany({ where: { challengeId: item.id, builderId: req.auth!.userId }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() } });
    res.sendStatus(204);
  });
  router.put('/challenges/:challengeId/interest', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const item = await challenge(req);
    if (!['UPCOMING','LIVE'].includes(item.status)) throw new ConflictError('CONCURRENT_MODIFICATION');
    await prisma.challengeInterest.upsert({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, create: { challengeId: item.id, builderId: req.auth!.userId }, update: {} });
    const recruiters = await prisma.companyMember.findMany({ where: { companyId: item.companyId, status: 'ACTIVE', role: { in: ['RECRUITER','ADMIN','OWNER'] } }, select: { userId: true } });
    await prisma.$transaction(tx => notify(tx, recruiters.map(m => m.userId), 'challenges', `New interest in ${item.title}`, '/company/challenges/' + item.id, item.companyId, { dedupeKey: `challenge-interest:${item.id}:${req.auth!.userId}` }));
    res.json(ok({ interested: true }));
  });
  router.delete('/challenges/:challengeId/interest', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const item = await challenge(req);
    await prisma.challengeInterest.deleteMany({ where: { challengeId: item.id, builderId: req.auth!.userId } });
    res.json(ok({ interested: false }));
  });
  router.get('/challenges/:challengeId/participants', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const rows = await prisma.challengeParticipant.findMany({ where: { challengeId: item.id }, include: { builder: { select: { id:true, displayName:true, builderProfile:{ select:{ username:true, headline:true, location:true, avatarObjectId:true } } } } }, orderBy: { joinedAt: 'desc' }, ...pageOptions(req) });
    res.json(page(rows,pagination(req).limit));
  });
  router.get('/challenges/:challengeId/interests', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const rows = await prisma.challengeInterest.findMany({ where: { challengeId: item.id }, include: { builder: { select: { id:true, displayName:true, builderProfile:{ select:{ username:true, headline:true, location:true, avatarObjectId:true } } } } }, orderBy: { createdAt: 'desc' }, ...pageOptions(req) });
    res.json(page(rows,pagination(req).limit));
  });
  router.post('/challenges/:challengeId/invites', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    if (['DRAFT','RESULTS_ANNOUNCED','COMPLETED','ARCHIVED'].includes(item.status)) throw new ConflictError('CONCURRENT_MODIFICATION',{message:'Invitations are closed for this challenge.'});
    const input = z.object({ builderIds:z.array(z.string().guid()).min(1).max(50), message:z.string().trim().max(1000).optional() }).refine(v => new Set(v.builderIds).size === v.builderIds.length).parse(req.body);
    const builders = await prisma.user.findMany({ where: { id: { in: input.builderIds }, ...eligibleBuilder }, select: { id: true } });
    if (builders.length !== input.builderIds.length) throw new NotFoundError('PROFILE_NOT_FOUND');
    const created = await prisma.challengeInvite.createMany({ data: builders.map(b => ({ challengeId: item.id, builderId: b.id, invitedById: req.auth!.userId, message: input.message ?? null })), skipDuplicates: true });
    await prisma.$transaction(tx => notify(tx, builders.map(b => b.id), 'challenges', `You are invited to ${item.title}`, '/user/challenges/' + item.id, item.companyId, {
      dedupeKey: `challenge-invite:${item.id}`,
      email: { subject: `You are invited to ${item.title}`, body: `${item.company.displayName} invited you to take part in ${item.title}. Open ${process.env.BUILDER_APP_URL ?? ''}/user/challenges/${item.id} to respond.` },
    }));
    res.status(201).json(ok({ invited: created.count }));
  });
  router.get('/challenges/:challengeId/invites', requireAuth, async (req,res) => {
    const item = await challenge(req,true);
    const rows = await prisma.challengeInvite.findMany({ where: { challengeId: item.id }, include: { builder: { select: { id:true, displayName:true, email:true } } }, orderBy: { createdAt: 'desc' }, ...pageOptions(req) });
    res.json(page(rows,pagination(req).limit));
  });
  router.get('/challenge-invites', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const rows = await prisma.challengeInvite.findMany({ where: { builderId: req.auth!.userId, status: 'PENDING' }, include: { challenge: { select: { id:true, title:true, status:true, deadline:true, company:{ select:{ displayName:true, slug:true, logoObjectId:true } } } } }, orderBy: { createdAt: 'desc' }, ...pageOptions(req) });
    res.json(page(rows,pagination(req).limit));
  });
  router.post('/challenges/:challengeId/invites/respond', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const item = await challenge(req), input = z.object({ status:z.enum(['ACCEPTED','DECLINED']) }).parse(req.body);
    const invite = await prisma.challengeInvite.findUnique({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } } });
    if (!invite || invite.status !== 'PENDING') throw new NotFoundError('NOT_FOUND');
    const updated = await prisma.$transaction(async tx => {
      const row = await tx.challengeInvite.update({ where: { id: invite.id }, data: { status: input.status, respondedAt: new Date() } });
      if (input.status === 'ACCEPTED' && ['UPCOMING','LIVE'].includes(item.status)) await tx.challengeParticipant.upsert({ where: { challengeId_builderId: { challengeId: item.id, builderId: req.auth!.userId } }, create: { challengeId: item.id, builderId: req.auth!.userId }, update: { status: 'JOINED', withdrawnAt: null } });
      return row;
    });
    res.json(ok(updated));
  });

  router.post('/opportunities/:opportunityId/invite', requireAuth, async (req,res) => {
    const opportunityId = id(req,'opportunityId');
    const input = z.object({ builderId:z.string().guid(), message:z.string().trim().max(1000).optional() }).strict().parse(req.body);
    const opportunity = await prisma.opportunity.findUnique({ where: { id: opportunityId }, include: { company: true } });
    if (!opportunity || opportunity.status !== 'PUBLISHED' || opportunity.company.isSuspended) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    assertCompanyAccess(req.auth!, opportunity.companyId, true);
    if (!await prisma.user.findFirst({ where: { id: input.builderId, ...eligibleBuilder }, select: { id:true } })) throw new NotFoundError('PROFILE_NOT_FOUND');
    const invite = await prisma.opportunityInvite.upsert({
      where: { opportunityId_builderId: { opportunityId, builderId: input.builderId } },
      create: { opportunityId, companyId: opportunity.companyId, builderId: input.builderId, invitedById: req.auth!.userId, message: input.message ?? null },
      update: { status: 'PENDING', message: input.message ?? null, invitedById: req.auth!.userId, respondedAt: null },
    });
    await prisma.$transaction(tx => notify(tx, [input.builderId], 'applications', `${opportunity.company.displayName} invited you to apply`, '/user/applications?invite=' + invite.id, opportunity.companyId, {
      dedupeKey: `opportunity-invite:${invite.id}`,
      email: { subject: `You are invited to apply for ${opportunity.title}`, body: `${opportunity.company.displayName} invited you to apply for ${opportunity.title}. Open ${process.env.BUILDER_APP_URL ?? ''}/opportunities/${opportunity.company.slug}/${opportunity.slug} to apply.` },
    }));
    res.status(201).json(ok(invite));
  });
  router.get('/opportunity-invites', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const status = z.enum(['PENDING','ACCEPTED','DECLINED','REVOKED']).optional().parse(req.query.status);
    const rows = await prisma.opportunityInvite.findMany({
      where: { builderId: req.auth!.userId, ...(status ? { status } : {}) },
      include: { opportunity: { select: { id:true, title:true, slug:true, status:true, company:{ select:{ displayName:true, slug:true, logoObjectId:true } } } } },
      orderBy: { createdAt: 'desc' }, ...pageOptions(req),
    });
    res.json(page(rows,pagination(req).limit));
  });
  router.post('/opportunity-invites/:inviteId/respond', requireAuth, requirePlatformRole('BUILDER'), async (req,res) => {
    const inviteId = id(req,'inviteId'), input = z.object({ status:z.enum(['ACCEPTED','DECLINED']) }).parse(req.body);
    const invite = await prisma.opportunityInvite.findFirst({ where: { id: inviteId, builderId: req.auth!.userId }, include: { opportunity: { select: { title:true, companyId:true } } } });
    if (!invite) throw new NotFoundError('NOT_FOUND');
    const updated = await prisma.opportunityInvite.update({ where: { id: invite.id }, data: { status: input.status, respondedAt: new Date() } });
    if (input.status === 'ACCEPTED') {
      const recipients = await prisma.companyMember.findMany({ where: { companyId: invite.companyId, status: 'ACTIVE', role: { in: ['RECRUITER','ADMIN','OWNER'] } }, select: { userId:true } });
      await prisma.$transaction(tx => notify(tx, recipients.map(m => m.userId), 'applications', `Invitation accepted for ${invite.opportunity.title}`, '/company/applications', invite.companyId, { dedupeKey: `opportunity-invite-accepted:${invite.id}` }));
    }
    res.json(ok(updated));
  });
  router.get('/companies/:companyId/opportunity-invites', requireAuth, requireCompanyRole('VIEWER'), async (req,res) => {
    const companyId = id(req,'companyId');
    const rows = await prisma.opportunityInvite.findMany({ where: { companyId }, include: { builder:{ select:{ id:true, displayName:true, email:true, builderProfile:{ select:{ username:true, headline:true, avatarObjectId:true } } } }, opportunity:{ select:{ id:true, title:true, slug:true } } }, orderBy:{ createdAt:'desc' }, ...pageOptions(req) });
    res.json(page(rows,pagination(req).limit));
  });

  const PRESENCE_WINDOW_MS = 2 * 60_000, MESSAGES_PER_MINUTE = 20;
  /**
   * Records that the user is active; throttled to one write a minute per user.
   * Called fire-and-forget (`void touchPresence(...)`), so it must never reject: a try/catch also
   * covers errors thrown before the query promise exists, which a chained `.catch()` would miss.
   */
  async function touchPresence(userId: string) {
    try {
      await prisma.user.updateMany({ where: { id: userId, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(Date.now() - 60_000) } }] }, data: { lastSeenAt: new Date() } });
    } catch {
      /* Presence is best effort; never fail or crash the request over it. */
    }
  }
  async function withAttachmentUrls<T extends { attachments: { objectId: string }[] }>(message: T) {
    return { ...message, attachments: await Promise.all(message.attachments.map(async a => ({ ...a, url: await files.resolveUrl(a.objectId) }))) };
  }
  async function conversation(req: Request) {
    const item = await prisma.conversation.findUnique({where:{id:id(req,'conversationId')}});
    if (!item || !canReadConversation(req.auth!,item)) throw new NotFoundError('NOT_FOUND');
    return item;
  }
  router.post('/companies/:companyId/conversations', requireAuth, requireCompanyRole('RECRUITER'), async (req,res) => {
    const companyId=id(req,'companyId'), builderId=z.string().guid().parse(body(req).builderId);
    const target=await prisma.user.findFirst({where:{id:builderId,...eligibleBuilder},include:{builderProfile:true}});
    if (!target) throw new NotFoundError('PROFILE_NOT_FOUND');
    if (target.builderProfile?.allowMessages === false) {
      throw new ForbiddenError('FORBIDDEN', { message: 'This builder is not accepting messages.' });
    }
    res.json(ok(await prisma.conversation.upsert({where:{companyId_builderId:{companyId,builderId}},create:{companyId,builderId},update:{}})));
  });
  router.get('/conversations', requireAuth, async (req,res) => {
    const companyId = typeof req.query.companyId === 'string' ? z.string().guid().parse(req.query.companyId) : null;
    if (companyId) assertCompanyAccess(req.auth!,companyId,true);
    else if (req.auth!.platformRole !== 'BUILDER') throw new ForbiddenError('FORBIDDEN');
    const q = z.string().max(100).parse(req.query.q ?? '');
    const source = z.enum(['all','applicants','saved','others','builders','requests']).parse(req.query.source ?? 'all');
    const me = req.auth!.userId;
    void touchPresence(me);
    // Applicants: people who applied to this company (or, for builders, companies they applied to).
    // Saved: conversations the viewer starred. Others: hiring chats that are not with an applicant.
    const applicantFilter = companyId
      ? { builder: { applications: { some: { opportunity: { companyId }, withdrawnAt: null } } } }
      : { company: { opportunities: { some: { applications: { some: { builderId: me, withdrawnAt: null } } } } } };
    // Builder chats: a request sent to me waits under Requests until I answer it, and one I deleted is gone.
    const receivedRequest = { kind: 'DIRECT', acceptedAt: null, declinedAt: null, startedById: { not: me }, messages: { some: {} } } satisfies Prisma.ConversationWhereInput;
    const notInInbox = { kind: 'DIRECT', OR: [{ declinedAt: { not: null } }, { acceptedAt: null, startedById: { not: me } }] } satisfies Prisma.ConversationWhereInput;
    const bySource: Record<typeof source, Prisma.ConversationWhereInput[]> = {
      all: companyId ? [] : [{ NOT: notInInbox }],
      applicants: [applicantFilter],
      saved: [{ stars: { some: { userId: me } } }, ...(companyId ? [] : [{ NOT: notInInbox }])],
      others: [{ kind: 'HIRING' }, { NOT: applicantFilter }],
      builders: [{ kind: 'DIRECT', declinedAt: null, OR: [{ acceptedAt: { not: null } }, { startedById: me }] }],
      requests: [receivedRequest],
    };
    const mine: Prisma.ConversationWhereInput = companyId ? { companyId } : { OR: [{ builderId: me }, { peerId: me }] };
    const person = { displayName: true, id: true, lastSeenAt: true, builderProfile: { select: { headline: true, username: true, avatarObjectId: true } } } as const;
    const rows = await prisma.conversation.findMany({
      where: { AND: [mine, ...bySource[source],
        ...(q ? [{ OR: [
          {builder:{displayName:{contains:q,mode:'insensitive' as const}}},
          {peer:{displayName:{contains:q,mode:'insensitive' as const}}},
          {company:{displayName:{contains:q,mode:'insensitive' as const}}},
        ] }] : []),
      ] },
      include: {
        builder:{select:person},
        peer:{select:person},
        company:{select:{displayName:true,slug:true,logoObjectId:true}},
        messages:{take:1,orderBy:[{createdAt:'desc'},{id:'desc'}],include:{attachments:{select:{id:true}}}},
        reads:{where:{userId:me}},
        stars:{where:{userId:me},select:{userId:true}},
      },
      orderBy:[{updatedAt:'desc'},{id:'desc'}], ...pageOptions(req),
    });
    const recent = new Date(Date.now() - PRESENCE_WINDOW_MS);
    const hiringCompanies = rows.flatMap(r => r.companyId ? [r.companyId] : []);
    const staffOnline = companyId || !hiringCompanies.length ? new Set<string>() : new Set((await prisma.companyMember.findMany({
      where: { companyId: { in: hiringCompanies }, status: 'ACTIVE', role: { in: ['RECRUITER','ADMIN','OWNER'] }, user: { lastSeenAt: { gt: recent } } },
      select: { companyId: true },
    })).map(m => m.companyId));
    const enriched = await Promise.all(rows.map(async ({ stars, builder, peer, company, ...row }) => {
      // In a builder chat the other side is whichever builder is not the viewer.
      const other = row.kind === 'DIRECT' ? (builder.id === me ? peer : builder) : null;
      return {
        ...row,
        builder: {
          displayName: builder.displayName, id: builder.id,
          builderProfile: builder.builderProfile && { headline: builder.builderProfile.headline, username: builder.builderProfile.username },
          avatarUrl: builder.builderProfile?.avatarObjectId ? await files.resolveUrl(builder.builderProfile.avatarObjectId) : null,
        },
        // Hiring chats show the company's logo in the builder's inbox.
        company: company && { displayName: company.displayName, slug: company.slug, logoUrl: company.logoObjectId ? await files.resolveUrl(company.logoObjectId) : null },
        peer: other && {
          id: other.id, displayName: other.displayName, username: other.builderProfile?.username ?? null, headline: other.builderProfile?.headline ?? null,
          avatarUrl: other.builderProfile?.avatarObjectId ? await files.resolveUrl(other.builderProfile.avatarObjectId) : null,
        },
        request: requestState(row, me),
        starred: stars.length > 0,
        online: other ? Boolean(other.lastSeenAt && other.lastSeenAt > recent) : companyId ? Boolean(builder.lastSeenAt && builder.lastSeenAt > recent) : staffOnline.has(row.companyId!),
        unread: await prisma.conversationMessage.count({
          where: { conversationId:row.id, senderId:{not:req.auth!.userId}, createdAt:{gt:row.reads[0]?.readAt ?? new Date(0)} },
        }),
      };
    }));
    const body = page(enriched,pagination(req).limit);
    if (companyId) return res.json(body);
    const requests = await prisma.conversation.count({ where: { AND: [mine, receivedRequest] } });
    res.json({ ...body, meta: { ...body.meta, requests } });
  });
  router.get('/conversations/:conversationId/messages', requireAuth, async (req,res) => {
    const item=await conversation(req);
    void touchPresence(req.auth!.userId);
    const rows=await prisma.conversationMessage.findMany({where:{conversationId:item.id},include:{attachments:true},orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)});
    res.json(page(await Promise.all(rows.map(withAttachmentUrls)),pagination(req).limit));
  });
  router.post('/conversations/:conversationId/messages', requireAuth, validate({body:messageBody}), async (req,res) => {
    const item=await conversation(req), { attachmentObjectIds, ...input }=messageBody.parse(req.body), senderId=req.auth!.userId;
    const result=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${item.id} FOR UPDATE`;
      const existing=await tx.conversationMessage.findUnique({where:{conversationId_senderId_clientMessageId:{conversationId:item.id,senderId,clientMessageId:input.clientMessageId}},include:{attachments:true}});
      if(existing)return existing;
      // Per-sender limit across all conversations; a retry of an already stored message is exempt (handled above).
      if(await tx.conversationMessage.count({where:{senderId,createdAt:{gt:new Date(Date.now()-60_000)}}})>=MESSAGES_PER_MINUTE)throw new RateLimitError('RATE_LIMITED');
      // Builder chats start as a request; read the row again now that it is locked.
      const direct=item.kind==='DIRECT'?await beforeDirectMessage(tx,await tx.conversation.findUniqueOrThrow({where:{id:item.id}}),senderId):null;
      const objects=attachmentObjectIds.length?await tx.storageObject.findMany({where:{id:{in:attachmentObjectIds},purpose:'MESSAGE_ATTACHMENT',status:'READY',uploadedById:senderId,key:{startsWith:`conversations/${item.id}/attachments/`}}}):[];
      if(objects.length!==attachmentObjectIds.length||(objects.length&&await tx.messageAttachment.count({where:{objectId:{in:attachmentObjectIds}}})>0))throw new ValidationError('VALIDATION_FAILED',{message:'An attachment is missing, still uploading, or already used.'});
      const last=await tx.conversationMessage.findFirst({where:{conversationId:item.id},orderBy:{createdAt:'desc'},select:{createdAt:true}});
      const createdAt=new Date(Math.max(Date.now(),(last?.createdAt.getTime()??0)+1));
      const message=await tx.conversationMessage.create({data:{...input,conversationId:item.id,senderId,createdAt,attachments:{create:objects.map(o=>({objectId:o.id,filename:o.originalName,mimeType:o.mimeType,sizeBytes:o.sizeBytes}))}},include:{attachments:true}});
      await tx.conversation.update({where:{id:item.id},data:{updatedAt:message.createdAt}});
      if(direct){
        const name=await displayNameOf(tx,senderId);
        await notify(tx,[otherSide(item,senderId)],'messages',direct.isRequest?`${name} wants to message you`:`New message from ${name}`,(direct.isRequest?'/user/messages?source=requests&conversation=':'/user/messages?conversation=')+item.id,null);
      }else{
        const users=senderId===item.builderId?(await tx.companyMember.findMany({where:{companyId:item.companyId!,status:'ACTIVE',role:{in:['RECRUITER','ADMIN','OWNER']}},select:{userId:true}})).map(m=>m.userId):[item.builderId];
        await notify(tx,users,'messages','New hiring message',senderId===item.builderId?'/company/messages?conversation='+item.id:'/user/messages?conversation='+item.id,senderId===item.builderId?item.companyId:null);
      }
      return message;
    }); res.status(201).json(ok(await withAttachmentUrls(result)));
  });
  router.post('/conversations/:conversationId/attachments/upload-url', requireAuth, validate({body:attachmentUploadBody}), async (req,res) => {
    const item=await conversation(req), input=attachmentUploadBody.parse(req.body);
    res.json(ok(await files.createUpload({ ...input, purpose:'MESSAGE_ATTACHMENT', entityId:item.id, uploadedById:req.auth!.userId })));
  });
  router.post('/conversations/:conversationId/attachments/:objectId/complete', requireAuth, async (req,res) => {
    const item=await conversation(req), objectId=id(req,'objectId');
    const object=await prisma.storageObject.findUnique({where:{id:objectId}});
    if(!object||object.purpose!=='MESSAGE_ATTACHMENT'||object.uploadedById!==req.auth!.userId||!object.key.startsWith(`conversations/${item.id}/attachments/`))throw new NotFoundError('NOT_FOUND');
    await files.completeUpload(objectId,req.auth!);
    res.json(ok({objectId,filename:object.originalName,mimeType:object.mimeType,sizeBytes:object.sizeBytes}));
  });
  router.put('/conversations/:conversationId/star', requireAuth, async (req,res) => {
    const item=await conversation(req), userId=req.auth!.userId;
    await prisma.conversationStar.upsert({where:{conversationId_userId:{conversationId:item.id,userId}},create:{conversationId:item.id,userId,source:req.auth!.platformRole==='BUILDER'?'BUILDER':'COMPANY'},update:{}});
    res.json(ok({starred:true}));
  });
  router.delete('/conversations/:conversationId/star', requireAuth, async (req,res) => {
    const item=await conversation(req);
    await prisma.conversationStar.deleteMany({where:{conversationId:item.id,userId:req.auth!.userId}});
    res.json(ok({starred:false}));
  });
  router.post('/conversations/:conversationId/read', requireAuth, async (req,res) => {
    const item=await conversation(req), messageId=z.string().guid().parse(body(req).messageId);
    const message=await prisma.conversationMessage.findFirst({where:{id:messageId,conversationId:item.id}});
    if(!message)throw new NotFoundError('NOT_FOUND');
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${item.id} FOR UPDATE`;
      const current = await tx.conversationRead.findUnique({where:{conversationId_userId:{conversationId:item.id,userId:req.auth!.userId}}});
      if (!current || current.readAt < message.createdAt) await tx.conversationRead.upsert({where:{conversationId_userId:{conversationId:item.id,userId:req.auth!.userId}},create:{conversationId:item.id,userId:req.auth!.userId,readAt:message.createdAt},update:{readAt:message.createdAt}});
    });
    res.json(ok({read:true}));
  });
  /**
   * Builders have no company memberships, yet stage and challenge notifications are stamped with the
   * company they come from. Only company users are therefore limited to their own companies' rows.
   */
  const notificationScope = (auth: NonNullable<Request['auth']>): Prisma.WorkspaceNotificationWhereInput =>
    auth.platformRole === 'BUILDER'
      ? { userId: auth.userId }
      : { userId: auth.userId, OR: [{ companyId: null }, { companyId: { in: auth.memberships.map(m => m.companyId) } }] };
  router.get('/notifications', requireAuth, async (req,res) => {
    const where=notificationScope(req.auth!);
    const [rows,unread]=await Promise.all([prisma.workspaceNotification.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],...pageOptions(req)}),prisma.workspaceNotification.count({where:{...where,readAt:null}})]);
    res.json({...page(rows,pagination(req).limit),unread});
  });
  router.post('/notifications/read-all', requireAuth, async (req,res) => {
    const result = await prisma.workspaceNotification.updateMany({ where: { ...notificationScope(req.auth!), readAt: null }, data: { readAt: new Date() } });
    res.json(ok({ updated: result.count }));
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
  if(challenge && ((isChallengePublic(challenge.status)&&challenge.visibility==='PUBLIC'&&!challenge.company.isSuspended)||(actor&&hasCompanyRole(actor,challenge.companyId,'VIEWER'))))return true;
  if(actor){
    const message=await prisma.messageAttachment.findUnique({where:{objectId},select:{message:{select:{conversation:{select:{builderId:true,companyId:true,peerId:true}}}}}});
    if(message&&canReadConversation(actor,message.message.conversation))return true;
    const attachments=await prisma.applicationProof.findMany({where:{evidenceObjectIds:{has:objectId}},select:{application:{select:{builderId:true,opportunity:{select:{companyId:true}}}}}});
    if(attachments.some(a=>a.application.builderId===actor.userId||hasCompanyRole(actor,a.application.opportunity.companyId,'VIEWER')))return true;
    const submissions=await prisma.challengeSubmission.findMany({where:{evidenceObjectIds:{has:objectId}},select:{builderId:true,challenge:{select:{companyId:true}}}});
    if(submissions.some(s=>s.builderId===actor.userId||hasCompanyRole(actor,s.challenge.companyId,'RECRUITER')))return true;
  }
  return false;
}
