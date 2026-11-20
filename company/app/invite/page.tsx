"use client";
import { FormSkeleton } from "@/components/common/skeleton";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiClient, logout } from "@/lib/api/client";
import { useAuthProfile } from "@/lib/data";
import { publicAppHref } from "@/lib/role-apps";

// Invitation emails link here (backend/src/lib/email/outbox.ts builds COMPANY_APP_URL/invite?token=...).
// The preview endpoint is public, so the invitee can see what they are joining before signing in.
interface InvitePreview {
  company: { displayName: string; slug: string; logoUrl: string | null };
  role: string;
  email: string;
  expiresAt: string;
  requiresRegistration: boolean;
}

const ROLE_LABEL: Record<string, string> = { OWNER: "Owner", ADMIN: "Admin", RECRUITER: "Recruiter", VIEWER: "Viewer" };

function Invite() {
  const token = useSearchParams().get("token");
  const { profile, loading: authLoading } = useAuthProfile();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState(token ? "" : "This invitation link is incomplete.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiClient("/invites/" + encodeURIComponent(token))
      .then(response => { if (!cancelled) setPreview(response.data as InvitePreview); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "This invitation could not be loaded."); });
    return () => { cancelled = true; };
  }, [token]);

  const here = "/invite?token=" + encodeURIComponent(token ?? "");
  const signIn = "/login?next=" + encodeURIComponent(here);
  const signUp = publicAppHref("/signup?role=COMPANY_USER&next=" + encodeURIComponent(here));

  async function accept() {
    setBusy(true);
    setError("");
    try {
      await apiClient("/invites/accept", { method: "POST", body: JSON.stringify({ token }) });
      // A full load so the workspace picks up the new membership.
      window.location.assign("/company/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The invitation could not be accepted.");
      setBusy(false);
    }
  }

  async function switchAccount() {
    setBusy(true);
    try { await logout(); } catch { /* The session is gone either way. */ }
    window.location.assign(signIn);
  }

  const shell = (children: React.ReactNode) => (
    <main id="main-content" style={{ maxWidth: 520, margin: "80px auto", padding: "0 16px" }}>{children}</main>
  );

  if (error && !preview) {
    return shell(<>
      <h1>This invitation can&apos;t be used</h1>
      <p role="alert">{error}</p>
      <p className="subtle">Ask the person who invited you to send a new invitation.</p>
      <p><Link className="btn" href="/login">Go to sign in</Link></p>
    </>);
  }
  if (!preview) return shell(<FormSkeleton fields={2} label="Loading your invitation" />);

  const mismatch = Boolean(profile) && (profile!.email ?? "").toLowerCase() !== preview.email.toLowerCase();
  return shell(<>
    <h1>Join {preview.company.displayName}</h1>
    <p>You have been invited as <strong>{ROLE_LABEL[preview.role] ?? preview.role}</strong>. This invitation was sent to <strong>{preview.email}</strong>.</p>
    {error && <p role="alert">{error}</p>}
    {authLoading && <FormSkeleton fields={1} label="Checking your session" />}
    {!authLoading && !profile && (
      <div className="actions">
        <Link className="btn" href={signIn}>Sign in to accept</Link>
        {preview.requiresRegistration && <a className="btn btn-secondary" href={signUp}>Create an account</a>}
      </div>
    )}
    {!authLoading && profile && mismatch && (
      <>
        <p role="alert">You are signed in as {profile.email}, but this invitation is for {preview.email}.</p>
        <button className="btn" onClick={switchAccount} disabled={busy}>Sign in with a different account</button>
      </>
    )}
    {!authLoading && profile && !mismatch && (
      <button className="btn" onClick={accept} disabled={busy}>{busy ? "Joining…" : "Accept invitation"}</button>
    )}
  </>);
}

export default function Page() {
  return <Suspense fallback={<main id="main-content" style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px" }}><FormSkeleton fields={2} /></main>}><Invite /></Suspense>;
}
