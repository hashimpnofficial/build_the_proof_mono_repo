import 'express-async-errors';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '../fixtures/test-db.js';
import type { Actor } from '@/types/actor.js';
let db:TestDatabase,workspace:typeof import('@/modules/workspace/workspace.routes.js'),avatar:typeof import('@/modules/builder-profile/builder-avatar.routes.js');
const companyId=randomUUID(),otherCompanyId=randomUUID(),ownerId=randomUUID(),builderId=randomUUID(),privateId=randomUUID();
const owner:Actor={userId:ownerId,platformRole:'COMPANY_USER',memberships:[{companyId,role:'OWNER'}]},builder:Actor={userId:builderId,platformRole:'BUILDER',memberships:[]};
const files={resolveUrl:async(id:string)=>'https://media.test/'+id+'.png',resolveUrlFromObject:async(o:{id:string})=>'https://media.test/'+o.id+'.png',createUpload:async(input:unknown)=>input,completeUpload:async()=>({})};
function app(actor:Actor){const app=express();app.use(express.json());app.use((req,_res,next)=>{req.auth=actor;next();});app.use('/builder-profile/avatar',avatar.createBuilderAvatarRoutes(files as never));app.use(workspace.createWorkspaceRoutes(files as never));app.use(((error:{status?:number;code?:string},_req:express.Request,res:express.Response,_next:express.NextFunction)=>res.status(error.status??500).json({error:error.code})) as express.ErrorRequestHandler);return app;}
beforeAll(async()=>{db=await startTestDatabase();process.env.DATABASE_URL=db.databaseUrl;workspace=await import('@/modules/workspace/workspace.routes.js');avatar=await import('@/modules/builder-profile/builder-avatar.routes.js');await db.prisma.user.createMany({data:[{id:ownerId,email:'portfolio-owner@test.local',displayName:'Owner',role:'COMPANY_USER'},{id:builderId,email:'portfolio-builder@test.local',displayName:'Builder',role:'BUILDER'},{id:privateId,email:'portfolio-private@test.local',displayName:'Private',role:'BUILDER'}]});await db.prisma.company.createMany({data:[{id:companyId,slug:'portfolio-company',legalName:'Company',displayName:'Company'},{id:otherCompanyId,slug:'other-portfolio-company',legalName:'Other',displayName:'Other'}]});await db.prisma.builderProfile.createMany({data:[{userId:builderId,username:'portfolio-builder',visibility:'COMPANY_ONLY',showEmail:false},{userId:privateId,username:'private-builder',visibility:'PRIVATE'}]});for(let n=0;n<25;n++)await db.prisma.proof.create({data:{ownerId:builderId,slug:'portfolio-proof-'+n,title:'Portfolio '+n,summary:'Summary',description:'Description',visibility:'PUBLIC',status:n===0?'FEATURED':'PUBLISHED',publishedAt:new Date(2026,0,1,n)}});});
afterAll(async()=>{const {prisma}=await import('@/lib/prisma.js');await prisma.$disconnect();if(db)await stopTestDatabase(db);});
it('returns real counts and paginates company-only portfolios beyond twenty proofs without duplicates',async()=>{const base='/companies/'+companyId+'/talent/'+builderId;const profile=await request(app(owner)).get(base+'/profile');expect(profile.status).toBe(200);expect(profile.body.data).toMatchObject({proofCount:25,featuredCount:1,email:null});const first=await request(app(owner)).get(base+'/proofs?limit=20');const second=await request(app(owner)).get(base+'/proofs?limit=20&cursor='+first.body.meta.nextCursor);expect(first.body.data).toHaveLength(20);expect(second.body.data).toHaveLength(5);expect(new Set([...first.body.data,...second.body.data].map(p=>p.id)).size).toBe(25);expect(second.body.meta.hasMore).toBe(false);expect((await request(app(owner)).get(base+'/proofs?featured=true')).body.data).toHaveLength(1);expect((await request(app(owner)).get(base+'/proofs?cursor='+randomUUID())).status).toBe(422);expect((await request(app(owner)).get('/companies/'+otherCompanyId+'/talent/'+builderId+'/profile')).status).toBe(403);expect((await request(app(owner)).get('/companies/'+companyId+'/talent/'+privateId+'/profile')).status).toBe(404);});
it('gives a company the same profile every other viewer gets, and the owner their proofs in the same order',async()=>{
 const [{getPublicProfile},{list}]=await Promise.all([import('@/modules/builder-profile/builder-portfolio.service.js'),import('@/modules/proof/proof.repository.js')]);
 const company=(await request(app(owner)).get('/companies/'+companyId+'/talent/'+builderId+'/profile')).body.data;
 // `id` is the builder's user id here: Save talent, Hire and Message need it.
 const {id:_profileId,...shared}=JSON.parse(JSON.stringify(await getPublicProfile('portfolio-builder',owner)));
 expect(company).toMatchObject({...shared,id:builderId,name:'Builder',saved:false});
 const shown=(await request(app(owner)).get('/companies/'+companyId+'/talent/'+builderId+'/proofs?limit=24')).body.data.map((p:{id:string})=>p.id);
 const own=(await list(builderId,{status:['PUBLISHED','FEATURED'],sort:'publishedAt',limit:100})).filter(p=>p.visibility==='PUBLIC'&&!p.archivedAt).map(p=>p.id);
 expect(own.slice(0,24)).toEqual(shown);
});
it('validates challenge cover selection, removal, order, metadata and frozen media',async()=>{const challenge=await db.prisma.companyChallenge.create({data:{companyId,title:'Media challenge',brief:{}}}),image=randomUUID(),document=randomUUID();for(const [id,mimeType] of [[image,'image/png'],[document,'application/pdf']])await db.prisma.storageObject.create({data:{id:id!,purpose:'CHALLENGE_RESOURCE',key:'challenges/'+challenge.id+'/resources/'+id,status:'READY',originalName:id+'.asset',mimeType:mimeType!,sizeBytes:10,uploadedById:ownerId,bucket:'test'}});await db.prisma.companyChallenge.update({where:{id:challenge.id},data:{resourceObjectIds:[image,document]}});const path='/challenges/'+challenge.id+'/media';expect((await request(app(owner)).patch(path).send({resourceObjectIds:[image,document],coverObjectId:document})).status).toBe(422);expect((await request(app(owner)).patch(path).send({resourceObjectIds:[image,image],coverObjectId:image})).status).toBe(422);const selected=await request(app(owner)).patch(path).send({resourceObjectIds:[document,image],coverObjectId:image});expect(selected.status).toBe(200);expect(selected.body.data.coverUrl).toContain(image);expect(selected.body.data.resources[0].mimeType).toBe('application/pdf');expect((await request(app(builder)).patch(path).send({resourceObjectIds:[image],coverObjectId:image})).status).toBe(403);const removed=await request(app(owner)).patch(path).send({resourceObjectIds:[document],coverObjectId:null});expect(removed.status).toBe(200);expect(removed.body.data.coverUrl).toBeNull();await db.prisma.companyChallenge.update({where:{id:challenge.id},data:{status:'LIVE'}});expect((await request(app(owner)).patch(path).send({resourceObjectIds:[document],coverObjectId:null})).status).toBe(409);});
it('restricts avatar mutation to builders and clears the profile reference',async()=>{expect((await request(app(owner)).post('/builder-profile/avatar/upload-url').send({filename:'a.png',mimeType:'image/png',sizeBytes:10})).status).toBe(403);const result=await request(app(builder)).post('/builder-profile/avatar/upload-url').send({filename:'a.png',mimeType:'image/png',sizeBytes:10});expect(result.status).toBe(200);expect(result.body.data).toMatchObject({purpose:'AVATAR',entityId:builderId,uploadedById:builderId});expect((await request(app(builder)).delete('/builder-profile/avatar')).status).toBe(204);});

