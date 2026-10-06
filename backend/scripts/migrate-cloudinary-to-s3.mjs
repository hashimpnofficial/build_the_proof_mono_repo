import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { createHash, randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';

const apply = process.argv.includes('--apply');
const sourceBucket = process.argv.find(a => a.startsWith('--source-bucket='))?.slice(16);
if (!sourceBucket) throw new Error('Provide --source-bucket=<legacy StorageObject.bucket>. Default is inventory only; --apply copies and updates references.');
for (const name of ['DATABASE_URL','CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET','S3_ENDPOINT','S3_REGION','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY']) {
  if (!process.env[name]) throw new Error(`Missing ${name}`);
}
if (sourceBucket === process.env.S3_BUCKET) throw new Error('Source and target buckets must differ.');
cloudinary.config({cloud_name:process.env.CLOUDINARY_CLOUD_NAME,api_key:process.env.CLOUDINARY_API_KEY,api_secret:process.env.CLOUDINARY_API_SECRET,secure:true});
const prisma = new PrismaClient();
const s3 = new S3Client({endpoint:process.env.S3_ENDPOINT,region:process.env.S3_REGION,forcePathStyle:process.env.S3_FORCE_PATH_STYLE==='true',credentials:{accessKeyId:process.env.S3_ACCESS_KEY_ID,secretAccessKey:process.env.S3_SECRET_ACCESS_KEY}});
const digest = data => createHash('sha256').update(data).digest('hex');
let cursor;let count=0;let failures=0;
try {
  for (;;) {
    const objects = await prisma.storageObject.findMany({where:{bucket:sourceBucket,status:'READY'},orderBy:{id:'asc'},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});
    if (!objects.length) break;
    for (const object of objects) {
      cursor=object.id;
      try {
        if (object.sizeBytes>100*1024*1024) throw new Error('Object exceeds bounded migration size');
        const asset = await cloudinary.api.resource(object.key,{resource_type:'raw'});
        const url=new URL(asset.secure_url);
        if (url.protocol!=='https:'||url.hostname!=='res.cloudinary.com') throw new Error('Unexpected source host');
        if (asset.bytes!==object.sizeBytes) throw new Error('Source size disagrees with database');
        if (!apply) { console.log(JSON.stringify({id:object.id,bytes:object.sizeBytes,mode:'inventory'}));count++;continue; }
        const response = await fetch(url,{signal:AbortSignal.timeout(120000)});
        if (!response.ok) throw new Error(`Source HTTP ${response.status}`);
        const chunks=[];let length=0;
        for await (const chunk of response.body) {length+=chunk.length;if(length>object.sizeBytes)throw new Error('Source exceeds declared size');chunks.push(chunk);}
        const data=Buffer.concat(chunks);
        if (data.length!==object.sizeBytes)throw new Error('Downloaded size mismatch');
        const checksum=digest(data);
        await s3.send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:object.key,Body:data,ContentType:object.mimeType}));
        const copied=await s3.send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:object.key}));
        const verified=await copied.Body.transformToByteArray();
        if(digest(verified)!==checksum)throw new Error('S3 checksum mismatch');
        const updated=await prisma.storageObject.updateMany({where:{id:object.id,bucket:sourceBucket,key:object.key,status:'READY'},data:{bucket:process.env.S3_BUCKET,checksum}});
        if(updated.count!==1)throw new Error('Reference changed during migration');
        console.log(JSON.stringify({id:object.id,bytes:object.sizeBytes,mode:'copied'}));count++;
      } catch { failures++;console.error(JSON.stringify({id:object.id,error:'Migration failed; source retained. Investigate credentials, sizes, and object existence.'})); }
    }
  }
  // The retired frontend uploader wrote image URLs directly into content blocks
  // without StorageObject rows. Convert those references into private, owned
  // evidence too, preserving the block identity and caption.
  let proofCursor;
  for (;;) {
    const proofs=await prisma.proof.findMany({orderBy:{id:'asc'},take:100,...(proofCursor?{cursor:{id:proofCursor},skip:1}:{})});
    if(!proofs.length)break;
    for(const proof of proofs){
      proofCursor=proof.id;
      if(!Array.isArray(proof.contentBlocks))continue;
      for(const block of proof.contentBlocks){
        if(!block||block.type!=='image'||block.objectId||typeof block.url!=='string')continue;
        let original;
        try{original=new URL(block.url);}catch{continue;}
        if(original.hostname!=='res.cloudinary.com')continue;
        try{
          const segments=original.pathname.split('/').filter(Boolean);
          if(segments[0]!==process.env.CLOUDINARY_CLOUD_NAME||segments[1]!=='image'||segments[2]!=='upload')throw new Error('Unexpected legacy asset path');
          const version=segments.findIndex((part,index)=>index>2&&/^v[0-9]+$/.test(part));
          const publicId=decodeURIComponent(segments.slice(version>=0?version+1:3).join('/')).replace(/\.[^/.]+$/,'');
          const asset=await cloudinary.api.resource(publicId,{resource_type:'image'});
          if(!asset.bytes||asset.bytes>25*1024*1024)throw new Error('Legacy image exceeds evidence size');
          if(!apply){console.log(JSON.stringify({proofId:proof.id,blockId:block.id,bytes:asset.bytes,mode:'legacy-image-inventory'}));count++;continue;}
          const source=new URL(asset.secure_url);
          if(source.protocol!=='https:'||source.hostname!=='res.cloudinary.com')throw new Error('Unexpected asset host');
          const response=await fetch(source,{signal:AbortSignal.timeout(120000)});
          if(!response.ok)throw new Error('Legacy image download failed');
          const chunks=[];let size=0;
          for await(const chunk of response.body){size+=chunk.length;if(size>asset.bytes)throw new Error('Legacy image size mismatch');chunks.push(chunk);}
          const bytes=Buffer.concat(chunks);
          if(bytes.length!==asset.bytes)throw new Error('Incomplete legacy image');
          const detected=await fileTypeFromBuffer(bytes);
          if(!detected||!['image/png','image/jpeg','image/webp'].includes(detected.mime))throw new Error('Unsupported legacy image format');
          const objectId=randomUUID(),key=`proof_evidence/${proof.id}/${objectId}/image.${detected.ext}`,checksum=digest(bytes);
          await s3.send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:key,Body:bytes,ContentType:detected.mime}));
          const copied=await s3.send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));
          if(digest(await copied.Body.transformToByteArray())!==checksum)throw new Error('Legacy image checksum mismatch');
          await prisma.$transaction(async tx=>{
            await tx.$queryRaw`SELECT id FROM proofs WHERE id = ${proof.id} FOR UPDATE`;
            const current=await tx.proof.findUniqueOrThrow({where:{id:proof.id}});
            const blocks=Array.isArray(current.contentBlocks)?current.contentBlocks:[];
            const index=blocks.findIndex(b=>b?.type==='image'&&!b.objectId&&b.url===block.url&&b.id===block.id);
            if(index<0)throw new Error('Legacy block changed during migration');
            await tx.storageObject.create({data:{id:objectId,key,bucket:process.env.S3_BUCKET,purpose:'PROOF_EVIDENCE',status:'READY',originalName:`image.${detected.ext}`,mimeType:detected.mime,sizeBytes:bytes.length,checksum,uploadedById:proof.ownerId,readyAt:new Date()}});
            const count=await tx.proofFile.count({where:{proofId:proof.id}});
            await tx.proofFile.create({data:{proofId:proof.id,objectId,kind:'FILE',label:typeof block.caption==='string'?block.caption.slice(0,120):'Project image',presentation:'IMAGE',sortOrder:count}});
            blocks[index]={id:typeof block.id==='string'?block.id:randomUUID(),type:'image',objectId,...(typeof block.caption==='string'?{caption:block.caption}:{})};
            await tx.proof.update({where:{id:proof.id},data:{contentBlocks:blocks}});
          });
          console.log(JSON.stringify({proofId:proof.id,blockId:block.id,objectId,mode:'legacy-image-copied'}));count++;
        }catch{failures++;console.error(JSON.stringify({proofId:proof.id,blockId:block.id,error:'Legacy image migration failed; original block and asset retained.'}));}
      }
    }
  }
} finally {await prisma.$disconnect();s3.destroy();}
console.log(JSON.stringify({count,failures,mode:apply?'apply':'inventory'}));
if(failures)process.exitCode=1;
