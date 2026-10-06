// Explicit opt-in for the requested Supabase demo dataset. Local reset stays guarded.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {prisma} from '../../src/lib/prisma.js';
import {run,guard,targetFingerprint,stateDirectory,root} from './seed.js';
import {verify} from './verify.js';
const fingerprint=targetFingerprint();
const options={hostedTarget:process.argv.find(arg=>arg.startsWith('--target='))?.slice(9)??''};
async function main(){
 if(!options.hostedTarget)throw Error('Supply the authorized --target fingerprint');
 guard(options);
 const receipt=JSON.parse(await readFile(path.join(root,'.state/hosted/hosted-upgrade.json'),'utf8')) as {passed:boolean;backupSha256:string};
 const backup=JSON.parse(await readFile(path.join(root,'.state/hosted/backup.json'),'utf8')) as {targetFingerprint:string;sha256:string};
 if(!receipt.passed||backup.targetFingerprint!==fingerprint||receipt.backupSha256!==backup.sha256)throw Error('Verified backup and hosted schema upgrade required');
 if(process.argv.includes('--seed'))await run(options);
 else if(!process.argv.includes('--verify'))throw Error('Use --seed or --verify');
 await verify(options);
 const companies=await prisma.company.count();
 const result={completedAt:new Date().toISOString(),targetFingerprint:fingerprint,backupSha256:backup.sha256,companiesTotal:companies,checks:'Complete seed manifest, foreign keys, assets, READY evidence and metrics verified'};
 await writeFile(path.join(stateDirectory(options),'verification.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}
main().catch(err=>{console.error(err instanceof Error?err.message:'Hosted demo seed failed');process.exitCode=1}).finally(()=>prisma.$disconnect());
