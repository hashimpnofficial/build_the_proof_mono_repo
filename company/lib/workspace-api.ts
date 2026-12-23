"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import { uploadMedia } from "./media-upload";
import { apiClient } from "./api/client";
import type { CompanyApplicationDto } from "@/types";

export interface PageResult<T>{data:T[];meta:{nextCursor:string|null;hasMore:boolean;totalCount?:number}}
/** A proof on Find Talent, with the builder who made it. */
export interface TalentProof {
  id:string;slug:string;title:string;thumbnailUrl:string|null;skillCategory:{id:string;name:string;slug:string}|null;metrics:{views:number};
  owner:{id:string;displayName:string;username:string|null;headline:string|null;avatarUrl:string|null};
}
export interface TalentCandidate {
  unavailable?:boolean;id:string;name:string;username:string;headline:string|null;location:string|null;avatarUrl:string|null;
  years:number;skills:{name:string;slug:string}[];saved:boolean;savedTag?:string|null;savedAt?:string|null;allowMessages?:boolean;proofCount:number;
  proofs:{id:string;slug:string;title:string;thumbnailUrl:string|null}[];
  availability?:"OPEN_TO_WORK"|"OPEN_TO_OFFERS"|"NOT_AVAILABLE"|null;profileType?:"STUDENT"|"EXPERIENCED"|null;
  topProof?:{title:string;line:string}|null;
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
  createdAt:string;updatedAt:string;resourceObjectIds:string[];coverObjectId?:string|null;coverUrl?:string|null;
  resources?:{objectId:string;url:string|null;filename:string;mimeType:string|null;sizeBytes:number|null}[];company?:{displayName:string;slug:string};_count?:{submissions:number;participants?:number;interests?:number};
}
export interface SubmissionDto {
  id:string;builderId:string;builder:{id:string;displayName:string;avatarUrl?:string|null};thumbnailUrl?:string|null;proofId:string;note:string;reviewNote:string|null;winnerRank:number|null;status:string;createdAt?:string;
  snapshot:NonNullable<CompanyApplicationDto["proofs"][number]["snapshot"]>&{title:string;summary:string};
}
export interface ConversationDto {
  id:string;companyId:string;builderId:string;updatedAt:string;unread:number;
  builder:{id:string;displayName:string;builderProfile:{headline:string|null;username:string}|null};
  company:{displayName:string};messages:MessageDto[];
}
export interface MessageDto {id:string;conversationId:string;senderId:string;text:string;clientMessageId:string;createdAt:string}
export interface CompanyMedia{coverObjectId?:string|null;coverUrl:string|null;gallery:{objectId:string;url:string|null}[];socialLinks:{label:string;url:string}[]}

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
export async function uploadWorkspaceFile(path:string,file:File,extra:Record<string,string>={}) { return uploadMedia(path,file,extra); }
export function csvCell(value:string){
  const safe=/^[=+@\-\t\r]/.test(value.trimStart())?("'"+value):value;
  return '"'+safe.replaceAll('"','""')+'"';
}

export function usePagedCollection<T extends {id:string}>(url:string,enabled=true,version=0) {
  const [items,setItems]=useState<T[]>([]),[cursor,setCursor]=useState<string|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[total,setTotal]=useState(0);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>{
    if(!enabled){setItems([]);setLoading(false);return;}
    const controller=new AbortController();active.current=controller;
    setItems([]);setCursor(null);setError('');setLoading(true);setBusy(false);
    apiClient(url,{signal:controller.signal}).then((r:PageResult<T>)=>{if(!controller.signal.aborted){setItems(r.data);setCursor(r.meta?.nextCursor??null);setTotal(r.meta?.totalCount??r.data.length);}})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[url,enabled,version]);
  async function more(){
    const controller=active.current;if(!cursor||busy||!controller)return;
    setBusy(true);setError('');
    try{const r:PageResult<T>=await apiClient(url+(url.includes('?')?'&':'?')+'cursor='+encodeURIComponent(cursor),{signal:controller.signal});
      if(!controller.signal.aborted){setItems(old=>Array.from(new Map([...old,...r.data].map(item=>[item.id,item])).values()));setCursor(r.meta.nextCursor);}
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load more.');}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  return {items,setItems,total,cursor,error,loading,busy,more};
}
