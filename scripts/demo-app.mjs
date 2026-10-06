import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const app=process.argv[2],command=process.argv[3]??'dev';
const ports={public:5001,'proof-builder':5002,company:5005};
if(!(app in ports)||!['dev','build','start'].includes(command))throw Error('Usage: node scripts/demo-app.mjs public|proof-builder|company dev|build|start');
const cwd=resolve(import.meta.dirname,'..',app);
const env={...process.env,NEXT_PUBLIC_API_URL:'http://localhost:4000/api/v1',NEXT_PUBLIC_PUBLIC_APP_URL:'http://localhost:5001',NEXT_PUBLIC_PROOF_BUILDER_APP_URL:'http://localhost:5002',NEXT_PUBLIC_COMPANY_APP_URL:'http://localhost:5005'};
const args=[resolve(cwd,'node_modules/next/dist/bin/next'),command];if(command!=='build')args.push('--port',String(ports[app]));
const result=spawnSync(process.execPath,args,{cwd,env,stdio:'inherit'});process.exit(result.status??1);
