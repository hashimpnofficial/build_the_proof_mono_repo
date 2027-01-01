import type { StorageObject } from '@prisma/client';
import { cardPicture, pictureOf } from './card-picture.js';
import { inPageOrder, placedFiles } from './content-blocks.js';
import { websiteCard, type WebsiteLookup } from './website.js';
import { DOCUMENT_TYPES, pageShapes, previewPage, type Previewed } from './document-pages.js';
type MediaObject = Previewed & Partial<Pick<StorageObject, 'originalName' | 'sizeBytes'>>;
export type MediaResolver = ((id: string) => Promise<string | null>) & {
  fromObject?: (object: Pick<StorageObject, 'id' | 'key' | 'status'> | null) => Promise<string | null>;
  /** What a card shows for a file, by the file's id: see pictureOf. */
  card?: (id: string) => Promise<string | null>;
  /** True when documents are being turned into pages, so one without pages is on its way. */
  previews?: boolean;
  /** Pictures of a linked website. Missing when nothing takes them. */
  website?: WebsiteLookup;
};
/** The pages of a document, for a page that shows the proof itself. Null when the file is not a document. */
async function documentPreview(object: MediaObject | undefined, resolve: MediaResolver) {
  if (!object?.mimeType || !DOCUMENT_TYPES[object.mimeType]) return null;
  const pages = (await Promise.all(pageShapes(object).map(async ({ width, height }, index) => ({ url: await resolve.fromObject?.(previewPage(object, index + 1)) ?? null, width, height })))).filter(page => page.url);
  if (pages.length) return { status: 'READY' as const, pageCount: object.previewPageCount ?? pages.length, pages };
  return { status: !object.previewStatus && resolve.previews ? 'PENDING' as const : 'FAILED' as const, pageCount: null, pages: [] };
}
/** `pages` adds the page pictures of documents and the websites behind links. Lists leave it out: a card needs only one picture. */
export async function withProofMedia<T extends {files: {kind:string;objectId:string|null;url:string|null}[]}>(dto:T & {contentBlocks?:unknown;coverObjectId?:string|null},resolve:MediaResolver,loaded: {objectId:string|null;object?:MediaObject|null}[] = [],options: {pages?:boolean} = {}) {
  const objects = new Map(loaded.filter(file=>file.object).map(file=>[file.objectId,file.object!]));
  const urls = new Map<string,Promise<string|null>>();
  const urlFor = (id:string) => {
    let url=urls.get(id);
    if(!url){const object=objects.get(id);url=object&&resolve.fromObject?resolve.fromObject(object):resolve(id);urls.set(id,url);}
    return url;
  };
  // Schedule files and block media together so missing IDs share one batch.
  const [files,contentBlocks,coverUrl]=await Promise.all([
    Promise.all(dto.files.map(async file=>({...file,mimeType:file.objectId?objects.get(file.objectId)?.mimeType??null:null,filename:file.objectId?objects.get(file.objectId)?.originalName??null:null,sizeBytes:file.objectId?objects.get(file.objectId)?.sizeBytes??null:null,url:file.objectId?await urlFor(file.objectId):file.url,...(options.pages?{preview:await documentPreview(objects.get(file.objectId??''),resolve)}:{})}))),
    Array.isArray(dto.contentBlocks)?Promise.all(dto.contentBlocks.map(async block=>{
      if(block&&typeof block==='object'&&['image','video','file'].includes(block.type)&&typeof block.objectId==='string')return {...block,url:await urlFor(block.objectId)};
      if(block&&typeof block==='object'&&block.type==='grid'&&Array.isArray(block.items))return {...block,items:await Promise.all(block.items.map(async(item:{objectId:string})=>({...item,url:await urlFor(item.objectId)})))};
      if(options.pages&&resolve.website&&block&&typeof block==='object'&&block.type==='link'&&typeof block.url==='string')return {...block,site:await resolve.website(block.url)};
      return block;
    })):dto.contentBlocks,
    dto.coverObjectId?urlFor(dto.coverObjectId):null,
  ]);
  const shown=placedFiles(contentBlocks,files,dto.coverObjectId);
  const image=shown.find(file=>file.objectId&&file.url&&(file.mimeType?.startsWith('image/') ?? /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(file.url)));
  // The cover, or else the first image, or else the first document or video on the page. Its small picture once there is one.
  const main=objects.get((coverUrl?dto.coverObjectId:image?.objectId)??''),fullUrl=coverUrl??image?.url;
  const picture=fullUrl?main&&cardPicture(main):inPageOrder(contentBlocks,shown).map(file=>objects.get(file.objectId??'')).map(object=>object&&pictureOf(object)).find(Boolean);
  return {...dto,contentBlocks,files,thumbnailUrl:(picture&&await resolve.fromObject?.(picture))||fullUrl||await websiteCard(dto.contentBlocks,resolve.website)};
}
