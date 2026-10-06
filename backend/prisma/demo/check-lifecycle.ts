import { spawnSync } from 'node:child_process';
import { unlink, access } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma.js';
import { guard, manifest, uid } from './seed.js';
function command(task:string,...args:string[]){return spawnSync(process.execPath,['scripts/demo-env.mjs',task,...args],{encoding:'utf8',env:process.env});}
async function check(){
 guard();if(!process.argv.includes('--confirm-reset-demo'))throw Error('Lifecycle check resets the seeded local demo. Pass --confirm-reset-demo.');
 const state=await manifest(),proof=await prisma.proof.findUniqueOrThrow({where:{id:uid(6,0)}}),credential=await prisma.authCredential.findUniqueOrThrow({where:{userId:uid(1,0)}});
 const sentinel=await prisma.user.create({data:{email:`lifecycle-${Date.now()}@demo.test`,displayName:'Lifecycle preservation check'}});
 try {
  await prisma.proof.update({where:{id:proof.id},data:{title:'Edited demo title retained'}});
  const media=state.objects[0]!;await unlink(path.resolve('.storage',media.key));
  const seeded=command('seed');assert.equal(seeded.status,0,seeded.stderr);await access(path.resolve('.storage',media.key));
  assert.equal((await prisma.proof.findUniqueOrThrow({where:{id:proof.id}})).title,'Edited demo title retained');
  assert.equal((await prisma.authCredential.findUniqueOrThrow({where:{userId:uid(1,0)}})).passwordHash,credential.passwordHash);
  assert.equal(await prisma.user.count({where:{id:{in:state.records.filter(r=>r.model==='user').map(r=>String(r.where.id))}}}),42);
  const external=await prisma.proofView.create({data:{proofId:proof.id,viewerHash:'lifecycle-external-child'}});
  const refused=command('reset','--confirm-reset-demo');assert.notEqual(refused.status,0);assert.match(refused.stderr,/Reset refused: non-seeded ProofView/);assert.ok(await prisma.proof.findUnique({where:{id:proof.id}}));
  await prisma.proofView.delete({where:{id:external.id}});
  const reset=command('reset','--confirm-reset-demo');assert.equal(reset.status,0,reset.stderr);assert.ok(await prisma.user.findUnique({where:{id:sentinel.id}}));assert.equal(await prisma.proof.findUnique({where:{id:proof.id}}),null);
  const restored=command('seed');assert.equal(restored.status,0,restored.stderr);const verified=command('verify');assert.equal(verified.status,0,verified.stderr);
  console.log('PASS: repeat seed preserves edits and password; missing image repaired; external child blocks reset; reset preserves unrelated user; reseed verifies complete dataset.');
 }finally{await prisma.user.deleteMany({where:{id:sentinel.id}});}
}
check().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