it('rejects foreign or duplicate evidence orders and preserves captions in shared snapshots',async()=>{
 const {createProofService,getAttachableProof}=await import('@/modules/proof/proof.service.js');
 const service=createProofService({fileService:files as never});
 // getAttachableProof runs the publish checklist (BTP-QA-050): summary 10+, category, skill and evidence.
 const category=await db.prisma.skillCategory.create({data:{slug:'ordered-media-category',name:'Ordered media category',colorToken:'blue'}});
 const proof=await db.prisma.proof.create({data:{ownerId:builderId,slug:'ordered-media',title:'Ordered media',summary:'Summary of the ordered media work',description:'Description of the problem, the approach and the measured results of the work.',skillCategoryId:category.id,skills:{create:[{skill:{create:{slug:'ordered-media-skill',name:'Ordered media skill',category:{connect:{id:category.id}}}}}]}}});
 const first=await db.prisma.proofFile.create({data:{proofId:proof.id,kind:'LINK',url:'https://example.test/one.png',label:'First',sortOrder:0}});
 const second=await db.prisma.proofFile.create({data:{proofId:proof.id,kind:'LINK',url:'https://example.test/two.png',label:'Second',sortOrder:1}});
 await expect(service.reorderEvidence(builder,proof.id,[first.id,first.id])).rejects.toMatchObject({status:422});
 await expect(service.reorderEvidence(builder,proof.id,[first.id,randomUUID()])).rejects.toMatchObject({status:422});
 await service.reorderEvidence(builder,proof.id,[second.id,first.id]);
 await service.updateEvidence(builder,proof.id,second.id,{label:'Chosen cover',presentation:'IMAGE'});
 await expect(service.updateEvidence(owner,proof.id,second.id,{label:'Unauthorized'})).rejects.toMatchObject({status:404});
 const snapshot=await getAttachableProof(proof.id,builderId);expect(snapshot.snapshot.files[0]).toMatchObject({label:'Chosen cover',presentation:'IMAGE',sortOrder:0});
});

