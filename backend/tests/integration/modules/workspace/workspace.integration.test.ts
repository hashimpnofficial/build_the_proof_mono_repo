import 'express-async-errors';
import express,{type ErrorRequestHandler} from 'express';
import request from 'supertest';
import {afterAll,beforeAll,describe,it,expect,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {startTestDatabase,stopTestDatabase,type TestDatabase} from '../../../fixtures/test-db.js';
import type {Actor} from '@/types/actor.js';
let db:TestDatabase;
let routes:typeof import('@/modules/workspace/workspace.routes.js');
const companyId=randomUUID(),builderId=randomUUID(),recruiterId=randomUUID(),proofId=randomUUID(),otherCompanyId=randomUUID();
const recruiter:Actor={userId:recruiterId,platformRole:'COMPANY_USER',memberships:[{companyId,role:'RECRUITER'}]};
const builder:Actor={userId:builderId,platformRole:'BUILDER',memberships:[]};
const files={resolveUrl:vi.fn(async()=>null),resolveUrlFromObject:vi.fn(async()=>null)};
function app(actor:Actor){const server=express();server.use(express.json());server.use((req,_res,next)=>{req.auth=actor;next();});server.use(routes.createWorkspaceRoutes(files as unknown as Parameters<typeof routes.createWorkspaceRoutes>[0]));const errors:ErrorRequestHandler=(e,_req,res,_next)=>{res.status(e.status??500).json({error:e.code??e.message});};server.use(errors);return server;}
beforeAll(async()=>{
 db=await startTestDatabase();process.env.DATABASE_URL=db.databaseUrl;
 routes=await import('@/modules/workspace/workspace.routes.js');
 await db.prisma.user.createMany({data:[{id:recruiterId,email:'recruiter@workspace.test',displayName:'Recruiter',role:'COMPANY_USER'},{id:builderId,email:'builder@workspace.test',displayName:'Builder',role:'BUILDER'}]});
 await db.prisma.company.createMany({data:[{id:companyId,slug:'workspace-company',legalName:'Workspace Company',displayName:'Workspace Company',},{id:otherCompanyId,slug:'another-company',legalName:'Another Company',displayName:'Another Company'}]});
 await db.prisma.companyMember.create({data:{companyId,userId:recruiterId,role:'RECRUITER',status:'ACTIVE'}});
 await db.prisma.builderProfile.create({data:{userId:builderId,username:'workspace-builder',visibility:'COMPANY_ONLY'}});
 const category=await db.prisma.skillCategory.create({data:{slug:'workspace-category',name:'Workspace category',colorToken:'blue'}});
 // Attached proofs must pass the publish checklist (BTP-QA-050): a summary, a skill and evidence.
 await db.prisma.proof.create({data:{id:proofId,ownerId:builderId,slug:'workspace-proof',title:'Verified work',summary:'My verified work',description:'Real proof details: the problem, the approach taken and the measured results.',skillCategoryId:category.id,tools:[],status:'PUBLISHED',publishedAt:new Date(),contentBlocks:[{type:'text',value:'Shipped the work and recorded the outcome.'}],skills:{create:[{skill:{create:{slug:'workspace-skill',name:'Workspace skill',category:{connect:{id:category.id}}}}}]}}});
},120000);
afterAll(async()=>{if(routes){const {prisma}=await import('@/lib/prisma.js');await prisma.$disconnect();}if(db)await stopTestDatabase(db);});
describe('workspace on PostgreSQL after migration',()=>{
 it('keeps saved talent scoped and redacts newly private profiles',async()=>{
  expect((await request(app(recruiter)).put('/companies/'+companyId+'/saved-talent/'+builderId)).status).toBe(200);
  const visible=await request(app(recruiter)).get('/companies/'+companyId+'/talent?saved=true');expect(visible.status).toBe(200);expect(visible.body.data[0].name).toBe('Builder');expect(Number.isNaN(Date.parse(visible.body.data[0].savedAt))).toBe(false);
  expect((await request(app(recruiter)).get('/companies/'+otherCompanyId+'/talent?saved=true')).status).toBe(403);
  await db.prisma.builderProfile.update({where:{userId:builderId},data:{visibility:'PRIVATE'}});
  const hidden=await request(app(recruiter)).get('/companies/'+companyId+'/talent?saved=true');expect(hidden.body.data[0]).toMatchObject({name:'Unavailable profile',username:'',proofs:[],unavailable:true});
  expect((await request(app(recruiter)).get('/companies/'+companyId+'/talent/'+builderId)).status).toBe(404);
  await db.prisma.builderProfile.update({where:{userId:builderId},data:{visibility:'COMPANY_ONLY'}});
 });
 it('deduplicates concurrent sends and allows candidate replies',async()=>{
  const create=await request(app(recruiter)).post('/companies/'+companyId+'/conversations').send({builderId});expect(create.status).toBe(200);const id=create.body.data.id;
  const input={text:'Tell us about your work.',clientMessageId:randomUUID()};
  const [first,retry]=await Promise.all([request(app(recruiter)).post('/conversations/'+id+'/messages').send(input),request(app(recruiter)).post('/conversations/'+id+'/messages').send(input)]);
  expect(first.status).toBe(201);expect(retry.status).toBe(201);expect(first.body.data.id).toBe(retry.body.data.id);expect(await db.prisma.conversationMessage.count({where:{conversationId:id}})).toBe(1);
  expect(await db.prisma.workspaceNotification.count({where:{userId:builderId}})).toBe(1);
  const reply=await request(app(builder)).post('/conversations/'+id+'/messages').send({text:'Happy to share.',clientMessageId:randomUUID()});expect(reply.status).toBe(201);
  const read=await request(app(recruiter)).post('/conversations/'+id+'/read').send({messageId:reply.body.data.id});expect(read.status).toBe(200);
  const list=await request(app(recruiter)).get('/conversations?companyId='+companyId);expect(list.status).toBe(200);expect(list.body.data[0].unread).toBe(0);
 });
 it('publishes a brief, snapshots a consenting submission, freezes edits and records a winner',async()=>{
  const brief={title:'Build a commerce dashboard',deadline:new Date(Date.now()+86400000).toISOString(),brief:{objective:'Design a usable commerce dashboard for a small business.',skills:['React'],deliverables:'Working application and explanation.',criteria:['Usability','Correctness']}};
  const create=await request(app(recruiter)).post('/companies/'+companyId+'/challenges').send(brief);expect(create.status).toBe(201);const id=create.body.data.id;
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'publish'})).status).toBe(200);
  const submission=await request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true,note:'Here is my solution.'});expect(submission.status).toBe(200);expect(submission.body.data.snapshot.title).toBe('Verified work');
  expect((await request(app(recruiter)).patch('/challenges/'+id).send(brief)).status).toBe(409);
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'close'})).status).toBe(200);
  expect((await request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true})).status).toBe(409);
  expect((await request(app(recruiter)).put('/challenges/'+id+'/winners').send({winners:[{submissionId:submission.body.data.id,rank:1}]})).status).toBe(200);
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'announce'})).status).toBe(200);
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'complete'})).status).toBe(200);
  expect((await db.prisma.challengeSubmission.findUniqueOrThrow({where:{id:submission.body.data.id}})).winnerRank).toBe(1);
 });
});

