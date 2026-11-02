import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),target=resolve(root,'backend/.env.demo');
if(!existsSync(target)){
  writeFileSync(target,readFileSync(resolve(root,'backend/.env.demo.example'),'utf8')+'\nSEED_PASSWORD='+randomBytes(24).toString('base64url')+'\n');
  console.log('Created ignored local QA credentials.');
}else console.log('Using existing ignored local fixture credentials.');
