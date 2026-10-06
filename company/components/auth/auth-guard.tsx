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
  return <EmptyState title="Wrong workspace" description={`This account belongs to the ${role} workspace. Open it, or sign in with a ${expected} account to use this workspace.`}
    action={<div style={{display:"flex", flexWrap:"wrap", gap:12}}><Link className="btn" href={destination}>Open my workspace</Link><button className="btn btn-secondary" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{await logout();window.location.assign("/login");}catch(e){setError(e instanceof Error?e.message:"Sign out failed. Retry.");setBusy(false);}}}>{busy ? "Signing out..." : "Sign in with another account"}</button>{error&&<p role="alert">{error}</p>}</div>}
  />;
}