describe('talent search and pagination',()=>{
 it('matches public titles and skills once per proof, excludes private matches, and validates cursors',async()=>{
  const {talentPage}=await import('@/modules/workspace/talent.repository.js');
  const category=await db.prisma.skillCategory.findUniqueOrThrow({where:{slug:'workspace-category'}});
  const skills=await Promise.all(['one','two'].map(s=>db.prisma.skill.create({data:{slug:'talent-query-'+s,name:'Queryneedle '+s,categoryId:category.id}})));
  const ids=[randomUUID(),randomUUID(),randomUUID()];
  for(const [index,userId] of ids.entries()){
   await db.prisma.user.create({data:{id:userId,email:userId+'@talent.test',displayName:'Candidate',role:'BUILDER',builderProfile:{create:{username:'talent-'+index,visibility:'PUBLIC'}}}});
   await db.prisma.proof.create({data:{ownerId:userId,slug:'talent-'+index,title:index===0?'Queryneedle project':'Other project',summary:'Example',description:'Example proof',status:'PUBLISHED',visibility:index===2?'PRIVATE':'PUBLIC',publishedAt:new Date(2026,0,index+1),skills:{create:skills.map(s=>({skillId:s.id}))}}});
  }
  const query={q:'Queryneedle',skill:'',category:'',role:'',location:'',minYears:0,sort:'publishedAt' as const,saved:'false' as const,limit:1};
  const first=await talentPage(companyId,query);
  expect(first).toMatchObject({total:2,hasMore:true,rows:[{id:ids[1],proofCount:1}]});
  const second=await talentPage(companyId,{...query,cursor:first.rows[0]!.id});
  expect(second).toMatchObject({total:2,hasMore:false,rows:[{id:ids[0],proofCount:1}]});
  await expect(talentPage(companyId,{...query,cursor:ids[2]})).rejects.toMatchObject({code:'INVALID_CURSOR'});
  const title=await talentPage(companyId,{...query,q:'Queryneedle project'});
  expect(title.rows.map(r=>r.id)).toEqual([ids[0]]);
 });
});

describe('production publication and consent contracts',()=>{
 it('saves partial drafts and rejects incomplete publication',async()=>{
  const {createProofService}=await import('@/modules/proof/proof.service.js');
  const {createProofBody}=await import('@/modules/proof/proof.schema.js');
  const service=createProofService({fileService:files as unknown as Parameters<typeof createProofService>[0]['fileService']});
  const draft=await service.createProof(builder,createProofBody.parse({approach:'Interviews',visibility:'PRIVATE'}));
  expect(draft).toMatchObject({title:'',summary:'',description:'',approach:'Interviews',visibility:'PRIVATE',status:'DRAFT',skillCategoryId:null});
  await expect(service.submitProof(builder,draft.id)).rejects.toMatchObject({code:'PROOF_INCOMPLETE'});
  expect((await db.prisma.proof.findUniqueOrThrow({where:{id:draft.id}})).status).toBe('DRAFT');
 });
 it('snapshots private work only with consent and scopes evidence to its recipient',async()=>{
  const service=await import('@/modules/application/application.service.js');
  const objectId=randomUUID();
  await db.prisma.storageObject.create({data:{id:objectId,key:'proof/'+proofId+'/'+objectId,bucket:'test',purpose:'PROOF_EVIDENCE',status:'READY',originalName:'private.pdf',mimeType:'application/pdf',sizeBytes:10,uploadedById:builderId}});
  await db.prisma.proofFile.create({data:{proofId,objectId,kind:'FILE',label:'Private evidence',sortOrder:0}});
  await db.prisma.proof.update({where:{id:proofId},data:{visibility:'PRIVATE',approach:'Original approach'}});
  const opportunity=await db.prisma.opportunity.create({data:{companyId,slug:'snapshot-job',title:'Engineer',type:'FULL_TIME',workMode:'REMOTE',experienceLevel:'MID',status:'PUBLISHED',publishedAt:new Date()}});
  await expect(service.createApplication(builder,opportunity.id,{proofIds:[proofId]})).rejects.toMatchObject({code:'PROOF_NOT_ATTACHABLE'});
  const application=await service.createApplication(builder,opportunity.id,{proofIds:[proofId],shareConsent:true});
  await db.prisma.proof.update({where:{id:proofId},data:{approach:'Changed approach'}});
  const snapshot=await db.prisma.applicationProof.findUniqueOrThrow({where:{applicationId_proofId:{applicationId:application.id,proofId}}});
  expect(snapshot.snapshot).toMatchObject({approach:'Original approach'});expect(snapshot.consentedAt).not.toBeNull();expect(snapshot.evidenceObjectIds).toContain(objectId);
  expect(await routes.workspaceFileVisible(objectId,recruiter)).toBe(true);
  expect(await routes.workspaceFileVisible(objectId,{...recruiter,memberships:[{companyId:otherCompanyId,role:'OWNER'}]})).toBe(false);
  expect(await routes.workspaceFileVisible(objectId,null)).toBe(false);
  await expect(service.createApplication(recruiter,opportunity.id,{})).rejects.toMatchObject({code:'FORBIDDEN'});
 });
 it('hides private proofs and exposes unlisted proofs only by direct slug',async()=>{
  const repo=await import('@/modules/proof/proof-public.repository.js');
  await db.prisma.builderProfile.update({where:{userId:builderId},data:{visibility:'PUBLIC'}});
  expect(await repo.findPublicProofBySlug('workspace-proof')).toBeNull();
  await db.prisma.proof.update({where:{id:proofId},data:{visibility:'UNLISTED'}});
  expect((await repo.findPublicProofBySlug('workspace-proof'))?.id).toBe(proofId);
  const listed=await repo.listPublicProofs({limit:20,sort:'publishedAt'});
  expect(listed.some(p=>p.id===proofId)).toBe(false);
 });
});

