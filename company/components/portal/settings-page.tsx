"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bell, Building2, Globe, Link2, Lock, LogOut, User, UserMinus } from "@/lib/icons";
import { apiClient, logout } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import { publicAppHref } from "@/lib/role-apps";
import { CompanyProfileEditor } from "./profile-page";
import { TwoFactorCard } from "./two-factor-card";
import { EmailChangeCard } from "./email-change-card";
import { PhoneCard } from "./phone-card";
import { Feedback, InputField } from "./ui";
import { SettingsCard } from "./settings-card";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password-rule";
type Preferences={applications:boolean;messages:boolean;challenges:boolean;email:boolean};
const sections=[["company","Company information","Name, logo and address",Building2],["social","Social links","Photos and profiles",Link2],["security","Account and security","Your sign-in and account",Lock],["notifications","Notifications","What we tell you about",Bell],["visibility","Career visibility","Your public page",Globe]] as const;
const TOPICS=[["applications","New applications","When a candidate applies to a role."],["messages","Hiring messages","When you receive a hiring message."],["challenges","Challenge outcomes","When winners are selected for a challenge."],["email","Also send these by email","Turn off to keep updates in the app only."]] as const;
export function SettingsWorkspace(){
  const params=useSearchParams(),{auth,capabilities,data}=useWorkspace();
  // A user whose company was deleted has no company settings, only their account (BTP-QA-047).
  const hasCompany=Boolean(data.company),visibleSections=hasCompany?sections:sections.filter(([key])=>key==="security");
  const [section,setSection]=useState(params.get("section")??(hasCompany?"company":"security")),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState("");
  const prefs=useResource<{data:Preferences}>(capabilities.notifications?"/notification-preferences":null),[preferences,setPreferences]=useState<Preferences>({applications:true,messages:true,challenges:true,email:true});
  useEffect(()=>{if(prefs.data)setPreferences(prefs.data.data);},[prefs.data]);
  useEffect(()=>{if(params.get("section"))setSection(params.get("section")!);},[params]);
  async function password(e:React.FormEvent){e.preventDefault();const problem=passwordProblem(newPassword);if(problem){setError(problem);return;}setBusy(true);setError("");try{await apiClient("/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword("");setNewPassword("");setMessage("Password changed. Sign in again to continue.");await logout();window.location.assign(publicAppHref("/login"));}catch(e){setError(e instanceof Error?e.message:"Could not change password.");}finally{setBusy(false);}}
  const account=useResource<{data:{twoFactorEnabled:boolean;email:string;phone:string|null;signInMethods:{password:boolean}}}>("/auth/me");
  const [displayName,setDisplayName]=useState(auth.profile?.name??"");
  useEffect(()=>{if(auth.profile?.name)setDisplayName(auth.profile.name);},[auth.profile?.name]);
  async function rename(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await apiClient("/auth/me",{method:"PATCH",body:JSON.stringify({displayName})});setMessage("Name saved. It will update across the app on your next page load.");}catch(e){setError(e instanceof Error?e.message:"Could not save your name.");}finally{setBusy(false);}}
  const [exit,setExit]=useState<"DEACTIVATE"|"DELETE"|null>(null),[typed,setTyped]=useState(""),[exitPassword,setExitPassword]=useState("");
  const [deleteCo,setDeleteCo]=useState(false),[coName,setCoName]=useState("");
  async function deleteCompany(e:React.FormEvent){e.preventDefault();if(!data.company)return;setBusy(true);setError("");try{await apiClient("/companies/"+data.company.id,{method:"DELETE"});localStorage.removeItem("company-workspace-id");window.location.assign("/company/settings?section=security");}catch(err){setError(err instanceof Error?err.message:"The company could not be deleted.");setBusy(false);}}
  async function leave(e:React.FormEvent){e.preventDefault();if(!exit)return;setBusy(true);setError("");try{const body=JSON.stringify({confirmation:exit,...(exitPassword?{currentPassword:exitPassword}:{})});await apiClient(exit==="DEACTIVATE"?"/auth/deactivate":"/auth/me",{method:exit==="DEACTIVATE"?"POST":"DELETE",body});try{await logout();}catch{/* The server already ended the session. */}window.location.assign(exit==="DELETE"?publicAppHref("/"):publicAppHref("/login"));}catch(err){setError(err instanceof Error&&/owner/i.test(err.message)?err.message:"That did not work. Check your password, and note that a company owner must delete the company (see Delete company) before deleting their account.");setBusy(false);}}
  async function savePreferences(){setBusy(true);setError("");try{await apiClient("/notification-preferences",{method:"PATCH",body:JSON.stringify(preferences)});setMessage("Notification preferences saved.");}catch(e){setError(e instanceof Error?e.message:"Could not save preferences.");}finally{setBusy(false);}}
  const startExit=(kind:"DEACTIVATE"|"DELETE")=>{setExit(kind);setTyped("");setExitPassword("");};
  async function endSessions(){setBusy(true);try{await apiClient("/auth/logout-all",{method:"POST"});await logout();window.location.assign(publicAppHref("/login"));}catch(e){setError(e instanceof Error?e.message:"Could not end sessions.");setBusy(false);}}
  return <div className="wf-page"><header><h1 className="wf-title">Settings</h1><p className="wf-by">{data.company?`Your account, and how ${data.company.displayName} looks and works here.`:"Your account."}</p></header><Feedback message={error||prefs.error} error/><Feedback message={message}/><div className="settings-layout"><nav className="settings-navigation" aria-label="Settings sections">{visibleSections.map(([key,label,about,Icon])=><button className={section===key?"active":""} aria-current={section===key?"page":undefined} key={key} onClick={()=>{setSection(key);setMessage("");setError("");}}><Icon size={20}/><span><strong>{label}</strong><small>{about}</small></span></button>)}</nav><div className="settings-content">
  {section==="company"&&<CompanyProfileEditor compact/>}
  {section==="security"&&<div className="form-stack">
    <SettingsCard icon={User} tone="application" title="Account and security" description="Your name and the email you sign in with.">
      <form className="form-stack wf-narrow" onSubmit={rename}><InputField label="Your name" value={displayName} onChange={setDisplayName} required maxLength={80}/><div className="actions"><button className="btn" disabled={busy||displayName.trim().length<2||displayName===auth.profile?.name}>Save name</button></div></form>
      {account.data&&<div className="form-stack" style={{marginTop:24}}><EmailChangeCard email={account.data.data.email} hasPassword={account.data.data.signInMethods.password}/><PhoneCard phone={account.data.data.phone} onChanged={account.reload}/></div>}
      {account.error&&<div style={{marginTop:20}}><Feedback error message={account.error}/></div>}
    </SettingsCard>
    <SettingsCard icon={Lock} tone="proof" title="Password" description="Changing it signs you out on every device. If you sign in with Google, manage your password there.">
      <form className="form-stack" onSubmit={password}><div className="wf-halves"><InputField label="Current password" type="password" value={currentPassword} onChange={setCurrentPassword} required/><InputField label="New password" type="password" value={newPassword} onChange={setNewPassword} required hint={PASSWORD_HINT}/></div><div className="actions"><button className="btn" disabled={busy}>Change password</button></div></form>
    </SettingsCard>
    {account.data&&<TwoFactorCard enabled={account.data.data.twoFactorEnabled} hasPassword={account.data.data.signInMethods.password} onChanged={account.reload}/>}
    <SettingsCard icon={LogOut} tone="person" title="Sessions" description="Sign out of every device where you are signed in." action={<button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void endSessions()}>Sign out of all devices</button>}/>
    <SettingsCard icon={UserMinus} tone="danger" title="Leave the platform" description="Deactivate to pause your account (signing in again restores it), or delete it permanently." action={!exit&&<div className="actions"><button type="button" className="btn btn-secondary" onClick={()=>startExit("DEACTIVATE")}>Deactivate account</button><button type="button" className="btn btn-danger" onClick={()=>startExit("DELETE")}>Delete account</button></div>}>
      {exit&&<form className="form-stack wf-narrow" onSubmit={leave}><p>{exit==="DEACTIVATE"?"You will be signed out everywhere and your account is paused.":"Your personal details and every way to sign in are erased. If you own a company, delete the company first (see Delete company). This cannot be undone."}</p><InputField label={"Type "+exit+" to confirm"} value={typed} onChange={setTyped}/><InputField label="Your password (leave empty if you use Google)" type="password" value={exitPassword} onChange={setExitPassword}/><div className="actions"><button type="button" className="btn btn-secondary" onClick={()=>setExit(null)}>Cancel</button><button className={"btn"+(exit==="DELETE"?" btn-danger":"")} disabled={busy||typed!==exit}>{exit==="DEACTIVATE"?"Deactivate my account":"Delete my account forever"}</button></div></form>}
    </SettingsCard>
    {data.company?.yourRole==="OWNER"&&<SettingsCard icon={Building2} tone="danger" title="Delete company" description="Removes the company, closes its jobs and challenges, and ends everyone's access. Candidates and builders keep their own records. This cannot be undone." action={!deleteCo&&<button type="button" className="btn btn-danger" onClick={()=>{setDeleteCo(true);setCoName("");}}>Delete company</button>}>
      {deleteCo&&<form className="form-stack wf-narrow" onSubmit={deleteCompany}><InputField label={"Type "+data.company.displayName+" to confirm"} value={coName} onChange={setCoName}/><div className="actions"><button type="button" className="btn btn-secondary" onClick={()=>setDeleteCo(false)}>Cancel</button><button className="btn btn-danger" disabled={busy||coName.trim()!==data.company.displayName}>Delete this company forever</button></div></form>}
    </SettingsCard>}
  </div>}
  {section==="notifications"&&<SettingsCard icon={Bell} tone="challenge" title="Notifications" description="Choose which updates you receive. Everything shows in the bell; email is optional.">{capabilities.notifications?<><div className="notification-settings">{TOPICS.map(([key,label,about])=><label className="toggle-row" key={key}><div><strong>{label}</strong><p className="subtle">{about}</p></div><input type="checkbox" role="switch" checked={preferences[key]} onChange={e=>setPreferences(old=>({...old,[key]:e.target.checked}))}/></label>)}</div><button type="button" className="btn" disabled={busy||prefs.loading} onClick={savePreferences}>Save preferences</button></>:<p className="subtle">Notifications become available after the workspace migration is enabled.</p>}</SettingsCard>}
  {section==="social"&&<CompanyProfileEditor key="social" compact initialTab="media"/>}
  {section==="visibility"&&<CompanyProfileEditor key="visibility" compact initialTab="career"/>}
  </div></div></div>;
}
