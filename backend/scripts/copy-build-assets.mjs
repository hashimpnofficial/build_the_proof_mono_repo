import {cp,mkdir} from 'node:fs/promises';
await mkdir('dist/lib/data',{recursive:true});
await cp('src/lib/data','dist/lib/data',{recursive:true});