describe('contact delivery persistence',()=>{
 it('accepts a valid message only after recording it and queuing mail',async()=>{
  const {createContactRoutes}=await import('@/modules/contact/contact.routes.js');
  const server=express();server.use(express.json());server.use(createContactRoutes('support@workspace.test'));
  const input={name:'Example User',email:'contact@workspace.test',subject:'Product question',message:'Please explain the supported publication flow.'};
  const result=await request(server).post('/contact').send(input);
  expect(result.status).toBe(202);
  expect(await db.prisma.contactSubmission.count({where:{email:input.email}})).toBe(1);
  expect(await db.prisma.emailOutbox.count({where:{recipient:'support@workspace.test',sentAt:null}})).toBe(1);
 });
});

describe('complete proof publication',()=>{
 it('publishes complete owner work, preserves evidence metadata, and rolls back incomplete edits',async()=>{
  const {createProofService}=await import('@/modules/proof/proof.service.js');
  const {createProofBody}=await import('@/modules/proof/proof.schema.js');
  const service=createProofService({fileService:files as unknown as Parameters<typeof createProofService>[0]['fileService']});
  const category=await db.prisma.skillCategory.findUniqueOrThrow({where:{slug:'workspace-category'}});
  const skill=await db.prisma.skill.create({data:{categoryId:category.id,slug:'publication-skill',name:'Publication skill'}});
  const input=createProofBody.parse({title:'Completed checkout project',summary:'An accessible commerce checkout.',description:'Built and tested an accessible checkout with clear validation and recoverable errors.',approach:'Usability interviews',solution:'Accessible checkout',keyOutcomes:'Fewer failed tasks',methods:'User testing',durationText:'Four weeks',skillCategoryId:category.id,skillIds:[skill.id]});
  const draft=await service.createProof(builder,input);
  const evidence=await service.addEvidenceLink(builder,draft.id,'https://example.com/case-study','Case study',{description:'Design rationale and outcomes',presentation:'DOCUMENT'});
  expect(evidence).toMatchObject({description:'Design rationale and outcomes',presentation:'DOCUMENT'});
  const published=await service.submitProof(builder,draft.id);
  expect(published.status).toBe('PUBLISHED');expect(published.publishedAt).not.toBeNull();expect(published.approach).toBe(input.approach);
  await expect(service.updateProof(builder,draft.id,{summary:'',skillIds:[]})).rejects.toMatchObject({code:'PROOF_INCOMPLETE'});
  expect((await db.prisma.proof.findUniqueOrThrow({where:{id:draft.id}})).summary).toBe(input.summary);
  expect((await service.updateProof(builder,draft.id,{title:'',summary:''})).title).toBe('Untitled proof');
  const bare=await service.createProof(builder,createProofBody.parse({skillIds:[skill.id],contentBlocks:[{id:'c-1',type:'text',value:'The work itself'}]}));
  expect(await service.submitProof(builder,bare.id)).toMatchObject({status:'PUBLISHED',title:'Untitled proof',summary:'',skillCategoryId:null});
 });
 it('lists only live, unsuspended companies in the public directory with filters and paging',async()=>{
  await db.prisma.company.update({where:{id:companyId},data:{isCareerPageLive:true,industry:'TECHNOLOGY',careerHeadline:'Build with us'}});
  const live=await request(app(builder)).get('/public/companies');expect(live.status).toBe(200);
  expect(live.body.data.map((c:{slug:string})=>c.slug)).toEqual(['workspace-company']);
  const jobs=await db.prisma.opportunity.count({where:{companyId,status:'PUBLISHED'}}),challenges=await db.prisma.companyChallenge.count({where:{companyId,visibility:'PUBLIC',status:{in:['UPCOMING','LIVE','SUBMISSIONS_CLOSED','JUDGING','RESULTS_ANNOUNCED','COMPLETED']}}});
  expect(live.body.data[0]).toMatchObject({displayName:'Workspace Company',industry:'TECHNOLOGY',summary:'Build with us',openJobs:jobs,openChallenges:challenges,followers:0});
  expect((await request(app(builder)).get('/public/companies?q=WORKSPACE')).body.data).toHaveLength(1);
  expect((await request(app(builder)).get('/public/companies?q=nothing-matches')).body.data).toHaveLength(0);
  expect((await request(app(builder)).get('/public/companies?industry=FINANCE')).body.data).toHaveLength(0);
  expect((await request(app(builder)).get('/public/companies?industry=TECHNOLOGY')).body.data).toHaveLength(1);
  expect((await request(app(builder)).get('/public/companies?industry=NOT_AN_INDUSTRY')).status).toBe(422);
  await db.prisma.company.update({where:{id:otherCompanyId},data:{isCareerPageLive:true}});
  const first=await request(app(builder)).get('/public/companies?limit=1');
  expect(first.body.data.map((c:{slug:string})=>c.slug)).toEqual(['another-company']);expect(first.body.meta.hasMore).toBe(true);
  const second=await request(app(builder)).get('/public/companies?limit=1&cursor='+first.body.meta.nextCursor);
  expect(second.body.data.map((c:{slug:string})=>c.slug)).toEqual(['workspace-company']);expect(second.body.meta.hasMore).toBe(false);
  await db.prisma.company.update({where:{id:otherCompanyId},data:{isSuspended:true}});
  expect((await request(app(builder)).get('/public/companies')).body.data.map((c:{slug:string})=>c.slug)).toEqual(['workspace-company']);
 });
});

