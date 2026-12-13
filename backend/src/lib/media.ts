import type { StorageObject } from '@prisma/client';
type MediaObject = Pick<StorageObject, 'id' | 'key' | 'status'> & Partial<Pick<StorageObject, 'mimeType' | 'originalName' | 'sizeBytes'>>;
export type MediaResolver = ((id: string) => Promise<string | null>) & {fromObject?: (object: MediaObject | null) => Promise<string | null>};
export async function withProofMedia<T extends {files: {kind:string;objectId:string|null;url:string|null}[]}>(dto:T & {contentBlocks?:unknown},resolve:MediaResolver,loaded: {objectId:string|null;object?:MediaObject|null}[] = []) {
  const objects = new Map(loaded.filter(file=>file.object).map(file=>[file.objectId,file.object!]));
  const urls = new Map<string,Promise<string|null>>();
  const urlFor = (id:string) => {
    let url=urls.get(id);
    if(!url){const object=objects.get(id);url=object&&resolve.fromObject?resolve.fromObject(object):resolve(id);urls.set(id,url);}
    return url;
  };
  // Schedule files and image/video blocks together so missing IDs share one batch.
  const [files,contentBlocks]=await Promise.all([
    Promise.all(dto.files.map(async file=>({...file,mimeType:file.objectId?objects.get(file.objectId)?.mimeType??null:null,filename:file.objectId?objects.get(file.objectId)?.originalName??null:null,sizeBytes:file.objectId?objects.get(file.objectId)?.sizeBytes??null:null,url:file.objectId?await urlFor(file.objectId):file.url}))),
    Array.isArray(dto.contentBlocks)?Promise.all(dto.contentBlocks.map(async block=>{
      if(block&&typeof block==='object'&&(block.type==='image'||block.type==='video')&&typeof block.objectId==='string')return {...block,url:await urlFor(block.objectId)};
      return block;
    })):dto.contentBlocks,
  ]);
  const image=files.find(file=>file.objectId&&file.url&&(file.mimeType?.startsWith('image/') ?? /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(file.url)));
  return {...dto,contentBlocks,files,thumbnailUrl:image?.url??null};
}
