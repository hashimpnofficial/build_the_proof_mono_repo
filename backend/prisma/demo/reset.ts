import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { prisma } from '../../src/lib/prisma.js';
import { guard, manifest, root } from './seed.js';
import type { Manifest } from './seed.js';
async function reset(){
 guard();if(!process.argv.includes('--confirm-reset-demo'))throw Error('Reset needs --confirm-reset-demo. It removes only records registered by this demo seed.');
 const state:Manifest=await manifest(),storageRoot=path.resolve('.storage');
 for(const object of state.objects){const target=path.resolve(storageRoot,object.key);if(!target.startsWith(storageRoot+path.sep))throw Error('Unsafe storage path');}
 type Delegate={findFirst(args:unknown):Promise<unknown>;deleteMany(args:unknown):Promise<unknown>};
 const models=Prisma.dmmf.datamodel.models;
 // Refuse to cascade into records created outside the seed manifest.
 for(const parent of models){const parentKey=parent.name[0]!.toLowerCase()+parent.name.slice(1),owned=state.records.filter(r=>r.model===parentKey&&typeof r.where.id==='string').map(r=>r.where.id);if(!owned.length)continue;
  for(const child of models)for(const field of child.fields){if(field.type!==parent.name||field.relationFromFields?.length!==1||field.relationToFields?.[0]!=='id')continue;
   if(['AuthCredential','RefreshToken','PasswordResetToken'].includes(child.name))continue;
   const key=child.name[0]!.toLowerCase()+child.name.slice(1),registered=state.records.filter(r=>r.model===key).map(r=>r.where);
   const external=await (prisma as unknown as Record<string,Delegate>)[key]!.findFirst({where:{[field.relationFromFields[0]!]:{in:owned},...(registered.length?{NOT:{OR:registered}}:{})}});
   if(external)throw Error(`Reset refused: non-seeded ${child.name} references demo ${parent.name}. Remove or export that record first.`);
  }
 }
 await prisma.$transaction(async tx=>{for(const record of [...state.records].reverse())await (tx as unknown as Record<string,Delegate>)[record.model]!.deleteMany({where:record.where});},{timeout:60000});
 for(const o of state.objects){for(const suffix of ['', '.meta.json'])await unlink(path.resolve(storageRoot,o.key)+suffix).catch(e=>{if(e.code!=='ENOENT')throw e;});}
 const accounts=state.accounts.length;await unlink(path.join(root,'.state/manifest.json')).catch(()=>{});console.log(`Removed manifest-owned demo records and media for ${accounts} accounts. Other records preserved.`);
}
reset().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>prisma.$disconnect());
