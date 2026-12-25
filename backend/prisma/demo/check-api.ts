import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { guard, uid, stateDirectory } from './seed.js';
type DemoRow={id:string;type:string;status:string;thumbnailUrl:string;imageUrl:string;owner:{username:string;avatarUrl:string};proofs:unknown[]};
const base='http://localhost:4000/api/v1';
async function call<T=DemoRow[]>(url:string,token?:string,method='GET',body?:unknown,status=200){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.equal(r.status,status,method+' '+url+' '+JSON.stringify(data));return data as {data:T;meta:{nextCursor:string|null}};}
async function login(email:string){return (await call<{accessToken:string}>('/auth/login',undefined,'POST',{email,password:process.env.SEED_PASSWORD})).data.accessToken as string;}
async function all(url:string,token?:string){const rows:DemoRow[]=[];let cursor:string|null=null;do{const r:{data:DemoRow[];meta:{nextCursor:string|null}}=await call(url+(cursor?'&cursor='+encodeURIComponent(cursor):''),token);rows.push(...r.data);cursor=r.meta.nextCursor;}while(cursor);return rows;}
async function check(){guard();const builder=await login('builder1@demo.test'),other=await login('builder2@demo.test'),company=await login('orbit-commerce-owner@demo.test'),empty=await login('builder30@demo.test');
 const proofSeedIds=new Set(Array.from({length:60},(_,i)=>uid(6,i)));
 const proofs=await all('/public/proofs?limit=7');assert.equal(proofs.filter(p=>proofSeedIds.has(p.id)).length,43);assert.equal(new Set(proofs.map(p=>p.id)).size,proofs.length);assert.ok(proofs.every(p=>['PUBLISHED','FEATURED'].includes(p.status)&&p.owner.avatarUrl));
 // Every seeded proof has an image cover; a proof the QA suite publishes with only video or links has none, by design.
 assert.ok(proofs.filter(p=>proofSeedIds.has(p.id)).every(p=>p.thumbnailUrl));
 const portfolio=await all('/public/builders/aisha-patel/proofs?limit=1');assert.equal(portfolio.filter(p=>proofSeedIds.has(p.id)).length,2);assert.ok(portfolio.every(p=>p.owner.username==='aisha-patel'));
 await call('/public/proofs/demo-project-25',undefined,'GET',undefined,404);await call('/public/proofs/demo-project-49',undefined,'GET',undefined,404);await call('/public/builders/samira-khan',undefined,'GET',undefined,404);
 const media=await fetch(proofs.find(p=>proofSeedIds.has(p.id))!.thumbnailUrl);assert.equal(media.status,200);assert.match(media.headers.get('content-type')??'',/^image\/(webp|png)$/);/* The small card picture, or the seeded PNG until it is made. */assert.equal(media.headers.get('cross-origin-resource-policy'),'cross-origin');assert.ok((await media.arrayBuffer()).byteLength>1000);
 const bookmarks=await all('/bookmarks?limit=3',builder);assert.equal(bookmarks.length,16);assert.equal(new Set(bookmarks.map(x=>x.type+x.id)).size,16);assert.ok(bookmarks.every(x=>x.imageUrl&&x.type!=='challenge'));
 // Builders no longer see challenges among their bookmarks, but the saved ones are kept.
 assert.equal((await all('/bookmarks?type=challenge&limit=3',builder)).length,3);
 // App-created saves and applications are additional data; this smoke does not delete them.
 assert.equal((await all('/bookmarks?limit=3',builder)).length,16);await call('/bookmarks?cursor=invalid',builder,'GET',undefined,422);await call('/bookmarks',company,'GET',undefined,403);
 await call('/companies/'+uid(11,0)+'/talent',builder,'GET',undefined,403);await call('/applications/'+uid(16,0),other,'GET',undefined,404);
 const application=(await call<DemoRow>('/applications/'+uid(16,0),builder)).data;assert.ok(!('notes' in application));assert.ok(application.proofs.length>0);
 assert.equal((await call('/proofs?limit=20',empty)).data.length,0);assert.equal((await call('/applications?limit=20',empty)).data.length,0);assert.equal((await call('/bookmarks',empty)).data.length,0);
 assert.ok((await all('/companies/'+uid(11,0)+'/talent?limit=3',company)).length>=20);const companyApplications=await all('/companies/'+uid(11,0)+'/applications?limit=3',company),seedIds=new Set(Array.from({length:40},(_,i)=>uid(16,i)));assert.equal(companyApplications.filter(row=>seedIds.has(row.id)).length,16);
 const result={date:new Date().toISOString(),publicProofs:proofs.length,primaryPortfolio:portfolio.length,primaryBookmarks:bookmarks.length,companyApplications:companyApplications.length,checks:['visibility','portfolio owner isolation','signed images','bookmark pagination','role and ownership guards','private application notes','empty account','company talent and application pagination']};await writeFile(stateDirectory({stateNamespace:'rehearsal'})+'/api-check.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
check().catch(e=>{console.error(e);process.exitCode=1;});