it('serializes concurrent gallery removals without losing either update',async()=>{
 const a=randomUUID(),b=randomUUID();await db.prisma.company.update({where:{id:companyId},data:{galleryObjectIds:[a,b],coverObjectId:a}});
 const path='/companies/'+companyId+'/media';const results=await Promise.all([request(app(owner)).patch(path).send({removeObjectId:a}),request(app(owner)).patch(path).send({removeObjectId:b})]);
 expect(results.map(r=>r.status)).toEqual([200,200]);const company=await db.prisma.company.findUniqueOrThrow({where:{id:companyId}});expect(company.galleryObjectIds).toEqual([]);expect(company.coverObjectId).toBeNull();
});

it('keeps consented private snapshots separate and resolves legacy image metadata only for the receiving company',async()=>{
 const challenge=await db.prisma.companyChallenge.create({data:{companyId,title:'Snapshot media',brief:{}}});
 const proof=await db.prisma.proof.create({data:{ownerId:privateId,slug:'private-snapshot-proof',title:'Private work',summary:'Private snapshot',description:'Current edit',visibility:'PRIVATE'}}),objectId=randomUUID();
 await db.prisma.storageObject.create({data:{id:objectId,purpose:'PROOF_EVIDENCE',key:'proofs/'+proof.id+'/evidence/'+objectId,status:'READY',originalName:'snapshot.png',mimeType:'image/png',sizeBytes:100,uploadedById:privateId,bucket:'test'}});
 const submission=await db.prisma.challengeSubmission.create({data:{challengeId:challenge.id,builderId:privateId,proofId:proof.id,snapshot:{title:'Submitted version',description:'Original story',files:[{kind:'FILE',objectId,label:'Original image',url:null}]},evidenceObjectIds:[objectId]}});
 const path='/companies/'+companyId+'/builders/'+privateId+'/context?challengeId='+challenge.id+'&submissionId='+submission.id;
 const result=await request(app(owner)).get(path);expect(result.status).toBe(200);expect(result.body.data.proofs[0]).toMatchObject({description:'Original story',thumbnailUrl:'https://media.test/'+objectId+'.png',files:[{label:'Original image',mimeType:'image/png',filename:'snapshot.png'}]});
 expect((await request(app(owner)).get('/companies/'+companyId+'/talent/'+privateId+'/profile')).status).toBe(404);
 expect((await request(app({...owner,memberships:[{companyId,role:'VIEWER'}]})).get(path)).status).toBe(404);
 expect((await request(app({...owner,memberships:[{companyId:otherCompanyId,role:'OWNER'}]})).get(path.replace(companyId,otherCompanyId))).status).toBe(404);
});

