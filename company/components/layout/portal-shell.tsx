/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import { ShellSkeleton } from "@/components/common/skeleton";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Bookmark, Briefcase, Building2, ChevronDown, LayoutDashboard, LogOut, Menu, MessageSquare, Plus, Search, Settings, Trophy, Users, X, Zap } from "@/lib/icons";
import { useWorkspace, WorkspaceProvider, canRecruit } from "@/lib/workspace";
import { publicAppHref } from "@/lib/role-apps";
import { logout, apiClient } from "@/lib/api/client";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";
import { Drawer, Skeleton } from "@/components/portal/ui";

const links=[
  {label:"Dashboard",path:"dashboard",icon:LayoutDashboard},
  {label:"Find Talent",path:"talent",icon:Search},
  {label:"Opportunities",path:"opportunities",icon:Briefcase},
  {label:"Post a Job",path:"opportunities/new",icon:Plus},
  {label:"Create Challenge",path:"challenges/new",icon:Zap,cap:"challenges"},
  {label:"Challenges",path:"challenges",icon:Trophy,cap:"challenges"},
  {label:"Applications",path:"applications",icon:Users},
  {label:"Saved Talent",path:"saved-talent",icon:Bookmark,cap:"savedTalent"},
  {label:"Company Profile",path:"profile",icon:Building2},
  {label:"Messages",path:"messages",icon:MessageSquare,cap:"messages"},
  {label:"Settings",path:"settings",icon:Settings},
] as const;
type Notification={id:string;title:string;href:string;readAt:string|null;createdAt:string};
export function PortalShell({children}:{children:React.ReactNode}){return <WorkspaceProvider><Shell>{children}</Shell></WorkspaceProvider>;}
function Shell({children}:{children:React.ReactNode}) {
  const {auth,data,companies,hasMoreCompanies,loadingCompanies,loadMoreCompanies,capabilities,selectCompany,loading,error,refresh}=useWorkspace(),pathname=usePathname(),router=useRouter();
  const [open,setOpen]=useState(false),[query,setQuery]=useState(""),[notifications,setNotifications]=useState<Notification[]>([]),[unread,setUnread]=useState(0),[showNotifications,setShowNotifications]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const profile=auth.profile,company=data.company;
  useEffect(()=>{setOpen(false);},[pathname]);
  useEffect(()=>{
    if(!capabilities.notifications)return;
    let cancelled=false;
    async function poll(){if(document.hidden)return;try{const r=await apiClient("/notifications?limit=20");if(!cancelled){setNotifications(r.data);setUnread(r.unread);}}catch{/* Retain the last successful notification list. */}}
    void poll();const timer=setInterval(poll,30000);return()=>{cancelled=true;clearInterval(timer);};
  },[capabilities.notifications,company?.id]);
  useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close();},[open]);
  const [logoutError,setLogoutError]=useState("");
  async function signOut(){try{setLogoutError("");await logout();window.location.assign(publicAppHref("/login"));}catch(e){setLogoutError(e instanceof Error?e.message:"Sign out failed. Retry.");}}
  if(auth.loading)return <ShellSkeleton label="Restoring your session"/>;
  if(auth.error)return <main id="main-content" className="fullscreen-login"><p role="alert">{auth.error}</p><button type="button" className="btn" onClick={auth.retry}>Retry</button></main>;
  if(error)return <main id="main-content" className="fullscreen-login"><p role="alert">{error}</p><button type="button" className="btn" onClick={refresh}>Retry</button></main>;
  if(!profile)return <div className="fullscreen-login">{children}</div>;
  if(profile.role==="company"&&profile.onboardingCompletedAt===null){
    if(loading)return <main id="main-content"><Skeleton/></main>;
    if(!company)return <main id="main-content" className="fullscreen-login"><OnboardingFlow/></main>;
  }
  const navigation=<>{logoutError&&<p role="alert">{logoutError}</p>}
    <Link className="workspace-brand" href="/company/dashboard"><span className="brand-symbol"><i/><i/><i/><i/></span><span>Build<br/>The Proof</span></Link>
    {company&&<div className="company-switcher"><span className="avatar company-avatar">{company.logoUrl?<img src={company.logoUrl} alt="" />:company.displayName.slice(0,1)}</span><div><strong>{company.displayName}</strong>{companies.length>1?<select aria-label="Select company" value={company.id} onChange={e=>selectCompany(e.target.value)}>{companies.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</select>:<small>Company workspace</small>}</div>{companies.length>1&&<ChevronDown size={16}/>}</div>}
    {hasMoreCompanies&&<button type="button" className="btn btn-secondary btn-sm" disabled={loadingCompanies} onClick={()=>void loadMoreCompanies()}>{loadingCompanies?'Loading companies…':'Load more companies'}</button>}
    <nav className="side-nav" aria-label="Company navigation">{links.map(item=>{
      if("cap" in item&&!capabilities[item.cap])return null;
      if(item.path==="messages"&&company&&!canRecruit(company))return null;
      const href="/company/"+item.path;
      const active=item.path==="talent"&&pathname.startsWith("/company/builders/")?true:item.path==="opportunities"?pathname===href||(/^\/company\/opportunities\/(?!new)/.test(pathname)):item.path==="challenges/new"?pathname===href:item.path==="challenges"?pathname===href||/^\/company\/challenges\/(?!new)/.test(pathname):pathname===href||pathname.startsWith(href+"/");
      return <Link key={item.path} href={href} className={"side-link"+(active?" active":"")} aria-current={active?"page":undefined} title={item.label} onClick={()=>setOpen(false)}><item.icon size={21} weight={active?"fill":"regular"}/><span>{item.label}</span></Link>;
    })}</nav>
    <div className="sidebar-bottom"><div className="sidebar-brand-panel"><strong>Hire.<br/>Build.<br/>Grow.</strong><small>Real skills.<br/>Real people.</small></div><button type="button" className="side-link account-button" onClick={signOut}><LogOut size={20}/><span>Sign out</span></button></div>
  </>;
  return <div className="portal company-workspace"><aside className="sidebar">{navigation}</aside><dialog ref={dialog} className="mobile-nav-dialog" onCancel={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setOpen(false);}}><button type="button" className="icon-button mobile-close" aria-label="Close navigation" onClick={()=>setOpen(false)}><X size={20}/></button>{navigation}</dialog><div className="portal-main"><header className="topbar"><button className="icon-button mobile-side-toggle" aria-label="Open navigation" aria-expanded={open} onClick={()=>setOpen(true)}><Menu size={21}/></button><form className="global-search" onSubmit={e=>{e.preventDefault();router.push("/company/talent?q="+encodeURIComponent(query));}}><Search size={21}/><input value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search talent" placeholder="Search talent, skills, or keywords…"/><kbd>Enter</kbd></form><div className="topbar-right">{capabilities.notifications&&<button type="button" className="notification-button" aria-label={unread+" unread notifications"} onClick={()=>setShowNotifications(true)}><Bell size={23}/>{unread>0&&<span className="notification-dot"/>}</button>}<div className="header-company">{company?.logoUrl&&<img src={company.logoUrl} alt=""/>}<strong>{company?.displayName??"Your workspace"}</strong></div><details className="account-menu"><summary aria-label="Account menu"><span className="avatar">{profile.initials}</span><ChevronDown size={15}/></summary><div><strong>{profile.name}</strong><Link href="/company/settings?section=security">Account settings</Link><button type="button" onClick={signOut}>Sign out</button></div></details></div></header><main id="main-content" className="portal-content">{children}</main></div>{showNotifications&&<Drawer title="Notifications" onClose={()=>setShowNotifications(false)}><Link className="btn btn-secondary btn-sm" href="/company/notifications" onClick={()=>setShowNotifications(false)}>View all notifications</Link>{unread>0&&<button type="button" className="btn btn-secondary btn-sm" onClick={async()=>{try{await apiClient("/notifications/read-all",{method:"POST"});}catch{return;}setNotifications(items=>items.map(n=>({...n,readAt:n.readAt??new Date().toISOString()})));setUnread(0);}}>Mark all as read</button>}{notifications.length?notifications.map(n=><button className={"notification-row"+(!n.readAt?" unread":"")} type="button" key={n.id} onClick={async()=>{try{await apiClient("/notifications/"+n.id+"/read",{method:"POST"});}catch{/* Marking it read is best effort; opening the notification must still work. */}setShowNotifications(false);router.push(n.href);setUnread(x=>Math.max(0,x-(!n.readAt?1:0)));}}><strong>{n.title}</strong><small>{new Date(n.createdAt).toLocaleString()}</small></button>):<p className="subtle">You’re all caught up.</p>}</Drawer>}</div>;
}
