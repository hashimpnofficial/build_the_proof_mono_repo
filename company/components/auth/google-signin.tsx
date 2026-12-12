"use client";
import Script from "next/script";
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { apiClient, setAccessToken } from "@/lib/api/client";
/** Google's "G", in its required colours. */
function GoogleMark(){return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>}
interface GoogleCodeClient { requestCode:()=>void }
interface GoogleSdk { accounts:{oauth2:{initCodeClient:(options:{client_id:string;scope:string;ux_mode:string;callback:(result:{code?:string;error?:string})=>void;error_callback:()=>void})=>GoogleCodeClient}} }
export function GoogleSignIn({app,onSuccess}:{app:"builder"|"company";onSuccess?:(result:{accessToken:string;user:{role:string;displayName:string;email:string}})=>void}){
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const clientId=process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
 if(!clientId)return null;
 function start(){setError("");setBusy(true);const sdk=(window as unknown as {google:GoogleSdk}).google;sdk.accounts.oauth2.initCodeClient({client_id:clientId!,scope:"openid email profile",ux_mode:"popup",error_callback:()=>{setBusy(false);setError("Google sign-in was cancelled. Please try again.");},callback:result=>{if(!result.code){setBusy(false);setError("Google sign-in failed.");return;}apiClient("/auth/google",{method:"POST",body:JSON.stringify({code:result.code,app})}).then(r=>{if(onSuccess){onSuccess(r.data);return;}setAccessToken(r.data.accessToken);const next=new URLSearchParams(window.location.search).get("next");window.location.href=next&&next.startsWith("/")&&!next.startsWith("//")&&!next.includes("\\")?next:app==="company"?"/company/dashboard":"/user/dashboard";}).catch(e=>setError((e as {body?:{error?:{code?:string}}}).body?.error?.code==="TWO_FACTOR_REQUIRED"?"This account uses two-step verification. Sign in with your email, password and verification code instead.":e.message)).finally(()=>setBusy(false));}}).requestCode();}
 return <><Script src="https://accounts.google.com/gsi/client" onLoad={()=>setReady(true)} onReady={()=>setReady(true)} onError={()=>setError("Google sign-in is unavailable. Please use email.")}/><Button type="button" variant="secondary" size="lg" label={busy?"Signing in…":"Continue with Google"} icon={<GoogleMark/>} isDisabled={!ready||busy} onClick={start} className="h-(--auth-control) w-full"/>{error&&<Text as="p" role="alert" size="sm" className="text-error">{error}</Text>}</>;
}
