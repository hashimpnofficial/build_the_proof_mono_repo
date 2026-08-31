"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Bell, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { portalConfig } from "@/lib/navigation";
import { publicAppHref } from "@/lib/role-apps";
import { useAuthProfile } from "@/lib/data";
import { logout } from "@/lib/api/client";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";

export function PortalShell({ children }: { children: React.ReactNode }) {
  const config = portalConfig; const pathname = usePathname(); const [open,setOpen]=useState(false);
  const { profile } = useAuthProfile();
  const initials = profile?.initials || "?";
  const name = profile?.name || "Signed out";

  async function handleSignOut() {
    await logout();
    window.location.assign(publicAppHref("/login"));
  }

  if (!profile) {
    return <main className="fullscreen-login">{children}</main>;
  }

  if (profile.onboardingCompletedAt === null) {
    return <main className="fullscreen-login"><OnboardingFlow profile={profile} /></main>;
  }

  return <div className="portal" style={{"--portal-accent":config.accent} as React.CSSProperties}>
    <aside className={`sidebar ${open?"open":""}`} aria-label={`${config.label} navigation`}>
      <Link className="brand" href={`${config.base}/dashboard`}>
        <span className="brand-mark"><ShieldCheck size={20}/></span>
        <span className="brand-text">Build The Proof</span>
      </Link>
      <div className="portal-chip"><span className="chip-text">{config.label}</span></div>
      <nav className="side-nav">
        {config.nav.map(([label,path,Icon])=>{
          const href=`${config.base}/${path}`; 
          const active=pathname===href||pathname.startsWith(`${href}/`); 
          return <Link onClick={()=>setOpen(false)} key={path} className={`side-link ${active?"active":""}`} href={href}>
            <span className="side-icon"><Icon size={18}/></span>
            <span className="side-label">{label}</span>
          </Link>
        })}
      </nav>
      <div className="sidebar-bottom">
        <button type="button" className="side-link" style={{ width: "100%", border: "none", background: "none", cursor: "pointer", textAlign: "left" }} onClick={handleSignOut}>
          <span className="avatar" style={{ flexShrink: 0 }}>{initials}</span>
          <span className="side-label" style={{flex:1}}>{name}</span>
          <span className="side-label"><LogOut size={15}/></span>
        </button>
      </div>
    </aside>
    <div className="portal-main"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-side-toggle" onClick={()=>setOpen(!open)} aria-label="Toggle sidebar">{open?<X size={19}/>:<Menu size={19}/>}</button><span className="breadcrumb">Workspace / {pathname.split("/").filter(Boolean).slice(1).join(" / ") || "dashboard"}</span></div><div className="topbar-right"><button className="btn btn-secondary btn-sm" type="button" onClick={handleSignOut}>Sign out</button><Link className="icon-button" aria-label="Notifications" href="/user/notifications"><Bell size={18}/></Link><span className="avatar">{initials}</span></div></header><main id="main-content" className="portal-content">{children}</main></div>
  </div>;
}
