"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { publicAppHref } from "@/lib/role-apps";
import { apiClient,refreshAccessToken } from "@/lib/api/client";
export default function InvitePage(){
 const [token,setToken]=useState("");const [invite,setInvite]=useState<{companyDisplayName:string;email:string;role:string;expiresAt:string;requiresRegistration:boolean}|null>(null);const [signedIn,setSignedIn]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [done,setDone]=useState(false);
 useEffect(()=>{const t=new URLSearchParams(window.location.search).get("token")??"";setToken(t);if(!t){setError("The invitation link is missing its token.");return;}apiClient("/invites/"+encodeURIComponent(t)).then(r=>setInvite(r.data)).catch(e=>setError(e.message));refreshAccessToken().then(t=>setSignedIn(Boolean(t))).catch(e=>setError(e.message));},[]);
 async function accept(){setBusy(true);setError("");try{await apiClient("/invites/accept",{method:"POST",body:JSON.stringify({token})});setDone(true);}catch(e){setError(e instanceof Error?e.message:"Could not accept invitation.");}finally{setBusy(false);}}
 const next="/invite?token="+encodeURIComponent(token);
 return <main id="main-content" className="container" style={{maxWidth:520,paddingTop:80}}><div className="card card-pad"><h1>Company invitation</h1>{error&&<p role="alert">{error}</p>}{done?<><p role="status">You have joined {invite?.companyDisplayName}.</p><Link className="btn" href="/company/dashboard">Open company workspace</Link></>:invite?<><p>{invite.companyDisplayName} invited {invite.email} to join as {invite.role}.</p><p className="subtle">Expires {new Date(invite.expiresAt).toLocaleString()}. Sign in with the invited email address.</p>{signedIn?<button className="btn" disabled={busy} onClick={accept}>{busy?"Accepting?":"Accept invitation"}</button>:<><Link className="btn" href={"/login?next="+encodeURIComponent(next)}>Sign in to accept</Link>{invite.requiresRegistration&&<Link className="btn btn-secondary" href={publicAppHref("/signup?role=COMPANY_USER&next="+encodeURIComponent(next))}>Create account</Link>}</>}</>:!error&&<p role="status">Loading invitation?</p>}</div></main>;
}
