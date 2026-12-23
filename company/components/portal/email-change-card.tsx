"use client";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { Feedback } from "./ui";

function message(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  const code = (error as { body?: { error?: { code?: string } } } | null)?.body?.error?.code;
  if (code === "EMAIL_ALREADY_REGISTERED") return "That email already belongs to another account.";
  if (status === 401) return "The password you entered is not correct.";
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

/** Changes the sign-in email. The new address only takes effect once its owner opens the emailed link. */
export function EmailChangeCard({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState(""), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [sentTo, setSentTo] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await apiClient("/auth/request-email-change", { method: "POST", body: JSON.stringify({ newEmail: newEmail.trim(), currentPassword: password }) });
      setSentTo(newEmail.trim()); setOpen(false); setNewEmail(""); setPassword("");
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="wf-inset form-stack" role="group" aria-labelledby="email-change-heading">
      <div className="wf-card-head">
        <div className="wf-meta"><div><span id="email-change-heading" className="subtle">Email</span><br /><strong>{email}</strong></div></div>
        {hasPassword && !open && <button type="button" className="btn btn-secondary" onClick={() => { setOpen(true); setSentTo(""); setError(""); }}>Change email</button>}
      </div>
      {sentTo && <p role="status">We sent a confirmation link to {sentTo}. Your email changes once you open it; until then you keep signing in with {email}.</p>}
      {!hasPassword && <p className="subtle">Your email is managed by your Google sign-in, so it cannot be changed here.</p>}
      {open && (
        <form className="form-stack wf-narrow" onSubmit={e => void submit(e)}>
          <label className="field"><span>New email address</span><input className="input" type="email" autoComplete="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} /></label>
          <label className="field"><span>Your password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <Feedback error message={error} />
          <div className="actions"><button className="btn" disabled={busy || !newEmail.trim() || !password}>{busy ? "Sending…" : "Send confirmation link"}</button><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button></div>
        </form>
      )}
    </div>
  );
}