describe('notification fan-out',()=>{
 const notices=(userId:string,kind:string)=>db.prisma.workspaceNotification.findMany({where:{userId,kind},orderBy:{createdAt:'asc'}});
 const newApplication=async(slug:string,title:string)=>{
  const opportunity=await db.prisma.opportunity.create({data:{companyId,slug,title,type:'FULL_TIME',workMode:'REMOTE',experienceLevel:'MID',headcount:1,status:'PUBLISHED'}});
  return db.prisma.application.create({data:{opportunityId:opportunity.id,builderId}});
 };
 it('tells the builder when an application moves stage or is rejected, once per move, with an email',async()=>{
  const service=await import('@/modules/application/application.service.js');
  const application=await newApplication('fanout-role','Fanout Engineer');
  const before=(await notices(builderId,'applications')).length;

  await service.updateStage(recruiter,application.id,'SHORTLISTED');
  await service.updateStage(recruiter,application.id,'INTERVIEW');
  let list=(await notices(builderId,'applications')).slice(before);
  expect(list.map(n=>n.title)).toEqual(['Fanout Engineer at Workspace Company: Shortlisted','Fanout Engineer at Workspace Company: Interview']);
  expect(list.every(n=>n.href==='/user/applications/'+application.id&&n.companyId===companyId&&n.readAt===null)).toBe(true);

  const current=await db.prisma.application.findUniqueOrThrow({where:{id:application.id}});
  await service.rejectApplication(recruiter,application.id,{reason:'The role was filled by another candidate.',candidateMessage:'Thank you for your time.',expectedUpdatedAt:current.updatedAt.toISOString()});
  list=(await notices(builderId,'applications')).slice(before);
  expect(list.at(-1)?.title).toBe('Fanout Engineer at Workspace Company: Not selected');
  const mail=await db.prisma.emailOutbox.findFirst({where:{recipient:'builder@workspace.test',subject:'Your application update: Not selected'}});
  expect(mail?.body).toContain('Thank you for your time.');
  expect(mail?.body).not.toContain('filled by another candidate');
 });
 it('does not notify when a stage move is refused or the builder turned application alerts off',async()=>{
  const service=await import('@/modules/application/application.service.js');
  const application=await newApplication('fanout-role-two','Quiet Engineer');
  const before=(await notices(builderId,'applications')).length;
  await expect(service.updateStage(recruiter,application.id,'HIRED')).rejects.toBeDefined();
  expect((await notices(builderId,'applications')).length).toBe(before);

  await db.prisma.user.update({where:{id:builderId},data:{notificationPreferences:{applications:false}}});
  await service.updateStage(recruiter,application.id,'UNDER_REVIEW');
  expect((await notices(builderId,'applications')).length).toBe(before);
  await db.prisma.user.update({where:{id:builderId},data:{notificationPreferences:{}}});
 });
 it('keeps an unsent submission as a private draft that is restored, then cleared on submit',async()=>{
  const brief={title:'Draft challenge brief',deadline:new Date(Date.now()+86400000).toISOString(),brief:{objective:'Design a usable dashboard for a small business.',skills:['React'],deliverables:'Working application and explanation.',criteria:['Usability']}};
  const id=(await request(app(recruiter)).post('/companies/'+companyId+'/challenges').send(brief)).body.data.id as string;
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'publish'})).status).toBe(200);
  const draft=()=>request(app(builder)).put('/challenges/'+id+'/draft').send({proofId,note:'Half-written note.',checked:[0]});
  expect((await draft()).status).toBe(409);
  expect((await request(app(builder)).post('/challenges/'+id+'/join')).status).toBe(200);
  expect((await draft()).status).toBe(200);
  expect((await request(app(builder)).get('/challenges/'+id)).body.data.draft).toMatchObject({proofId,note:'Half-written note.',checked:[0]});
  expect((await request(app(recruiter)).get('/challenges/'+id)).body.data.draft ?? null).toBeNull();
  expect((await request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true,note:'Final.'})).status).toBe(200);
  expect((await request(app(builder)).get('/challenges/'+id)).body.data.draft).toBeNull();
 });
 it('tells the company when a builder joins or submits, and the builder when shortlisted, each only once',async()=>{
  const brief={title:'Fan-out challenge brief',deadline:new Date(Date.now()+86400000).toISOString(),brief:{objective:'Design a usable dashboard for a small business.',skills:['React'],deliverables:'Working application and explanation.',criteria:['Usability']}};
  const created=await request(app(recruiter)).post('/companies/'+companyId+'/challenges').send(brief);expect(created.status).toBe(201);const id=created.body.data.id;
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'publish'})).status).toBe(200);
  const recruiterBefore=(await notices(recruiterId,'challenges')).length,builderBefore=(await notices(builderId,'challenges')).length;

  expect((await request(app(builder)).post('/challenges/'+id+'/join')).status).toBe(200);
  expect((await request(app(builder)).post('/challenges/'+id+'/join')).status).toBe(200);
  const submit=()=>request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true,note:'My solution.'});
  const submitted=await submit();expect(submitted.status).toBe(200);
  expect((await submit()).status).toBe(200);

  const forCompany=(await notices(recruiterId,'challenges')).slice(recruiterBefore);
  expect(forCompany.map(n=>n.title)).toEqual(['Builder joined Fan-out challenge brief','Builder submitted to Fan-out challenge brief']);
  expect(forCompany.every(n=>n.href==='/company/challenges/'+id)).toBe(true);

  const shortlist=()=>request(app(recruiter)).patch('/challenges/'+id+'/submissions/'+submitted.body.data.id).send({status:'SHORTLISTED'});
  expect((await shortlist()).status).toBe(200);expect((await shortlist()).status).toBe(200);
  const forBuilder=(await notices(builderId,'challenges')).slice(builderBefore);
  expect(forBuilder.map(n=>n.title)).toEqual(['You were shortlisted for Fan-out challenge brief']);
  expect(forBuilder[0]?.href).toBe('/user/challenges/'+id);
  expect(await db.prisma.emailOutbox.count({where:{recipient:'builder@workspace.test',subject:'You were shortlisted for Fan-out challenge brief'}})).toBe(1);
 });
});

