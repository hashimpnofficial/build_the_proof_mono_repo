import {spawn} from 'node:child_process';
import {mkdirSync,openSync,writeFileSync,readFileSync,existsSync,cpSync,symlinkSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),cache=resolve(root,'.cache/qa-runtime');mkdirSync(cache,{recursive:true});
const mode=process.argv[2]??'start';if(!['dev','start'].includes(mode))throw Error('Usage: node qa/apps.mjs dev|start');
const processes=[];
const apps=process.argv[3]?[process.argv[3]]:['public','proof-builder','company'];
if(apps.some(app=>!['public','proof-builder','company'].includes(app)))throw Error('Unknown QA app');
for(const app of apps){
  const dir=resolve(root,app),standalone=resolve(dir,'.next/standalone');
  if(mode==='start'){
    // Windows dependency junctions need a directory junction in the local QA
    // package; Next's trace copier attempts a privileged symlink instead.
    if(process.platform==='win32'&&!existsSync(resolve(standalone,'node_modules')))symlinkSync(realpathSync(resolve(dir,'node_modules')),resolve(standalone,'node_modules'),'junction');
    cpSync(resolve(dir,'.next/static'),resolve(standalone,'.next/static'),{recursive:true});
    if(existsSync(resolve(dir,'public')))cpSync(resolve(dir,'public'),resolve(standalone,'public'),{recursive:true});
  }
  const ports={public:5001,'proof-builder':5002,company:5005};
  const args=mode==='start'?[resolve(standalone,'server.js')]:[resolve(root,'scripts/demo-app.mjs'),app,mode];
  const child=spawn(process.execPath,args,{cwd:dir,env:{...process.env,PORT:String(ports[app]),HOSTNAME:'127.0.0.1'},detached:true,windowsHide:true,stdio:['ignore',openSync(resolve(cache,app+'.log'),'a'),openSync(resolve(cache,app+'-error.log'),'a')]});
  child.unref();processes.push({app,pid:child.pid});
}
const state=resolve(cache,'apps.json'),previous=existsSync(state)?JSON.parse(readFileSync(state,'utf8')):[];
writeFileSync(state,JSON.stringify([...previous.filter(p=>!apps.includes(p.app)),...processes],null,2));console.log('QA apps started: '+apps.join(', '));
