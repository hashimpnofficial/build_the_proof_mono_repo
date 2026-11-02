import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma.js';
import { ok, okList } from '@/lib/response.js';
import { NotFoundError, ForbiddenError, ValidationError } from '@/lib/errors.js';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import type { MediaResolver } from '@/lib/media.js';
import { saveProof, unsaveProof } from '@/modules/proof/proof-public.service.js';

const kind=z.enum(['proof','opportunity','challenge']);
const params=z.object({type:kind,id:z.string().uuid()});
const query=z.object({type:kind.optional(),q:z.string().trim().max(100).optional(),limit:z.coerce.number().int().min(1).max(100).default(20),cursor:z.string().max(500).optional()}).strict();
const company={isSuspended:false};
const proofVisibility={visibility:'PUBLIC' as const,status:{in:['PUBLISHED','FEATURED'] as ('PUBLISHED'|'FEATURED')[]},archivedAt:null,owner:{status:'ACTIVE' as const,builderProfile:{visibility:'PUBLIC' as const}}};
type Item={type:z.infer<typeof kind>;id:string;title:string;description:string|null;author:string;href:string;imageUrl:string|null;savedAt:string;skills:string[];status:string};
export function createBookmarkRoutes(resolve:MediaResolver){
 const router=Router();router.use('/bookmarks',requireAuth,requirePlatformRole('BUILDER'));
 router.get('/bookmarks',validate({query}),async(req,res)=>{
  const input=query.parse(req.query),userId=req.auth!.userId;
  let cursor:{date:string;type:z.infer<typeof kind>;id:string}|undefined;
  if(input.cursor){try{cursor=z.object({date:z.string().datetime(),type:kind,id:z.string().uuid()}).parse(JSON.parse(Buffer.from(input.cursor,'base64url').toString()));}catch{throw new ValidationError('INVALID_CURSOR');}}
  const seek=(type:z.infer<typeof kind>,field:string)=>cursor?{OR:[{createdAt:{lt:new Date(cursor.date)}},...(type<cursor.type?[{createdAt:new Date(cursor.date)}]:type===cursor.type?[{createdAt:new Date(cursor.date),[field]:{lt:cursor.id}}]:[])]}:{};
  const title=input.q?{contains:input.q,mode:'insensitive' as const}:undefined;
  const rows:Item[]=[];
  if(!input.type||input.type==='proof'){
   const saves=await prisma.proofSave.findMany({where:{userId,...seek('proof','proofId'),proof:{...proofVisibility,...(title?{title}:{} )}},include:{proof:{include:{owner:true,files:true,skills:{include:{skill:true}}}}},orderBy:[{createdAt:'desc'},{proofId:'desc'}],take:input.limit+1});
   for(const s of saves){const p=s.proof;rows.push({type:'proof',id:p.id,title:p.title,description:p.summary,author:p.owner.displayName,href:'/proofs/'+p.slug,imageUrl:p.files.find(f=>f.objectId)?.objectId?await resolve(p.files.find(f=>f.objectId)!.objectId!):null,savedAt:s.createdAt.toISOString(),skills:p.skills.map(s=>s.skill.name),status:p.status});}
  }
  if(!input.type||input.type==='opportunity'){
   const saves=await prisma.opportunitySave.findMany({where:{userId,...seek('opportunity','opportunityId'),opportunity:{status:'PUBLISHED',company,...(title?{title}:{})}},include:{opportunity:{include:{company:true,skills:{include:{skill:true}}}}},orderBy:[{createdAt:'desc'},{opportunityId:'desc'}],take:input.limit+1});
   for(const s of saves){const p=s.opportunity;rows.push({type:'opportunity',id:p.id,title:p.title,description:p.description,author:p.company.displayName,href:'/opportunities/'+p.company.slug+'/'+p.slug,imageUrl:p.company.logoObjectId?await resolve(p.company.logoObjectId):null,savedAt:s.createdAt.toISOString(),skills:p.skills.map(s=>s.skill.name),status:p.status});}
  }
  if(!input.type||input.type==='challenge'){
   const saves=await prisma.challengeSave.findMany({where:{userId,...seek('challenge','challengeId'),challenge:{status:{in:['UPCOMING','LIVE','SUBMISSIONS_CLOSED','JUDGING','RESULTS_ANNOUNCED','COMPLETED']},company,...(title?{title}:{})}},include:{challenge:{include:{company:true}}},orderBy:[{createdAt:'desc'},{challengeId:'desc'}],take:input.limit+1});
   for(const s of saves){const p=s.challenge;rows.push({type:'challenge',id:p.id,title:p.title,description:null,author:p.company.displayName,href:'/challenges/'+p.id,imageUrl:p.company.logoObjectId?await resolve(p.company.logoObjectId):null,savedAt:s.createdAt.toISOString(),skills:[],status:p.status});}
  }
  rows.sort((a,b)=>b.savedAt.localeCompare(a.savedAt)||b.type.localeCompare(a.type)||b.id.localeCompare(a.id));
  const hasMore=rows.length>input.limit,items=rows.slice(0,input.limit),last=items.at(-1);
  res.json(okList(items,{hasMore,nextCursor:hasMore&&last?Buffer.from(JSON.stringify({date:last.savedAt,type:last.type,id:last.id})).toString('base64url'):null}));
 });
 router.put('/bookmarks/:type/:id',validate({params}),async(req,res)=>{
  const {type,id}=params.parse(req.params),userId=req.auth!.userId;
  if(type==='proof')await saveProof(req.auth!,id);
  else if(type==='opportunity'){
   if(!await prisma.opportunity.findFirst({where:{id,status:'PUBLISHED',company}}))throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
   await prisma.opportunitySave.createMany({data:{userId,opportunityId:id},skipDuplicates:true});
  }else{
   if(!await prisma.companyChallenge.findFirst({where:{id,status:{in:['UPCOMING','LIVE','SUBMISSIONS_CLOSED','JUDGING','RESULTS_ANNOUNCED','COMPLETED']},company}}))throw new NotFoundError('NOT_FOUND');
   await prisma.challengeSave.createMany({data:{userId,challengeId:id},skipDuplicates:true});
  }
  res.json(ok({saved:true}));
 });
 router.delete('/bookmarks/:type/:id',validate({params}),async(req,res)=>{
  const {type,id}=params.parse(req.params),userId=req.auth!.userId;
  if(!userId)throw new ForbiddenError('UNAUTHENTICATED');
  if(type==='proof')await unsaveProof(req.auth!,id);
  else if(type==='opportunity')await prisma.opportunitySave.deleteMany({where:{userId,opportunityId:id}});
  else await prisma.challengeSave.deleteMany({where:{userId,challengeId:id}});
  res.json(ok({saved:false}));
 });return router;
}
