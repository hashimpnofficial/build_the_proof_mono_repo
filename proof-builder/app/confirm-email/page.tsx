"use client";
import { FormSkeleton } from "@/components/common/skeleton";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";

function Confirm() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "done" | "failed">(token ? "working" : "failed");
  const [error, setError] = useState(token ? "" : "This confirmation link is incomplete.");
  useEffect(() => {
    if (!token) return;
    apiClient("/auth/confirm-email-change", { method: "POST", body: JSON.stringify({ token }) })
      .then(() => setState("done"))
      .catch(e => { setState("failed"); setError(e instanceof Error ? e.message : "Could not confirm this email."); });
  }, [token]);
  return (
    <main id="main-content" style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px" }}>
      <h1>{state === "done" ? "Email confirmed" : state === "failed" ? "Could not confirm your email" : "Confirming your email…"}</h1>
      {state === "done" && <p>Your sign-in email has been updated. Use it the next time you sign in.</p>}
      {state === "failed" && <p role="alert">{error}</p>}
      {state !== "working" && <p><Link className="btn" href="/login">Go to sign in</Link></p>}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<main id="main-content" style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px" }}><FormSkeleton fields={1} /></main>}><Confirm /></Suspense>;
}
