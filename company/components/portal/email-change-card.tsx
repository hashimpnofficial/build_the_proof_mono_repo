"use client";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";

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
    <div className="field settings-readonly" aria-labelledby="email-change-heading">
      <span id="email-change-heading">Email</span>
      <strong>{email}</strong>
      {sentTo && <small role="status">We sent a confirmation link to {sentTo}. Your email changes once you open it; until then you keep signing in with {email}.</small>}
      {!hasPassword && <small>Your email is managed by your Google sign-in, so it cannot be changed here.</small>}
      {hasPassword && !open && <span><button type="button" className="btn btn-secondary" onClick={() => { setOpen(true); setSentTo(""); setError(""); }}>Change email</button></span>}
      {open && (
        <form className="form-stack" style={{ maxWidth: 420 }} onSubmit={e => void submit(e)}>
          <label className="field"><span>New email address</span><input className="input" type="email" autoComplete="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} /></label>
          <label className="field"><span>Your password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}
          <span style={{ display: "flex", gap: 8 }}>
            <button className="btn" disabled={busy || !newEmail.trim() || !password}>{busy ? "Sending…" : "Send confirmation link"}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          </span>
        </form>
      )}
    </div>
  );
}
