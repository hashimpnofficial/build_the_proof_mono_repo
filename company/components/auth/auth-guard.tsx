"use client";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/common";
import { roleAppHref } from "@/lib/role-apps";
import { logout } from "@/lib/api/client";

export function WrongWorkspace({ role, expected }: { role: string; expected: string }) {
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState("");
  const destination = role === "user" ? roleAppHref("user", "/dashboard") : role === "company" ? roleAppHref("company", "/dashboard") : "/login";
  const isBuilder = role === "user";
  return <EmptyState title={isBuilder ? "You’re signed in as a builder" : "Wrong workspace"} description={isBuilder ? "This is the Company Portal. Sign in with a company account to use it, or go back to your builder workspace." : `This account cannot open this workspace. Sign in with a ${expected} account to use it.`}
    action={<div style={{display:"flex", flexWrap:"wrap", justifyContent:"center", gap:12}}><button className="btn" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{await logout();window.location.assign("/login");}catch(e){setError(e instanceof Error?e.message:"Sign out failed. Retry.");setBusy(false);}}}>{busy ? "Signing out..." : `Sign in with a ${expected} account`}</button><Link className="btn btn-secondary" href={destination}>{isBuilder ? "Go to my builder workspace" : "Open my workspace"}</Link>{error&&<p role="alert">{error}</p>}</div>}
  />;
}
