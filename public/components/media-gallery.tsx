/* eslint-disable @next/next/no-img-element -- Private signed images require direct browser requests. */
"use client";
import { useEffect, useRef, useState } from "react";
import { UploadedVideoPlayer } from "@/components/proof-video";
import { isVideo } from "@/lib/video";
import { publicApiClient as apiClient } from "@/lib/api/client";

/** `page` makes it one page of a document; without it a fresh link would be to the document itself. */
export type GalleryFile = { page?: number; id?: string; objectId?: string | null; url: string | null; mimeType?: string | null; label?: string | null; filename?: string | null; presentation?: string; description?: string | null };
export function isImage(file: GalleryFile) { return file.mimeType ? file.mimeType.startsWith("image/") : file.presentation === "IMAGE" || /\.(png|jpe?g|webp)(?:\?|$)/i.test(file.url ?? ""); }
export function MediaImage({file,onOpen,thumbnail=false}:{file:GalleryFile;onOpen?:()=>void;thumbnail?:boolean}) {
  const [url,setUrl]=useState(file.url),[failed,setFailed]=useState(false),retried=useRef(false);
  useEffect(()=>{setUrl(file.url);setFailed(false);retried.current=false;},[file.url]);
  async function refresh(){if(!file.objectId||retried.current){setFailed(true);return;}retried.current=true;try{const result=await apiClient("/files/"+file.objectId+"/url"+(file.page?"?page="+file.page:""));setUrl(result.data.url);}catch{setFailed(true);}}
  useEffect(()=>{if(!file.url&&file.objectId)void refresh();},[file.objectId,file.url]); // eslint-disable-line react-hooks/exhaustive-deps
  return failed?<div className="media-unavailable">Image unavailable{!thumbnail&&<button type="button" className="btn btn-secondary" onClick={()=>{retried.current=false;setFailed(false);void refresh();}}>Retry image</button>}</div>:url?<img src={url} alt={file.label||file.filename||"Project image"} loading="lazy" onError={()=>void refresh()} onClick={onOpen}/>:<div className="media-unavailable" role="status">Loading image…</div>;
}
/** Full-screen viewer for a set of images. Arrow keys move, Escape closes, and focus returns to where it was. */
export function ImageLightbox({images,active,onActive}:{images:GalleryFile[];active:number|null;onActive:(index:number|null)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),previous=useRef<HTMLElement|null>(null);
  useEffect(()=>{if(active!==null){previous.current=document.activeElement as HTMLElement;dialog.current?.showModal();}else{dialog.current?.close();previous.current?.focus();}},[active!==null]); // eslint-disable-line react-hooks/exhaustive-deps
  const current=active===null?null:images[active],step=(by:number)=>onActive(((active??0)+by+images.length)%images.length);
  return <dialog ref={dialog} className="media-lightbox" aria-label="Proof image gallery" onCancel={e=>{e.stopPropagation();onActive(null);}} onClick={e=>{if(e.target===e.currentTarget)onActive(null);}} onKeyDown={e=>{if(e.key==="ArrowRight"&&images.length)step(1);if(e.key==="ArrowLeft"&&images.length)step(-1);}}><div className="media-lightbox-head"><span>{active===null?0:active+1} / {images.length}</span><button type="button" className="btn btn-secondary" onClick={()=>onActive(null)}>Close gallery</button></div>{current&&<><MediaImage file={current}/><p>{current.label||current.filename}{current.description&&" · "+current.description}</p><div className="action-row"><button type="button" className="btn btn-secondary" disabled={images.length<2} onClick={()=>step(-1)}>Previous image</button><button type="button" className="btn btn-secondary" disabled={images.length<2} onClick={()=>step(1)}>Next image</button></div></>}</dialog>;
}
export function MediaGallery({files}:{files:GalleryFile[]}) {
  const [resolved,setResolved]=useState(files);
  useEffect(()=>{let live=true;setResolved(files);void Promise.all(files.map(async file=>{if(!file.objectId||file.mimeType)return file;try{const r=await apiClient("/files/"+file.objectId+"/url");return {...file,url:r.data.url,mimeType:r.data.mimeType,filename:r.data.originalName};}catch{return file;}})).then(items=>{if(live)setResolved(items);});return()=>{live=false;};},[files]);
  const images=resolved.filter(isImage),videos=resolved.filter(f=>!isImage(f)&&isVideo(f)),[active,setActive]=useState<number|null>(null);
  return <><div className="media-gallery">{images.map((file,index)=><figure key={file.id??file.objectId??index}><button type="button" className="media-thumbnail" aria-label={"Open image "+(index+1)+(file.label?": "+file.label:"")} onClick={()=>setActive(index)}><MediaImage file={file} thumbnail/></button>{file.label&&<figcaption>{file.label}</figcaption>}</figure>)}</div>{videos.length>0&&<div className="media-videos">{videos.map((file,index)=><figure key={file.id??file.objectId??index}><UploadedVideoPlayer file={file}/>{(file.label||file.description)&&<figcaption>{file.label}{file.label&&file.description&&" · "}{file.description}</figcaption>}</figure>)}</div>}{resolved.filter(f=>!isImage(f)&&!isVideo(f)).map((file,index)=><EvidenceLink key={file.id??file.objectId??index} file={file}/>)}<ImageLightbox images={images} active={active} onActive={setActive}/></>;
}
function EvidenceLink({file}:{file:GalleryFile}) {
  const [url,setUrl]=useState(file.objectId?null:file.url),[error,setError]=useState("");
  async function resolve(){try{const r=await apiClient("/files/"+file.objectId+"/url");setUrl(r.data.url);}catch{setError("Evidence unavailable. Please retry.");}}
  return <div className="media-document">{url?<a className="text-link" href={url} target="_blank" rel="noreferrer">{file.label||file.filename||"Open evidence"} ↗</a>:<button type="button" className="btn btn-secondary" onClick={()=>void resolve()}>{file.label||file.filename||"Open evidence"}</button>}{error&&<p role="alert">{error}</p>}</div>;
}
/** A new signed address for a stored file; the one a page loaded with expires. */
export async function freshFileUrl(objectId:string):Promise<string>{const result=await apiClient("/files/"+objectId+"/url");return result.data.url;}
