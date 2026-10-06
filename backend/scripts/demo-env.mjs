import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..');
const config=resolve(root,existsSync(resolve(root,'.env.demo'))?'.env.demo':'.env.demo.example');
for(const line of readFileSync(config,'utf8').split(/\r?\n/)){
  const match=line.match(/^([A-Z_]+)=(.*)$/);if(match)process.env[match[1]]=match[2];
}
const url=new URL(process.env.DATABASE_URL);
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!='/build_proof_demo')throw Error('Demo commands require the local build_proof_demo database');
const task=process.argv[2];
if(task==='start')process.env.LOCAL_DEMO='1';
const tasks={api:['node_modules/tsx/dist/cli.mjs','prisma/demo/check-api.ts'],check:['node_modules/tsx/dist/cli.mjs','prisma/demo/check-lifecycle.ts'],seed:['node_modules/tsx/dist/cli.mjs','prisma/seed-demo-content.ts'],verify:['node_modules/tsx/dist/cli.mjs','prisma/demo/verify.ts'],reset:['node_modules/tsx/dist/cli.mjs','prisma/demo/reset.ts'],start:['node_modules/tsx/dist/cli.mjs','src/index.ts'],migrate:['node_modules/prisma/build/index.js','migrate','deploy'],generate:['node_modules/prisma/build/index.js','generate']};
if(!tasks[task])throw Error('Unknown demo task');
const result=spawnSync(process.execPath,[...tasks[task],...process.argv.slice(3)],{cwd:root,env:process.env,stdio:'inherit'});process.exit(result.status??1);
