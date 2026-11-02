"use client";
import Script from "next/script";
import { useState } from "react";
import { apiClient, setAccessToken } from "@/lib/api/client";
interface GoogleCodeClient { requestCode:()=>void }
interface GoogleSdk { accounts:{oauth2:{initCodeClient:(options:{client_id:string;scope:string;ux_mode:string;callback:(result:{code?:string;error?:string})=>void;error_callback:()=>void})=>GoogleCodeClient}} }
export function GoogleSignIn({app,onSuccess}:{app:"builder"|"company";onSuccess?:(result:{accessToken:string;user:{role:string;displayName:string;email:string}})=>void}){
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const clientId=process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
 if(!clientId)return null;
 function start(){setError("");setBusy(true);const sdk=(window as unknown as {google:GoogleSdk}).google;sdk.accounts.oauth2.initCodeClient({client_id:clientId!,scope:"openid email profile",ux_mode:"popup",error_callback:()=>{setBusy(false);setError("Google sign-in was cancelled. Please try again.");},callback:result=>{if(!result.code){setBusy(false);setError("Google sign-in failed.");return;}apiClient("/auth/google",{method:"POST",body:JSON.stringify({code:result.code,app})}).then(r=>{if(onSuccess){onSuccess(r.data);return;}setAccessToken(r.data.accessToken);const next=new URLSearchParams(window.location.search).get("next");window.location.href=next&&next.startsWith("/")&&!next.startsWith("//")&&!next.includes("\\")?next:app==="company"?"/company/dashboard":"/user/dashboard";}).catch(e=>setError((e as {body?:{error?:{code?:string}}}).body?.error?.code==="TWO_FACTOR_REQUIRED"?"This account uses two-step verification. Sign in with your email, password and verification code instead.":e.message)).finally(()=>setBusy(false));}}).requestCode();}
 return <><Script src="https://accounts.google.com/gsi/client" onLoad={()=>setReady(true)} onReady={()=>setReady(true)} onError={()=>setError("Google sign-in is unavailable. Please use email.")}/><button type="button" className="btn btn-secondary" disabled={!ready||busy} onClick={start}>{busy?"Signing in?":"Continue with Google"}</button>{error&&<p role="alert">{error}</p>}</>;
}