describe('challenge scheduling and review',()=>{
 const notices=(userId:string,kind='challenges')=>db.prisma.workspaceNotification.findMany({where:{userId,kind},orderBy:{createdAt:'asc'}});
 const hours=(n:number)=>new Date(Date.now()+n*3600000);
 const brief={objective:'Design a usable dashboard for a small business.',skills:['React'],deliverables:'Working application and explanation.',criteria:['Usability']};
 const create=async(title:string,deadline:Date,startsAt?:Date)=>{
  const res=await request(app(recruiter)).post('/companies/'+companyId+'/challenges').send({title,deadline:deadline.toISOString(),...(startsAt?{startsAt:startsAt.toISOString()}:{}),brief});
  expect(res.status).toBe(201);
  expect((await request(app(recruiter)).post('/challenges/'+res.body.data.id+'/lifecycle').send({action:'publish'})).status).toBe(200);
  return res.body.data.id as string;
 };
 it('tells Notify Me builders when a scheduled challenge opens, once, with one email',async()=>{
  const scheduler=await import('@/modules/workspace/challenge.scheduler.js');
  const id=await create('Scheduled opening challenge',hours(72),hours(2));
  expect((await db.prisma.companyChallenge.findUniqueOrThrow({where:{id}})).status).toBe('UPCOMING');
  expect((await request(app(builder)).put('/challenges/'+id+'/interest')).status).toBe(200);
  await scheduler.reconcileChallenges();
  expect((await db.prisma.companyChallenge.findUniqueOrThrow({where:{id}})).status).toBe('UPCOMING');

  await db.prisma.companyChallenge.update({where:{id},data:{startsAt:hours(-1)}});
  expect((await scheduler.reconcileChallenges()).started).toBeGreaterThanOrEqual(1);
  expect((await db.prisma.companyChallenge.findUniqueOrThrow({where:{id}})).status).toBe('LIVE');
  await scheduler.reconcileChallenges();
  const opened=(await notices(builderId)).filter(n=>n.title==='Scheduled opening challenge is now open');
  expect(opened).toHaveLength(1);
  expect(opened[0]?.href).toBe('/user/challenges/'+id);
  expect(await db.prisma.emailOutbox.count({where:{recipient:'builder@workspace.test',subject:'Scheduled opening challenge is now open'}})).toBe(1);
 });
 it('sends the 24 hour reminder once, only to joined builders who have not submitted, and again after an extension',async()=>{
  const scheduler=await import('@/modules/workspace/challenge.scheduler.js');
  const closing=await create('Closing soon challenge',hours(10));
  const later=await create('Closing later challenge',hours(72));
  const done=await create('Already submitted challenge',hours(10));
  for(const id of [closing,later,done])expect((await request(app(builder)).post('/challenges/'+id+'/join')).status).toBe(200);
  expect((await request(app(builder)).put('/challenges/'+done+'/submission').send({proofId,shareConsent:true,note:'Done early.'})).status).toBe(200);

  await scheduler.remindDeadlines();await scheduler.remindDeadlines();
  const reminders=(await notices(builderId)).filter(n=>n.title.startsWith('24 hours left'));
  expect(reminders.map(n=>n.title)).toEqual(['24 hours left to submit to Closing soon challenge']);
  expect(await db.prisma.emailOutbox.count({where:{recipient:'builder@workspace.test',subject:'24 hours left: Closing soon challenge'}})).toBe(1);

  const far=hours(9*24).toISOString();
  expect((await request(app(recruiter)).post('/challenges/'+closing+'/extend').send({deadline:hours(5).toISOString()})).status).toBe(422);
  const extended=await request(app(recruiter)).post('/challenges/'+closing+'/extend').send({deadline:far});
  expect(extended.status).toBe(200);expect(new Date(extended.body.data.deadline).toISOString()).toBe(far);
  expect((await notices(builderId)).some(n=>n.title==='Deadline extended for Closing soon challenge')).toBe(true);
  await scheduler.remindDeadlines();
  expect((await notices(builderId)).filter(n=>n.title.startsWith('24 hours left to submit to Closing soon'))).toHaveLength(1);

  await db.prisma.companyChallenge.update({where:{id:closing},data:{deadline:hours(6)}});
  await scheduler.remindDeadlines();
  expect((await notices(builderId)).filter(n=>n.title.startsWith('24 hours left to submit to Closing soon'))).toHaveLength(2);

  await db.prisma.companyChallenge.update({where:{id:closing},data:{status:'SUBMISSIONS_CLOSED'}});
  expect((await request(app(recruiter)).post('/challenges/'+closing+'/extend').send({deadline:far})).status).toBe(409);
 });
 it('keeps shortlists when winners are saved, and hides Not Selected from the builder until results are published',async()=>{
  const id=await create('Review rules challenge',hours(48));
  const second=randomUUID();
  await db.prisma.user.create({data:{id:second,email:'second@workspace.test',displayName:'Second Builder',role:'BUILDER'}});
  expect((await request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true,note:'First.'})).status).toBe(200);
  const mine=await db.prisma.challengeSubmission.findFirstOrThrow({where:{challengeId:id,builderId}});
  const other=await db.prisma.challengeSubmission.create({data:{challengeId:id,builderId:second,proofId,snapshot:{title:'Second proof'},evidenceObjectIds:[],note:'Second.'}});
  const review=(sid:string,status:string)=>request(app(recruiter)).patch('/challenges/'+id+'/submissions/'+sid).send({status});

  expect((await review(other.id,'SHORTLISTED')).status).toBe(200);
  expect((await review(mine.id,'NOT_SELECTED')).status).toBe(200);
  const mineBefore=await request(app(builder)).get('/me/challenges');
  expect(mineBefore.body.data.find((c:{challengeId:string})=>c.challengeId===id).participation).toBe('UNDER_REVIEW');

  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'close'})).status).toBe(200);
  expect((await request(app(recruiter)).put('/challenges/'+id+'/winners').send({winners:[{submissionId:mine.id,rank:1}]})).status).toBe(200);
  expect((await db.prisma.challengeSubmission.findUniqueOrThrow({where:{id:other.id}})).status).toBe('SHORTLISTED');
  expect(await db.prisma.challengeSubmission.findUniqueOrThrow({where:{id:mine.id}})).toMatchObject({status:'WINNER',winnerRank:1});
  const duringJudging=await request(app(builder)).get('/me/challenges');
  expect(duringJudging.body.data.find((c:{challengeId:string})=>c.challengeId===id)).toMatchObject({participation:'UNDER_REVIEW',winnerRank:null});

  expect((await request(app(recruiter)).put('/challenges/'+id+'/winners').send({winners:[{submissionId:other.id,rank:1}]})).status).toBe(200);
  expect(await db.prisma.challengeSubmission.findUniqueOrThrow({where:{id:mine.id}})).toMatchObject({status:'SUBMITTED',winnerRank:null});
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'announce'})).status).toBe(200);
  expect((await request(app(builder)).get('/me/challenges')).body.data.find((c:{challengeId:string})=>c.challengeId===id).participation).toBe('NOT_SELECTED');
 });
});

