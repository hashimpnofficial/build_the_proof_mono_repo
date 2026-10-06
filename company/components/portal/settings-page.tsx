"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bell, Building2, Globe, Lock, MapPin, Users } from "@/lib/icons";
import { apiClient, logout } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import { publicAppHref } from "@/lib/role-apps";
import { CompanyProfileEditor } from "./profile-page";
import { OfficesPage, TeamPage } from "./legacy-pages";
import { Feedback, InputField, Panel } from "./ui";
type Preferences={applications:boolean;messages:boolean;challenges:boolean};
const sections=[["company","Company information",Building2],["security","Account and security",Lock],["notifications","Notifications",Bell],["team","Team members",Users],["offices","Offices",MapPin],["visibility","Career visibility",Globe]] as const;
export function SettingsWorkspace(){
  const params=useSearchParams(),{data,auth,capabilities}=useWorkspace();
  const [section,setSection]=useState(params.get("section")??"company"),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState("");
  const prefs=useResource<{data:Preferences}>(capabilities.notifications?"/notification-preferences":null),[preferences,setPreferences]=useState<Preferences>({applications:true,messages:true,challenges:true});
  useEffect(()=>{if(prefs.data)setPreferences(prefs.data.data);},[prefs.data]);
  useEffect(()=>{if(params.get("section"))setSection(params.get("section")!);},[params]);
  async function password(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await apiClient("/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword("");setNewPassword("");setMessage("Password changed. Sign in again to continue.");await logout();window.location.assign(publicAppHref("/login"));}catch(e){setError(e instanceof Error?e.message:"Could not change password.");}finally{setBusy(false);}}
  async function savePreferences(){setBusy(true);setError("");try{await apiClient("/notification-preferences",{method:"PATCH",body:JSON.stringify(preferences)});setMessage("Notification preferences saved.");}catch(e){setError(e instanceof Error?e.message:"Could not save preferences.");}finally{setBusy(false);}}
  const pageProps={data,profile:auth.profile!};
  return <div className="page-stack"><div className="page-header"><div><h1>Settings</h1><p className="subtle">Manage your company account, access, and preferences.</p></div></div><Feedback message={error||prefs.error} error/><Feedback message={message}/><div className="settings-layout"><nav className="settings-navigation" aria-label="Settings sections">{sections.map(([key,label,Icon])=><button className={section===key?"active":""} aria-current={section===key?"page":undefined} key={key} onClick={()=>{setSection(key);setMessage("");setError("");}}><Icon size={20}/>{label}</button>)}</nav><div className="settings-content">
  {section==="company"&&<CompanyProfileEditor compact/>}
  {section==="security"&&<div className="form-stack"><Panel title="Account and security" description="Manage your sign-in credentials and sessions."><p className="security-email"><strong>Email address</strong><span>{auth.profile?.email}</span></p><form className="form-stack" onSubmit={password}><InputField label="Current password" type="password" value={currentPassword} onChange={setCurrentPassword} required/><InputField label="New password" type="password" value={newPassword} onChange={setNewPassword} required hint="Use at least 8 characters with a lowercase letter and an uppercase letter, number, or symbol."/><button className="btn" disabled={busy}>Change password</button><p className="tiny">Accounts that use Google sign-in should manage their password with Google.</p></form></Panel><Panel title="Sessions"><p className="subtle">Sign out of every device that has an active session.</p><button className="btn btn-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{await apiClient("/auth/logout-all",{method:"POST"});await logout();window.location.assign(publicAppHref("/login"));}catch(e){setError(e instanceof Error?e.message:"Could not end sessions.");setBusy(false);}}}>Sign out of all devices</button></Panel></div>}
  {section==="notifications"&&<Panel title="Notifications" description="Choose which in-app updates you receive.">{capabilities.notifications?<><div className="notification-settings">{(["applications","messages","challenges"] as const).map(key=><label className="toggle-row" key={key}><div><strong>{key==="applications"?"New applications":key==="messages"?"Hiring messages":"Challenge outcomes"}</strong><p className="tiny">{key==="applications"?"When a candidate applies to a role.":key==="messages"?"When you receive a hiring message.":"When winners are selected for a challenge."}</p></div><input type="checkbox" role="switch" checked={preferences[key]} onChange={e=>setPreferences(old=>({...old,[key]:e.target.checked}))}/></label>)}</div><button className="btn" disabled={busy||prefs.loading} onClick={savePreferences}>Save preferences</button></>:<p className="subtle">Notifications become available after the workspace migration is enabled.</p>}</Panel>}
  {section==="team"&&<TeamPage {...pageProps}/>}
  {section==="offices"&&<OfficesPage {...pageProps}/>}
  {section==="visibility"&&<CompanyProfileEditor key="visibility" compact initialTab="career"/>}

  </div></div></div>;
}
