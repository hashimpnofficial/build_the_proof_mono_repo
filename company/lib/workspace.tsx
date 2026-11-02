"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { apiClient, ApiError } from "./api/client";
import { emptyAppData, useAuthProfile, type AppData } from "./data";
import type { CompanyDto } from "@/types";

export interface Capabilities { talent: boolean; savedTalent: boolean; challenges: boolean; messages: boolean; media: boolean; notifications: boolean }
const noCapabilities: Capabilities = { talent:false,savedTalent:false,challenges:false,messages:false,media:false,notifications:false };
type Workspace = { auth: ReturnType<typeof useAuthProfile>; data:AppData; companies:CompanyDto[]; hasMoreCompanies:boolean; loadingCompanies:boolean; loadMoreCompanies:()=>Promise<void>; capabilities:Capabilities; loading:boolean; error:string|null; sectionErrors:string[]; selectCompany:(id:string)=>void; refresh:()=>void };
const Context = createContext<Workspace|null>(null);
async function firstPage<T>(path:string, signal:AbortSignal):Promise<T[]> {
  return (await apiClient(path,{signal})).data as T[];
}
export function WorkspaceProvider({children}:{children:React.ReactNode}) {
  const auth=useAuthProfile(), pathname=usePathname();
  const [data,setData]=useState<AppData>(emptyAppData),[companies,setCompanies]=useState<CompanyDto[]>([]);
  const [companyId,setCompanyId]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null),[revision,setRevision]=useState(0);
  const [sectionErrors,setSectionErrors]=useState<string[]>([]),[capabilities,setCapabilities]=useState(noCapabilities);
  const [companyCursor,setCompanyCursor]=useState<string|null>(null),[loadingCompanies,setLoadingCompanies]=useState(false);
  const generation=useRef(0);
  useEffect(()=>{const clear=()=>{generation.current++;setData(emptyAppData);setCompanies([]);setCompanyCursor(null);setCapabilities(noCapabilities);};window.addEventListener('session-ended',clear);return()=>window.removeEventListener('session-ended',clear);},[]);
  async function loadMoreCompanies(){
    if(!companyCursor||loadingCompanies)return;
    const current=generation.current;setLoadingCompanies(true);
    try{
      const page=await apiClient('/companies?limit=100&cursor='+encodeURIComponent(companyCursor));
      if(current!==generation.current)return;
      setCompanies(old=>[...old,...(page.data as CompanyDto[]).filter(c=>!old.some(o=>o.id===c.id))]);setCompanyCursor(page.meta.nextCursor??null);
    }catch(e){if(current===generation.current)setSectionErrors(old=>[...old,e instanceof Error?e.message:'Could not load more companies.']);}
    finally{if(current===generation.current)setLoadingCompanies(false);}
  }
  const refresh=useCallback(()=>setRevision(n=>n+1),[]);
  const selectCompany=useCallback((id:string)=>{localStorage.setItem("company-workspace-id",id);setData(emptyAppData);setCapabilities(noCapabilities);setCompanyId(id);},[]);
  useEffect(()=>{
    if(!auth.profile){setLoading(auth.loading);return;}
    let cancelled=false;const controller=new AbortController();const current=++generation.current;setLoadingCompanies(false);
    setLoading(true);setError(null);
    (async()=>{
      try {
        const membershipPage=await apiClient('/companies?limit=100',{signal:controller.signal});
        const memberships=membershipPage.data as CompanyDto[];
        const preferred=companyId||localStorage.getItem("company-workspace-id");
        let selected=memberships.find(c=>c.id===preferred)??null;
        if(!selected&&preferred){
          try{selected=(await apiClient('/companies/'+encodeURIComponent(preferred),{signal:controller.signal})).data as CompanyDto;memberships.push(selected);}
          catch(e){if(!(e instanceof ApiError&&[403,404].includes(e.status)))throw e;}
        }
        selected??=memberships[0]??null;
        if(cancelled||current!==generation.current)return;
        setCompanies(memberships);
        setCompanyCursor(membershipPage.meta.nextCursor??null);
        if(!selected){setData(emptyAppData);setCapabilities(noCapabilities);return;}
        const fresh:AppData={...emptyAppData,company:selected};
        const failures:string[]=[];
        const requests:Array<[keyof Omit<AppData,"company">,string]>= [["skillCategories","/skill-categories?limit=100"],["skills","/skills?limit=100"]];
        const base="/companies/"+selected.id, section=pathname.split("/")[2];
        if(["profile","settings","offices","opportunities"].includes(section??""))requests.push(["offices",base+"/offices"]);
        if(["team","settings"].includes(section??""))requests.push(["members",base+"/members"],["invites",base+"/invites"]);
        if(section==="profile")requests.push(["opportunities",base+"/opportunities?status=PUBLISHED&limit=3"]);
        if(section==="challenges"||section==="talent"||section==="saved-talent")requests.push(["opportunities",base+"/opportunities?status=PUBLISHED&limit=100"]);
        // Applications fetch their own filtered, paginated list.
        await Promise.all(requests.map(async([key,path])=>{
          try {const rows=await firstPage(path,controller.signal);Object.assign(fresh,{[key]:rows});}
          catch(e){if(!(e instanceof ApiError&&e.status===403))failures.push("Could not load "+key+".");}
        }));
        const caps=await apiClient(base+"/capabilities",{signal:controller.signal}).then(r=>r.data as Capabilities);
        if(!cancelled&&current===generation.current){setData(fresh);setSectionErrors(failures);setCapabilities(caps);}
      } catch(e){if(!cancelled&&current===generation.current)setError(e instanceof Error?e.message:"Could not load your workspace.");}
      finally{if(!cancelled&&current===generation.current)setLoading(false);}
    })();
    return()=>{cancelled=true;generation.current=current+1;controller.abort();};
  },[auth.profile,auth.loading,companyId,pathname,revision]); // Identity is stable across session refreshes.
  return <Context.Provider value={{auth,data,companies,hasMoreCompanies:!!companyCursor,loadingCompanies,loadMoreCompanies,capabilities,loading,error,sectionErrors,selectCompany,refresh}}>{children}</Context.Provider>;
}
export function useWorkspace(){const value=useContext(Context);if(!value)throw new Error("WorkspaceProvider is required");return value;}
export const canRecruit=(company:CompanyDto)=>["OWNER","ADMIN","RECRUITER"].includes(company.yourRole??"");
export const canAdmin=(company:CompanyDto)=>["OWNER","ADMIN"].includes(company.yourRole??"");