describe('winner prize positions',()=>{
 it('only accepts ranks that match the prizes set on the challenge',async()=>{
  const brief={objective:'Design a usable dashboard for a small business.',skills:['React'],deliverables:'Working application and explanation.',criteria:['Usability'],rewards:[{rank:1,label:'First prize'},{rank:2,label:'Second prize'}]};
  const created=await request(app(recruiter)).post('/companies/'+companyId+'/challenges').send({title:'Prize position challenge',deadline:new Date(Date.now()+172800000).toISOString(),brief});
  expect(created.status).toBe(201);const id=created.body.data.id;
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'publish'})).status).toBe(200);
  const submitted=await request(app(builder)).put('/challenges/'+id+'/submission').send({proofId,shareConsent:true,note:'Entry.'});expect(submitted.status).toBe(200);
  expect((await request(app(recruiter)).post('/challenges/'+id+'/lifecycle').send({action:'close'})).status).toBe(200);
  const winners=(rank:number)=>request(app(recruiter)).put('/challenges/'+id+'/winners').send({winners:[{submissionId:submitted.body.data.id,rank}]});
  const rejected=await winners(3);expect(rejected.status).toBe(422);
  expect((await winners(2)).status).toBe(200);
  expect(await db.prisma.challengeSubmission.findUniqueOrThrow({where:{id:submitted.body.data.id}})).toMatchObject({status:'WINNER',winnerRank:2});
 });
});
describe('talent search filters',()=>{
 const search=async(params:string)=>{const res=await request(app(recruiter)).get('/companies/'+companyId+'/talent?'+params);expect(res.status).toBe(200);return res.body.data.filter((c:{unavailable?:boolean})=>!c.unavailable).map((c:{id:string})=>c.id) as string[];};
 it('filters by profile type, availability and education, and describes the top proof',async()=>{
  const profile=await db.prisma.builderProfile.findUniqueOrThrow({where:{userId:builderId}});
  await db.prisma.builderProfile.update({where:{id:profile.id},data:{builderType:'STUDENT',availability:'OPEN_TO_WORK'}});
  await db.prisma.educationEntry.create({data:{profileId:profile.id,institution:'Pune Institute of Technology',degree:'B.Tech',field:'Computer Science'}});

  expect(await search('')).toContain(builderId);
  expect(await search('profileType=STUDENT')).toContain(builderId);
  expect(await search('profileType=EXPERIENCED')).not.toContain(builderId);
  expect(await search('availability=OPEN_TO_WORK')).toContain(builderId);
  expect(await search('availability=NOT_AVAILABLE')).not.toContain(builderId);
  // The hourly-rate filter was removed; the param is ignored rather than rejected.
  expect(await search('maxRate=400')).toContain(builderId);
  expect(await search('education=pune')).toContain(builderId);
  expect(await search('education=b.tech')).toContain(builderId);
  expect(await search('education=oxford')).not.toContain(builderId);
  expect(await search('sort=relevance&profileType=STUDENT&availability=OPEN_TO_WORK&education=computer')).toContain(builderId);

  const res=await request(app(recruiter)).get('/companies/'+companyId+'/talent?profileType=STUDENT');
  const candidate=res.body.data.find((c:{id:string})=>c.id===builderId);
  expect(candidate).not.toHaveProperty('hourlyRate');
  expect(candidate).toMatchObject({availability:'OPEN_TO_WORK',profileType:'STUDENT',topProof:{title:expect.any(String),line:expect.any(String)}});
  const newest=await db.prisma.proof.findFirstOrThrow({where:{ownerId:builderId,visibility:'PUBLIC',status:{in:['PUBLISHED','FEATURED']},archivedAt:null},orderBy:[{publishedAt:'desc'},{id:'desc'}]});
  expect(candidate.topProof.title).toBe(newest.title);expect(candidate.topProof.line.length).toBeLessThanOrEqual(140);
  expect((await request(app(recruiter)).get('/companies/'+companyId+'/talent?profileType=ADMIN')).status).toBe(422);
  await db.prisma.builderProfile.update({where:{id:profile.id},data:{builderType:null,availability:null}});
 });
});
describe('dashboard change and saved talent skill counts',()=>{
 const summary=async()=>(await request(app(recruiter)).get('/companies/'+companyId+'/dashboard-summary')).body.data;
 it('reports this month against last month for applications and stage moves',async()=>{
  const before=await summary();
  expect(before.change.applications.thisMonth).toBeGreaterThanOrEqual(1);
  const now=new Date(),lastMonth=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,15));
  const opportunity=await db.prisma.opportunity.create({data:{companyId,slug:'mom-role',title:'Month over month role',type:'FULL_TIME',workMode:'REMOTE',experienceLevel:'MID',headcount:1,status:'PUBLISHED'}});
  await db.prisma.application.create({data:{opportunityId:opportunity.id,builderId,createdAt:lastMonth,stage:'SHORTLISTED',stageEvents:{create:[{fromStage:'APPLIED',toStage:'SHORTLISTED',createdAt:lastMonth}]}}});
  const after=await summary();
  expect(after.change.applications).toEqual({thisMonth:before.change.applications.thisMonth,lastMonth:before.change.applications.lastMonth+1});
  expect(after.change.shortlisted).toEqual({thisMonth:before.change.shortlisted.thisMonth,lastMonth:before.change.shortlisted.lastMonth+1});
  expect(after.change.interviews).toEqual(before.change.interviews);
  expect(after.change.hired).toEqual(before.change.hired);
 });
 it('counts the skills of saved talent per company and keeps other companies out',async()=>{
  const skillCategory=await db.prisma.skillCategory.findFirstOrThrow();
  const skill=await db.prisma.skill.create({data:{slug:'count-me',name:'Count Me',categoryId:skillCategory.id}});
  const profile=await db.prisma.builderProfile.findUniqueOrThrow({where:{userId:builderId}});
  await db.prisma.builderSkill.create({data:{profileId:profile.id,skillId:skill.id}});
  await request(app(recruiter)).put('/companies/'+companyId+'/saved-talent/'+builderId);
  const res=await request(app(recruiter)).get('/companies/'+companyId+'/saved-talent/skill-counts');
  expect(res.status).toBe(200);
  expect(res.body.data).toContainEqual({slug:'count-me',name:'Count Me',count:1});
  expect((await request(app(recruiter)).get('/companies/'+otherCompanyId+'/saved-talent/skill-counts')).status).toBe(403);
  await request(app(recruiter)).delete('/companies/'+companyId+'/saved-talent/'+builderId);
  expect((await request(app(recruiter)).get('/companies/'+companyId+'/saved-talent/skill-counts')).body.data.some((r:{slug:string})=>r.slug==='count-me')).toBe(false);
 });
});
describe('messaging tabs, star, presence, attachments and rate limit',()=>{
 const otherId=randomUUID(),other:Actor={userId:otherId,platformRole:'BUILDER',memberships:[]};
 let conversationWithOther='',conversationWithBuilder='';
 const list=async(source:string)=>(await request(app(recruiter)).get('/conversations?companyId='+companyId+'&source='+source)).body.data as {id:string;starred:boolean;online:boolean;messages:{text:string;attachments:unknown[]}[]}[];
 const send=(actor:Actor,conversationId:string,body:object)=>request(app(actor)).post('/conversations/'+conversationId+'/messages').send({clientMessageId:randomUUID(),...body});
 const object=async(data:{uploadedById:string;key:string;purpose?:'MESSAGE_ATTACHMENT'|'CHALLENGE_RESOURCE'})=>db.prisma.storageObject.create({data:{bucket:'test',purpose:data.purpose??'MESSAGE_ATTACHMENT',status:'READY',originalName:'brief.pdf',mimeType:'application/pdf',sizeBytes:1234,...data}});
 it('opens conversations and separates applicants from others',async()=>{
  await db.prisma.user.create({data:{id:otherId,email:'chat-other@workspace.test',displayName:'Chat Other',role:'BUILDER'}});
  await db.prisma.builderProfile.create({data:{userId:otherId,username:'chat-other',visibility:'COMPANY_ONLY'}});
  conversationWithBuilder=(await request(app(recruiter)).post('/companies/'+companyId+'/conversations').send({builderId})).body.data.id;
  conversationWithOther=(await request(app(recruiter)).post('/companies/'+companyId+'/conversations').send({builderId:otherId})).body.data.id;
  const applicants=(await list('applicants')).map(c=>c.id),others=(await list('others')).map(c=>c.id);
  expect(applicants).toContain(conversationWithBuilder);expect(applicants).not.toContain(conversationWithOther);
  expect(others).toContain(conversationWithOther);expect(others).not.toContain(conversationWithBuilder);
  const builderSide=await request(app(builder)).get('/conversations?source=applicants');
  expect(builderSide.body.data.map((c:{id:string})=>c.id)).toContain(conversationWithBuilder);
 });
 it('stars a conversation for one person only and lists it under Saved',async()=>{
  expect((await list('saved')).map(c=>c.id)).not.toContain(conversationWithOther);
  expect((await request(app(recruiter)).put('/conversations/'+conversationWithOther+'/star')).status).toBe(200);
  expect((await request(app(recruiter)).put('/conversations/'+conversationWithOther+'/star')).status).toBe(200);
  expect((await list('saved')).find(c=>c.id===conversationWithOther)?.starred).toBe(true);
  expect((await request(app(other)).get('/conversations?source=saved')).body.data).toHaveLength(0);
  expect((await request(app(builder)).put('/conversations/'+conversationWithOther+'/star')).status).toBe(404);
  expect((await request(app(recruiter)).delete('/conversations/'+conversationWithOther+'/star')).status).toBe(200);
  expect((await list('saved')).map(c=>c.id)).not.toContain(conversationWithOther);
 });
 it('shows the other side as online only while they have been recently active',async()=>{
  await db.prisma.user.update({where:{id:otherId},data:{lastSeenAt:null}});
  expect((await list('all')).find(c=>c.id===conversationWithOther)?.online).toBe(false);
  await request(app(other)).get('/conversations');
  // "Last seen" is saved in the background, so the answer can arrive before it is stored.
  await vi.waitFor(async()=>expect((await list('all')).find(c=>c.id===conversationWithOther)?.online).toBe(true),{timeout:5_000});
  await db.prisma.user.update({where:{id:otherId},data:{lastSeenAt:new Date(Date.now()-10*60_000)}});
  expect((await list('all')).find(c=>c.id===conversationWithOther)?.online).toBe(false);
  await request(app(recruiter)).get('/conversations?companyId='+companyId);
  await vi.waitFor(async()=>expect((await request(app(other)).get('/conversations')).body.data.find((c:{id:string})=>c.id===conversationWithOther).online).toBe(true),{timeout:5_000});
 });
 it('sends attachments only when they are the sender\'s own ready files for this conversation, and only the two sides can open them',async()=>{
  const mine=await object({uploadedById:builderId,key:'conversations/'+conversationWithBuilder+'/attachments/mine-1'});
  const notMine=await object({uploadedById:recruiterId,key:'conversations/'+conversationWithBuilder+'/attachments/not-mine'});
  const wrongPlace=await object({uploadedById:builderId,key:'conversations/'+conversationWithOther+'/attachments/wrong'});
  const wrongPurpose=await object({uploadedById:builderId,key:'challenges/x/resources/other',purpose:'CHALLENGE_RESOURCE'});
  expect((await send(builder,conversationWithBuilder,{text:'   '})).status).toBe(422);
  for(const bad of [notMine,wrongPlace,wrongPurpose])expect((await send(builder,conversationWithBuilder,{text:'x',attachmentObjectIds:[bad.id]})).status).toBe(422);
  const sent=await send(builder,conversationWithBuilder,{text:'',attachmentObjectIds:[mine.id]});
  expect(sent.status).toBe(201);
  expect(sent.body.data.attachments).toEqual([expect.objectContaining({objectId:mine.id,filename:'brief.pdf',mimeType:'application/pdf',sizeBytes:1234})]);
  expect((await send(builder,conversationWithBuilder,{text:'again',attachmentObjectIds:[mine.id]})).status).toBe(422);
  const thread=await request(app(recruiter)).get('/conversations/'+conversationWithBuilder+'/messages');
  expect(thread.body.data.find((m:{id:string})=>m.id===sent.body.data.id).attachments).toHaveLength(1);
  expect((await list('all')).find(c=>c.id===conversationWithBuilder)?.messages[0]?.attachments).toHaveLength(1);

  const access=await import('@/modules/workspace/workspace.routes.js');
  expect(await access.workspaceFileVisible(mine.id,builder)).toBe(true);
  expect(await access.workspaceFileVisible(mine.id,recruiter)).toBe(true);
  expect(await access.workspaceFileVisible(mine.id,other)).toBe(false);
  expect(await access.workspaceFileVisible(mine.id,null)).toBe(false);
 });
 it('limits a sender to 20 new messages a minute without blocking a retry of a stored message',async()=>{
  const ids=Array.from({length:20},()=>randomUUID());
  for(const clientMessageId of ids)expect((await send(other,conversationWithOther,{text:'hello',clientMessageId})).status).toBe(201);
  expect((await send(other,conversationWithOther,{text:'one too many'})).status).toBe(429);
  const retry=await send(other,conversationWithOther,{text:'hello',clientMessageId:ids[0]!});
  expect(retry.status).toBe(201);
  expect(await db.prisma.conversationMessage.count({where:{conversationId:conversationWithOther,senderId:otherId}})).toBe(20);
 });
});
describe('moderation reports',()=>{
 const adminId=randomUUID(),admin:Actor={userId:adminId,platformRole:'ADMIN',memberships:[]};
 const moderated=async(actor:Actor)=>{const moderation=await import('@/modules/moderation/moderation.routes.js');const server=express();server.use(express.json());server.use((req,_res,next)=>{req.auth=actor;next();});server.use(moderation.createModerationRoutes());const errors:ErrorRequestHandler=(e,_req,res,_next)=>{res.status(e.status??500).json({error:e.code??e.message});};server.use(errors);return server;};
 const report=async(actor:Actor,body:object)=>request(await moderated(actor)).post('/reports').send(body);
 it('lets people report what they can see, never their own content, once each',async()=>{
  await db.prisma.user.create({data:{id:adminId,email:'admin@workspace.test',displayName:'Admin',role:'ADMIN'}});
  const proof=await db.prisma.proof.findFirstOrThrow({where:{ownerId:builderId,status:'PUBLISHED',visibility:'PUBLIC',archivedAt:null}});
  expect((await report(recruiter,{targetType:'PROOF',targetId:proof.id,reason:'COPIED_WORK',details:'Looks lifted from a known case study.'})).status).toBe(201);
  const again=await report(recruiter,{targetType:'PROOF',targetId:proof.id,reason:'SPAM'});
  expect(again.status).toBe(201);
  expect(await db.prisma.report.count({where:{reporterId:recruiterId,targetId:proof.id}})).toBe(1);
  expect((await report(builder,{targetType:'PROOF',targetId:proof.id,reason:'SPAM'})).status).toBe(422);
  expect((await report(recruiter,{targetType:'PROOF',targetId:randomUUID(),reason:'SPAM'})).status).toBe(404);
  expect((await report(recruiter,{targetType:'PROOF',targetId:proof.id,reason:'NOT_A_REASON'})).status).toBe(422);
  const privateProof=await db.prisma.proof.create({data:{ownerId:builderId,slug:'private-report-target',title:'Private work',summary:'Hidden',description:'Hidden',skillCategoryId:proof.skillCategoryId,tools:[],status:'PUBLISHED',visibility:'PRIVATE',publishedAt:new Date()}});
  expect((await report(recruiter,{targetType:'PROOF',targetId:privateProof.id,reason:'SPAM'})).status).toBe(404);
 });
 it('only conversation participants can report a message, and not their own',async()=>{
  const conversation=await db.prisma.conversation.findFirstOrThrow({where:{companyId,builderId}});
  const fromBuilder=await db.prisma.conversationMessage.create({data:{conversationId:conversation.id,senderId:builderId,clientMessageId:randomUUID(),text:'Please send money to this account.'}});
  expect((await report(recruiter,{targetType:'MESSAGE',targetId:fromBuilder.id,reason:'SPAM'})).status).toBe(201);
  expect((await report(builder,{targetType:'MESSAGE',targetId:fromBuilder.id,reason:'SPAM'})).status).toBe(422);
  const outsider:Actor={userId:randomUUID(),platformRole:'BUILDER',memberships:[]};
  expect((await report(outsider,{targetType:'MESSAGE',targetId:fromBuilder.id,reason:'SPAM'})).status).toBe(404);
 });
 it('keeps the admin tools for admins and removes content when a report is upheld',async()=>{
  const list=async(actor:Actor,query='')=>request(await moderated(actor)).get('/admin/reports'+query);
  expect((await list(recruiter)).status).toBe(403);
  expect((await list(builder)).status).toBe(403);
  const open=await list(admin);expect(open.status).toBe(200);
  const proofReport=open.body.data.find((r:{targetType:string})=>r.targetType==='PROOF');
  expect(proofReport).toMatchObject({status:'OPEN',reason:'COPIED_WORK',reporter:{email:'recruiter@workspace.test'},target:{title:expect.any(String)}});
  const messageReport=open.body.data.find((r:{targetType:string})=>r.targetType==='MESSAGE');
  expect(messageReport.target.text).toContain('send money');

  const resolve=async(actor:Actor,id:string,body:object)=>request(await moderated(actor)).post('/admin/reports/'+id+'/resolve').send(body);
  expect((await resolve(recruiter,proofReport.id,{action:'DISMISS'})).status).toBe(403);
  expect((await resolve(admin,proofReport.id,{action:'REMOVE_CONTENT',note:'Confirmed copy.'})).status).toBe(200);
  expect(await db.prisma.proof.findUniqueOrThrow({where:{id:proofReport.targetId}})).toMatchObject({status:'ARCHIVED'});
  expect((await db.prisma.proof.findUniqueOrThrow({where:{id:proofReport.targetId}})).archivedAt).not.toBeNull();
  expect(await db.prisma.report.findUniqueOrThrow({where:{id:proofReport.id}})).toMatchObject({status:'RESOLVED',resolution:'Confirmed copy.',resolvedById:adminId});
  expect((await resolve(admin,proofReport.id,{action:'DISMISS'})).status).toBe(409);
  expect(await db.prisma.auditLog.count({where:{action:'report.remove_content',entityId:proofReport.id,actorId:adminId}})).toBe(1);

  expect((await resolve(admin,messageReport.id,{action:'DISMISS'})).status).toBe(200);
  expect(await db.prisma.report.findUniqueOrThrow({where:{id:messageReport.id}})).toMatchObject({status:'DISMISSED'});
  expect(await db.prisma.conversationMessage.count({where:{id:messageReport.targetId}})).toBe(1);
  expect((await list(admin,'?status=OPEN')).body.data.every((r:{status:string})=>r.status==='OPEN')).toBe(true);
 });
});
