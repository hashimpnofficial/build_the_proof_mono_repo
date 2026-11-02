"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import { apiClient } from "./api/client";

export interface PageResult<T>{data:T[];meta:{nextCursor:string|null;hasMore:boolean;totalCount?:number}}
export interface TalentCandidate {
  unavailable?:boolean;id:string;name:string;username:string;headline:string|null;location:string|null;avatarUrl:string|null;
  years:number;skills:{name:string;slug:string}[];saved:boolean;savedTag?:string|null;allowMessages?:boolean;proofCount:number;
  proofs:{id:string;slug:string;title:string;thumbnailUrl:string|null}[];
}
export interface ChallengeBrief {
  type:string;category:string;skills:string[];objective:string;requirements:string;deliverables:string;
  criteria:string[];rewards:{rank:number;label:string;amount?:number;currency:string}[];location:string;experience:string;
}
export interface ChallengeDto {
  id:string;companyId:string;title:string;brief:ChallengeBrief;status:"DRAFT"|"UPCOMING"|"LIVE"|"SUBMISSIONS_CLOSED"|"JUDGING"|"RESULTS_ANNOUNCED"|"COMPLETED"|"ARCHIVED";
  visibility?: "PUBLIC" | "PRIVATE";
  format?: "STANDARD" | "SPRINT";
  linkedOpportunityId?: string | null;
  startsAt:string|null;deadline:string|null;resultsDueAt?:string|null;resultsDelayed?:boolean;
  publishedAt?:string|null;submissionsClosedAt?:string|null;resultsPublishedAt?:string|null;completedAt?:string|null;
  createdAt:string;updatedAt:string;resourceObjectIds:string[];
  resources?:{objectId:string;url:string|null}[];company?:{displayName:string;slug:string};_count?:{submissions:number;participants?:number;interests?:number};
}
export interface SubmissionDto {
  id:string;builderId:string;builder:{id:string;displayName:string};proofId:string;note:string;reviewNote:string|null;winnerRank:number|null;status:string;
  snapshot:{title:string;summary:string;description:string;files:{id:string;label:string|null;url:string|null;objectId:string|null}[]};
}
export interface ConversationDto {
  id:string;companyId:string;builderId:string;updatedAt:string;unread:number;
  builder:{id:string;displayName:string;builderProfile:{headline:string|null;username:string}|null};
  company:{displayName:string};messages:MessageDto[];
}
export interface MessageDto {id:string;conversationId:string;senderId:string;text:string;clientMessageId:string;createdAt:string}
export interface CompanyMedia{coverUrl:string|null;gallery:{objectId:string;url:string|null}[];socialLinks:{label:string;url:string}[]}

export function useResource<T>(url:string|null){
  const [data,setData]=useState<T|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(Boolean(url)),[version,setVersion]=useState(0);
  const reload=useCallback(()=>setVersion(n=>n+1),[]);
  useEffect(()=>{
    if(!url){setLoading(false);setData(null);return;}
    const controller=new AbortController();
    setLoading(true);setError("");setData(null);
    apiClient(url,{signal:controller.signal}).then(r=>{if(!controller.signal.aborted)setData(r as T);})
      .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Request failed.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[url,version]);
  return{data,error,loading,reload,setData};
}
export async function uploadWorkspaceFile(path:string,file:File,extra:Record<string,string>={}){
  const r=await apiClient(path+"/upload-url",{method:"POST",body:JSON.stringify({filename:file.name,mimeType:file.type,sizeBytes:file.size,...extra})});
  const upload=r.data;
  let response:Response;
  if(upload.uploadMethod==="POST"){
    const form=new FormData();Object.entries(upload.formData??{}).forEach(([key,value])=>form.append(key,String(value)));form.append("file",file);
    response=await fetch(upload.uploadUrl,{method:"POST",body:form});
  }else response=await fetch(upload.uploadUrl,{method:"PUT",headers:upload.requiredHeaders??{"Content-Type":file.type},body:file});
  if(!response.ok)throw new Error("Upload failed. Please try again.");
  return apiClient(path+"/"+upload.objectId+"/complete",{method:"POST",body:JSON.stringify(extra)});
}
export function csvCell(value:string){
  const safe=/^[=+@\-\t\r]/.test(value.trimStart())?("'"+value):value;
  return '"'+safe.replaceAll('"','""')+'"';
}

export function usePagedCollection<T extends {id:string}>(url:string) {
  const [items,setItems]=useState<T[]>([]),[cursor,setCursor]=useState<string|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>{
    const controller=new AbortController();active.current=controller;
    setItems([]);setCursor(null);setError('');setLoading(true);setBusy(false);
    apiClient(url,{signal:controller.signal}).then((r:PageResult<T>)=>{if(!controller.signal.aborted){setItems(r.data);setCursor(r.meta?.nextCursor??null);}})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[url]);
  async function more(){
    const controller=active.current;if(!cursor||busy||!controller)return;
    setBusy(true);setError('');
    try{const r:PageResult<T>=await apiClient(url+(url.includes('?')?'&':'?')+'cursor='+encodeURIComponent(cursor),{signal:controller.signal});
      if(!controller.signal.aborted){setItems(old=>Array.from(new Map([...old,...r.data].map(item=>[item.id,item])).values()));setCursor(r.meta.nextCursor);}
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load more.');}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  return {items,cursor,error,loading,busy,more};
}
