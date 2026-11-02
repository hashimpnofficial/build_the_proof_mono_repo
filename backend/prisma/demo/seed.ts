import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../src/lib/prisma.js';
import { buildStorageKey } from '../../src/lib/storage/storage.service.js';
import type { StoragePurpose, ProofStatus, ApplicationStage, ChallengeStatus } from '@prisma/client';
import { hashPassword } from '../../src/lib/password.js';
import { seedSkillTaxonomy, seedProofTemplates } from '../seed.js';
export const root=path.resolve('prisma/demo');
export const uid=(group:number,n:number)=>`d3000000-0000-4000-8000-${String(group*10000+n).padStart(12,'0')}`;
export type DemoOptions = { hostedTarget?: string; stateNamespace?: 'rehearsal' };
export function targetFingerprint(){const u=new URL(process.env.DATABASE_URL??'');return createHash('sha256').update(`${u.hostname}:${u.port}${u.pathname}:${u.username}`).digest('hex').slice(0,16);}
export function guard(options:DemoOptions={}){
 const u=new URL(process.env.DATABASE_URL??'');
 if(process.env.NODE_ENV==='production')throw Error('Demo data is not permitted in production');
 if(options.hostedTarget){
  if(u.hostname!=='aws-0-ap-south-1.pooler.supabase.com'||u.pathname!='/postgres'||options.hostedTarget!==targetFingerprint())throw Error('Hosted demo target does not match the explicitly authorized database');
  return;
 }
 if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.pathname!='/build_proof_demo')throw Error('Only the local build_proof_demo database is permitted');
}
export function stateDirectory(options:DemoOptions={}){guard(options);return path.join(root,'.state',...(options.hostedTarget?['hosted',options.hostedTarget]:options.stateNamespace?['rehearsal',targetFingerprint()]:[]));}
export const names=['Aisha Patel','Daniel Okafor','Mina Lee','Rohan Shah','Sofia Alvarez','Noah Chen','Priya Menon','Arjun Mehta','Nisha Iyer','Meera Nair','Kabir Shah','Omar Farooq','Anika Rao','Leila Hassan','Vikram Sethi','Sara Mendes','Dev Malhotra','Ishaan Gupta','Zara Ali','Leo Park','Sana Qureshi','Maya Roy','Lucas Silva','Tara Singh','Ravi Nair','Eva Novak','Neha Kapoor','Adam Yusuf','Isha Das','Samira Khan'];
export const companies=['Orbit Commerce','Paperlane Studio','Fieldnote Finance','Canopy Works'];
export const slugs=['orbit-commerce','paperlane-studio','fieldnote-finance','canopy-works'];
export const projects=['Commerce analytics workspace','Accessible checkout redesign','Renewable energy financial model','Local brand growth campaign','Retail inventory forecasting','Mobile habit tracker','Independent publisher identity','Customer research synthesis','Subscription unit economics','Community discovery platform','Campaign performance report','Product launch roadmap'];
export const colors=['#1769e0','#dc7350','#16876f','#a56a26','#6c5ac7','#22495b','#c95572','#3a865e','#5066ad','#b97840','#309098','#755493'];
export const categories=['programming','marketing','finance','design','product'];
type Delegate={findUnique(args:unknown):Promise<unknown>;upsert(args:unknown):Promise<unknown>;deleteMany(args:unknown):Promise<unknown>};
export const db=prisma as unknown as Record<string,Delegate>;
export type Manifest={version:number;referenceDate:string;records:{model:string;where:Record<string,unknown>}[];objects:{id:string;key:string;asset:string;checksum:string}[];accounts:{email:string;role:string}[]};
export async function manifest(options:DemoOptions={}):Promise<Manifest>{try{return JSON.parse(await readFile(path.join(stateDirectory(options),'manifest.json'),'utf8'));}catch(err){if((err as NodeJS.ErrnoException).code!=='ENOENT')throw err;return {version:1,referenceDate:new Date().toISOString(),records:[],objects:[],accounts:[]};}}
export async function run(options:DemoOptions={}){
 guard(options);const password=process.env.SEED_PASSWORD;if(!password)throw Error('Set SEED_PASSWORD before seeding');
 const state=await manifest(options),base=new Date(state.referenceDate).getTime(),date=(days:number)=>new Date(base+days*86400000),passwordHash=await hashPassword(password);
 const stateDir=stateDirectory(options);await mkdir(stateDir,{recursive:true});
 async function checkpoint(){await writeFile(path.join(stateDir,'manifest.json'),JSON.stringify(state,null,2));}
 async function ensure(model:string,where:Record<string,unknown>,create:Record<string,unknown>,flat=where){
  const existing=create.id&&!where.id?await db[model]!.findUnique({where}):null;
  if(existing&&create.id&&(existing as {id:string}).id!==create.id)throw Error(`Demo natural-key collision for ${model}`);
  await db[model]!.upsert({where,update:{},create});
  if(!state.records.some(r=>r.model===model&&JSON.stringify(r.where)===JSON.stringify(flat)))state.records.push({model,where:flat});
  await checkpoint();
 }
 async function asset(group:number,n:number,filename:string,purpose:StoragePurpose,entityId:string,ownerId:string){
  const id=uid(group,n),source=path.join(root,'assets',filename),bytes=await readFile(source),checksum=createHash('sha256').update(bytes).digest('hex'),mimeType='image/png',key=buildStorageKey(purpose,entityId,id,mimeType),dest=path.resolve(process.env.LOCAL_STORAGE_DIR??'.storage',key);
  await mkdir(path.dirname(dest),{recursive:true});try{await access(dest);}catch{await writeFile(dest,bytes);await writeFile(dest+'.meta.json',JSON.stringify({contentType:mimeType}));}
  await ensure('storageObject',{id},{id,key,bucket:'local',purpose,status:'READY',originalName:filename,mimeType,sizeBytes:bytes.length,checksum,uploadedById:ownerId,readyAt:date(-30)});
  if(!state.objects.some(o=>o.id===id))state.objects.push({id,key,asset:filename,checksum});await checkpoint();return id;
 }
 await seedSkillTaxonomy();await seedProofTemplates();
 for(const [i,slug] of ['design','product'].entries()){
  const c=await prisma.skillCategory.upsert({where:{slug},update:{},create:{slug,name:slug==='design'?'Design':'Product',colorToken:slug==='design'?'pink':'orange',sortOrder:3+i}});
  for(const name of (slug==='design'?['UI Design','UX Research','Figma','Design Systems']:['Product Strategy','Roadmapping','Product Analytics']))await prisma.skill.upsert({where:{slug:name.toLowerCase().replaceAll(' ','-')} ,update:{},create:{name,slug:name.toLowerCase().replaceAll(' ','-'),categoryId:c.id}});
 }
 const cats=await prisma.skillCategory.findMany({include:{skills:true}}),cat=(i:number)=>cats.find(c=>c.slug===categories[i%5])!;
 for(let i=0;i<30;i++){
  const userId=uid(1,i),email=`builder${i+1}@demo.test`,category=cat(i);
  await ensure('user',{id:userId},{id:userId,email,displayName:names[i],role:'BUILDER',emailVerified:true,onboardingStep:4,onboardingCompletedAt:date(-60),credential:{create:{passwordHash}}});
  await ensure('authCredential',{userId},{userId,passwordHash},{userId});
  if(!state.accounts.some(a=>a.email===email))state.accounts.push({email,role:'BUILDER'});
  const avatar=await asset(30,i,`avatar-${i}.png`,'AVATAR',userId,userId),profileId=uid(2,i);
  await ensure('builderProfile',{userId},{id:profileId,userId,username:names[i]!.toLowerCase().replaceAll(' ','-'),headline:['Frontend engineer','Growth marketer','Financial analyst','Product designer','Product strategist'][i%5],bio:`I turn complex ${category.name.toLowerCase()} problems into practical work. My portfolio documents the research, decisions and results behind each project.`,location:['Bengaluru, India','Pune, India','Mumbai, India','Kochi, India'][i%4],visibility:i<24?'PUBLIC':i<28?'COMPANY_ONLY':'PRIVATE',avatarObjectId:avatar,builderType:'EXPERIENCED',primarySkillCategoryId:category.id,showEmail:false,showPhone:false},{id:profileId});
  for(const skill of category.skills.slice(0,3))await ensure('builderSkill',{profileId_skillId:{profileId,skillId:skill.id}},{profileId,skillId:skill.id},{profileId,skillId:skill.id});
  await ensure('experienceEntry',{id:uid(3,i)},{id:uid(3,i),profileId,company:companies[i%4],role:['Frontend engineer','Marketing associate','Analyst','Designer','Product associate'][i%5],startDate:date(-1000-i*20),isCurrent:true,description:'Built and documented practical projects with a cross-functional team.'});
  await ensure('educationEntry',{id:uid(4,i)},{id:uid(4,i),profileId,institution:['Bengaluru Institute of Technology','Pune School of Design','Mumbai College of Commerce'][i%3],degree:'Bachelor degree',field:category.name,startDate:date(-2300),endDate:date(-1200)});
  await ensure('socialLink',{id:uid(5,i)},{id:uid(5,i),profileId,label:'Portfolio',url:`https://example.com/portfolio/${i+1}`});
 }
 const proofStatus=(i:number):ProofStatus=>i<42?'PUBLISHED':i<48?'FEATURED':i<59?'DRAFT':'ARCHIVED';
 for(let i=0;i<60;i++){
  // Primary account has multiple lifecycle examples; the final builder remains empty.
  const owner=i<48?i%29:(i===59?1:0),ownerId=uid(1,owner),id=uid(6,i),category=cat(owner),status=proofStatus(i),title=`${projects[i%12]}${i>=12?' - '+names[owner]!.split(' ')[0]:''}`;
  await ensure('proof',{id},{id,ownerId,slug:`demo-project-${i+1}`,title,summary:`A practical ${category.name.toLowerCase()} project with documented decisions, evidence and measurable results.`,description:`${title} explores a real product problem through research, a working solution and outcome measurement. The accompanying evidence shows the final interface and the decisions behind it.`,roleTitle:'Project lead',skillCategoryId:category.id,status,tools:['Figma','TypeScript','Excel'].slice(0,2),challenge:'Make complex information easier to understand and act on.',contribution:'Research, prototype, implementation and usability evaluation.',outcome:`Reduced task completion time by ${18+i%19}% in a fictional demonstration study.`,contentBlocks:[{id:'intro',type:'heading',value:'From problem to working solution'},{id:'story',type:'text',value:'I interviewed users, tested alternatives and refined the solution using task-level feedback.'}],timelineStart:date(-120),timelineEnd:date(-45),createdAt:date(-40-i),publishedAt:i<48?date(-30-i):null,featuredAt:status==='FEATURED'?date(-20):null,archivedAt:status==='ARCHIVED'?date(-3):null});
  for(const skill of category.skills.slice(0,3))await ensure('proofSkill',{proofId_skillId:{proofId:id,skillId:skill.id}},{proofId:id,skillId:skill.id},{proofId:id,skillId:skill.id});
  const cover=await asset(31,i,`project-${i}.png`,'PROOF_EVIDENCE',id,ownerId);
  await ensure('proofFile',{id:uid(7,i)},{id:uid(7,i),proofId:id,kind:'FILE',objectId:cover,label:'Final project interface',sortOrder:0});
  if(i<12){const evidence=await asset(32,i,`evidence-${i}.png`,'PROOF_EVIDENCE',id,ownerId);await ensure('proofFile',{id:uid(8,i)},{id:uid(8,i),proofId:id,kind:'FILE',objectId:evidence,label:'Process and evaluation',sortOrder:1});}
  await ensure('proofStatusEvent',{id:uid(9,i)},{id:uid(9,i),proofId:id,toStatus:status,actorId:ownerId,note:'Initial fictional demo project state',createdAt:date(-30-i)});
  for(let v=0;v<8+i%13;v++)await ensure('proofView',{proofId_viewerHash_viewedOn:{proofId:id,viewerHash:`demo-viewer-${v}`,viewedOn:date(-v)}},{id:uid(10,i*100+v),proofId:id,viewerHash:`demo-viewer-${v}`,viewedOn:date(-v),createdAt:date(-v)},{id:uid(10,i*100+v)});
 }
 for(let c=0;c<4;c++){
  const companyId=uid(11,c);
  for(let r=0;r<3;r++){const id=uid(12,c*3+r),role=['OWNER','RECRUITER','VIEWER'][r]!,email=`${slugs[c]}-${role.toLowerCase()}@demo.test`;await ensure('user',{id},{id,email,displayName:`${['Aisha Khan','Ben Thomas','Mira Sen'][r]} (${companies[c]})`,role:'COMPANY_USER',emailVerified:true,onboardingCompletedAt:date(-90),onboardingStep:4,credential:{create:{passwordHash}}});await ensure('authCredential',{userId:id},{userId:id,passwordHash},{userId:id});if(!state.accounts.some(a=>a.email===email))state.accounts.push({email,role});}
  const owner=uid(12,c*3),logo=await asset(33,c,`company-${c}-logo.png`,'COMPANY_LOGO',companyId,owner),cover=await asset(34,c,`company-${c}-cover.png`,'COMPANY_MEDIA',companyId,owner),gallery=[];
  for(let g=0;g<2;g++)gallery.push(await asset(35,c*2+g,`company-${c}-gallery-${g}.png`,'COMPANY_MEDIA',companyId,owner));
  await ensure('company',{id:companyId},{id:companyId,slug:slugs[c],legalName:companies[c]+' Private Limited',displayName:companies[c],description:['Commerce tools for independent businesses.','Clear identities and useful digital products.','Financial insight for growing companies.','Practical technology for more sustainable cities.'][c],industry:['TECHNOLOGY','MEDIA','FINANCE','ENERGY'][c],sizeBand:'SIZE_11_50',website:'https://example.com',foundedYear:2019+c,isCareerPageLive:c<3,careerHeadline:`Build your next chapter at ${companies[c]}`,careerAbout:'Work with a small, thoughtful team. We value clear thinking, documented work and practical solutions.',logoObjectId:logo,coverObjectId:cover,galleryObjectIds:gallery,brandColor:colors[c],socialLinks:[{label:'Website',url:'https://example.com'}]});
  for(let r=0;r<3;r++)await ensure('companyMember',{companyId_userId:{companyId,userId:uid(12,c*3+r)}},{id:uid(13,c*3+r),companyId,userId:uid(12,c*3+r),role:['OWNER','RECRUITER','VIEWER'][r]}, {id:uid(13,c*3+r)});
  await ensure('companyOffice',{id:uid(14,c)},{id:uid(14,c),companyId,label:'Main studio',addressLine1:'24 Demo Avenue',city:['Bengaluru','Pune','Mumbai','Kochi'][c],country:'IN',isPrimary:true});
 }
 for(let j=0;j<16;j++){
  const id=uid(15,j),c=Math.floor(j/4),category=cat(j),status=j<10?'PUBLISHED':j<13?'DRAFT':j<15?'CLOSED':'ARCHIVED';
  await ensure('opportunity',{id},{id,companyId:uid(11,c),slug:`demo-role-${j+1}`,title:['Frontend engineer','Growth marketer','Financial analyst','Product designer','Product strategist'][j%5],description:'Join our team to turn carefully researched ideas into practical products. You will own scoped projects, share evidence of your decisions and collaborate with design, engineering and business teams.',responsibilities:'Deliver accessible solutions, document decisions, and measure results.',requirements:'A portfolio of practical work, clear communication and willingness to learn.',type:j%3===0?'INTERNSHIP':'FULL_TIME',workMode:j%2?'HYBRID':'REMOTE',experienceLevel:'MID',officeId:uid(14,c),headcount:2,compensationMin:50000+j*1000,compensationMax:85000+j*1000,compensationCurrency:'INR',compensationPeriod:'MONTHLY',hiringManagerId:uid(12,c*3+1),status,publishedAt:status!=='DRAFT'?date(-20-j):null,closedAt:['CLOSED','ARCHIVED'].includes(status)?date(-2):null,archivedAt:status==='ARCHIVED'?date(-1):null,applicationDeadline:date(90),createdAt:date(-25-j)});
  for(const skill of category.skills.slice(0,3))await ensure('opportunitySkill',{opportunityId_skillId:{opportunityId:id,skillId:skill.id}},{opportunityId:id,skillId:skill.id,isRequired:true},{opportunityId:id,skillId:skill.id});
 }
 const stages:ApplicationStage[]=['APPLIED','UNDER_REVIEW','SHORTLISTED','INTERVIEW','HIRED','REJECTED'];
 for(let a=0;a<40;a++){
  const job=a%10,builder=Math.floor(a/10)*5+job%5,id=uid(16,a),stage=stages[a%6]!,owner=uid(12,Math.floor(job/4)*3),proof=uid(6,builder);
  await ensure('application',{id},{id,opportunityId:uid(15,job),builderId:uid(1,builder),stage,coverNote:'My recent project demonstrates the research and implementation skills needed for this role.',internalNote:a%3===0?'Strong project evidence. Discuss technical tradeoffs in the next conversation.':null,rejectionReason:stage==='REJECTED'?'Experience does not match the current role requirements.':null,createdAt:date(-15-a/5),stageChangedAt:date(-3),withdrawnAt:a===39?date(-1):null});
  const p=await prisma.proof.findUniqueOrThrow({where:{id:proof},include:{files:true}});
  const snapshot={proofId:p.id,title:p.title,summary:p.summary,description:p.description,slug:p.slug,contentBlocks:p.contentBlocks,files:p.files.map(f=>({id:f.id,kind:f.kind,label:f.label,objectId:f.objectId,url:f.url}))},evidenceObjectIds=p.files.flatMap(f=>f.objectId?[f.objectId]:[]),consentedAt=date(-15-a/5);
  await ensure('applicationProof',{applicationId_proofId:{applicationId:id,proofId:proof}},{applicationId:id,proofId:proof,snapshotTitle:p.title,snapshotSummary:p.summary,snapshotSlug:p.slug,snapshotPublishedAt:p.publishedAt,snapshot,evidenceObjectIds,consentedAt},{applicationId:id,proofId:proof});
  // Backfill only the fictional seed-owned legacy attachments. Existing snapshots,
  // consent and user-created applications remain untouched.
  await prisma.applicationProof.updateMany({where:{applicationId:id,proofId:proof,snapshot:{equals:{}},consentedAt:null},data:{snapshot,evidenceObjectIds,consentedAt}});
  await ensure('applicationStageEvent',{id:uid(17,a)},{id:uid(17,a),applicationId:id,fromStage:null,toStage:stage,actorId:owner,note:'Initial demo pipeline state',createdAt:date(-3)});
  if(a<8)await ensure('interviewSchedule',{id:uid(18,a)},{id:uid(18,a),applicationId:id,scheduledAt:date(3+a),durationMinutes:45,type:'VIDEO',location:'https://example.com/demo-meeting',createdById:owner,status:'SCHEDULED'});
 }
 const challengeStatuses:ChallengeStatus[]=['DRAFT','DRAFT','LIVE','UPCOMING','LIVE','SUBMISSIONS_CLOSED','RESULTS_ANNOUNCED','ARCHIVED'];
 for(let ch=0;ch<8;ch++){
  const c=Math.floor(ch/2),id=uid(19,ch),owner=uid(12,c*3),resource=await asset(36,ch,`resource-${ch}.png`,'CHALLENGE_RESOURCE',id,owner),status=challengeStatuses[ch]!;
  await ensure('companyChallenge',{id},{id,companyId:uid(11,c),title:['Design an accessible commerce dashboard','Build a clear brand identity','Explain a financial growth model','Prototype a sustainable city tool'][c]+(ch%2?' - sprint':' - discovery'),brief:{type:'Development challenge',category:'programming',skills:['React','UX Research'],objective:'Create a practical solution that helps users understand complex information and take the next step.',requirements:'Explain the research, decisions and tradeoffs behind your solution.',deliverables:'Working prototype, project screenshots and a short process summary.',criteria:['Clarity','Accessibility','Technical quality'],rewards:[{rank:1,label:'Portfolio review and a paid project discussion',currency:'INR'}],location:'Remote',experience:'Open to all'},resourceObjectIds:[resource],status,startsAt:status==='UPCOMING'?date(14):date(-10),deadline:['LIVE','UPCOMING'].includes(status)?date(60):date(-2),resultsDueAt:['LIVE','UPCOMING'].includes(status)?date(67):date(5),publishedAt:status==='DRAFT'?null:date(-10),submissionsClosedAt:['SUBMISSIONS_CLOSED','RESULTS_ANNOUNCED'].includes(status)?date(-2):null,resultsPublishedAt:status==='RESULTS_ANNOUNCED'?date(-1):null,createdAt:date(-25-ch)});
  if(ch>=2&&ch<=6)for(let s=0;s<(ch===6?4:3);s++){
   const n=(ch-2)*3+s,b=s+1,p=await prisma.proof.findUniqueOrThrow({where:{id:uid(6,b)},include:{files:true}});
   await ensure('challengeSubmission',{challengeId_builderId:{challengeId:id,builderId:uid(1,b)}},{id:uid(20,n),challengeId:id,builderId:uid(1,b),proofId:p.id,note:'My solution focuses on clear navigation and accessible visual hierarchy.',reviewNote:ch>=5?'Clear process and strong execution.':'',winnerRank:ch===6&&s<2?s+1:null,evidenceObjectIds:p.files.flatMap(f=>f.objectId?[f.objectId]:[]),snapshot:{proofId:p.id,title:p.title,summary:p.summary,description:p.description,slug:p.slug,files:p.files.map(f=>({id:f.id,label:f.label,objectId:f.objectId,url:null}))},createdAt:date(-5)},{id:uid(20,n)});
  }
 }
 for(let c=0;c<4;c++)for(let b=0;b<6;b++)await ensure('savedTalent',{companyId_builderId:{companyId:uid(11,c),builderId:uid(1,b)}},{id:uid(21,c*6+b),companyId:uid(11,c),builderId:uid(1,b),createdAt:date(-b)},{id:uid(21,c*6+b)});
 for(let t=0;t<12;t++){
  const c=Math.floor(t/3),b=t%3,id=uid(22,t),owner=uid(12,c*3);
  await ensure('conversation',{companyId_builderId:{companyId:uid(11,c),builderId:uid(1,b)}},{id,companyId:uid(11,c),builderId:uid(1,b),createdAt:date(-5),updatedAt:date(-1)},{id});
  const texts=['Hi, your project work caught our attention. Would you be open to discussing a role?','Thank you. I would love to learn more about the team.','We are building tools that simplify everyday workflows for small businesses.','That sounds interesting. I can share how I approached a similar problem.','Great. Could we schedule a short portfolio discussion this week?','Yes, Thursday afternoon works for me.'];
  for(let m=0;m<6;m++)await ensure('conversationMessage',{id:uid(23,t*6+m)},{id:uid(23,t*6+m),conversationId:id,senderId:m%2?uid(1,b):owner,clientMessageId:uid(24,t*6+m),text:texts[m],createdAt:new Date(base-86400000+t*60000+m*1000)});
  await ensure('conversationRead',{conversationId_userId:{conversationId:id,userId:owner}},{conversationId:id,userId:owner,readAt:new Date(base-86400000+t*60000+2000)},{conversationId:id,userId:owner});
 }
 for(let s=0;s<18;s++){const userId=uid(1,s<10?0:1),proofId=uid(6,s+1);await ensure('proofSave',{proofId_userId:{proofId,userId}},{proofId,userId,createdAt:date(-s/5)},{proofId,userId});}
 for(let s=0;s<12;s++){const userId=uid(1,Math.floor(s/6)),opportunityId=uid(15,s%6);await ensure('opportunitySave',{userId_opportunityId:{userId,opportunityId}},{userId,opportunityId,createdAt:date(-s/4)},{userId,opportunityId});}
 for(let s=0;s<6;s++){const userId=uid(1,Math.floor(s/3)),challengeId=uid(19,2+s%3);await ensure('challengeSave',{userId_challengeId:{userId,challengeId}},{userId,challengeId,createdAt:date(-s/3)},{userId,challengeId});}
 for(let n=0;n<24;n++){const isCompany=n<12,c=n%4;await ensure('workspaceNotification',{id:uid(25,n)},{id:uid(25,n),userId:isCompany?uid(12,c*3):uid(1,n%3),companyId:isCompany?uid(11,c):null,kind:n%2?'messages':'applications',title:n%2?'New hiring conversation':'Application update',href:isCompany?'/company/messages':'/user/messages',readAt:n%3?null:date(-1),createdAt:date(-n/10)});}
 for(let i=0;i<60;i++){const proofId=uid(6,i),views=await prisma.proofView.count({where:{proofId}}),bookmarks=await prisma.proofSave.count({where:{proofId}});await ensure('proofMetric',{proofId},{proofId,views,bookmarks,shares:0},{proofId});}
 await checkpoint();console.log('Demo seeded: 30 builders, 60 proofs, 4 companies, 16 jobs, 40 applications, 8 challenges, 12 conversations. Existing edits preserved.');
}
