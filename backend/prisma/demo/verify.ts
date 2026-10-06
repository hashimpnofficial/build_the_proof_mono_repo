import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { imageSize } from 'image-size';
import {pathToFileURL} from 'node:url';
import { prisma } from '../../src/lib/prisma.js';
import { guard, manifest, root, type DemoOptions } from './seed.js';
export async function verify(options:DemoOptions={}){
 guard(options);const state=await manifest(options);if(!state.records.length)throw Error('No demo seed manifest exists');
 const expected={user:42,builderProfile:30,proof:60,company:4,opportunity:16,application:40,companyChallenge:8,challengeSubmission:16,conversation:12,conversationMessage:72,savedTalent:24,proofSave:18,opportunitySave:12,challengeSave:6};
 const counts:Record<string,number>={};
 for(const [model,count] of Object.entries(expected)){const actual=state.records.filter(r=>r.model===model).length;if(actual!==count)throw Error(`${model}: expected ${count}, got ${actual}`);counts[model]=actual;}
 for(const model of new Set(state.records.map(record=>record.model))){const delegate=(prisma as unknown as Record<string,{count(args:unknown):Promise<number>}>)[model];const records=state.records.filter(record=>record.model===model);if(!delegate||await delegate.count({where:{OR:records.map(record=>record.where)}})!==records.length)throw Error('Seed records missing: '+model);}
 const assets=[];
 for(const o of state.objects){const file=path.resolve('.storage',o.key);await access(file);const bytes=await readFile(file),source=await readFile(path.join(root,'assets',o.asset));if(createHash('sha256').update(bytes).digest('hex')!==o.checksum||createHash('sha256').update(source).digest('hex')!==o.checksum)throw Error('Asset checksum mismatch: '+o.asset);const dim=imageSize(bytes);assets.push({file:o.asset,mimeType:'image/png',width:dim.width,height:dim.height,sizeBytes:(await stat(file)).size,checksum:o.checksum});}
 const owned=await prisma.proof.findMany({where:{id:{in:state.records.filter(r=>r.model==='proof').map(r=>String(r.where.id))}},include:{files:{include:{object:true}},metric:true,_count:{select:{views:true,saves:true}}}});
 for(const p of owned){if(!p.files.length||p.files.some(f=>f.object?.status!=='READY'))throw Error('Proof evidence missing: '+p.id);if(p.metric?.views!==p._count.views||p.metric?.bookmarks!==p._count.saves)throw Error('Metrics inconsistent: '+p.id);}
 const applicationProofs=await prisma.applicationProof.findMany({where:{applicationId:{in:state.records.filter(record=>record.model==='application').map(record=>String(record.where.id))}}});
 if(applicationProofs.length!==40||applicationProofs.some(record=>!record.consentedAt||!record.evidenceObjectIds.length||!(record.snapshot as {title?:string}).title))throw Error('Application proof snapshot or consent missing');
 const {writeFile}=await import('node:fs/promises');await writeFile(path.join(root,'assets/manifest.json'),JSON.stringify({source:'Authored project artwork and generated fictional workplace imagery',assets},null,2));
 console.log(JSON.stringify({counts,storedImages:assets.length,referenceDate:state.referenceDate,checks:'relationships enforced by PostgreSQL; evidence READY; assets and metrics verified'},null,2));
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
