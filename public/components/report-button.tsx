"use client";
import { useState } from "react";
import { publicApiClient } from "@/lib/api/client";

type Target = "PROOF" | "CHALLENGE" | "MESSAGE";
const REASONS: [string, string][] = [
  ["SPAM", "Spam or a scam"],
  ["COPIED_WORK", "Copied, or not their own work"],
  ["INAPPROPRIATE", "Inappropriate content"],
  ["MISLEADING", "Misleading or exaggerated"],
  ["HARASSMENT", "Harassment"],
  ["OTHER", "Something else"],
];
const box: React.CSSProperties = { display: "grid", gap: 10, padding: 14, border: "1px solid #e2e8f0", borderRadius: 12, background: "#fff", maxWidth: 380, marginTop: 8, textAlign: "left" };

const builderAppUrl = (process.env.NEXT_PUBLIC_PROOF_BUILDER_APP_URL || "https://proof-builder.buildtheproof.in").replace(/\/$/, "");

/** The public site has no session of its own, so reporting borrows the shared sign-in cookie. */
async function post(body: object) {
  let token: string | null = null;
  try { token = (await publicApiClient("/auth/refresh", { method: "POST", body: JSON.stringify({}) })).data?.accessToken ?? null; } catch { token = null; }
  if (!token) {
    window.location.assign(`${builderAppUrl}/login?next=${encodeURIComponent(window.location.href)}`);
    throw new Error("Sign in to report this.");
  }
  await publicApiClient("/reports", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
}

function explain(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 404) return "This can no longer be reported.";
  if (status === 422) return "You cannot report your own content. Check your details and try again.";
  if (status === 429) return "You have sent several reports recently. Please try again later.";
  return error instanceof Error ? error.message : "Could not send your report. Please try again.";
}

/** "Report" control for proofs, challenges and messages. Reports go to the Build The Proof team, never to the other person. */
export function ReportButton({ targetType, targetId, label = "Report" }: { targetType: Target; targetId: string; label?: string }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState("SPAM"), [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false), [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await post({ targetType, targetId, reason, ...(details.trim() ? { details: details.trim() } : {}) }); setDone(true); setOpen(false); }
    catch (e) { setError(explain(e)); }
    finally { setBusy(false); }
  }
  if (done) return <span role="status" className="tiny" style={{ color: "#047857" }}>Thanks. Our team will review this.</span>;
  return (
    <span style={{ display: "inline-block" }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} style={{ background: "none", border: 0, padding: 0, font: "inherit", fontSize: 12, color: "#64748b", textDecoration: "underline", cursor: "pointer" }}>{label}</button>
      {open && (
        <form onSubmit={submit} style={box} aria-label="Report">
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>Why are you reporting this?
            <select className="input" value={reason} onChange={e => setReason(e.target.value)}>{REASONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>Details (optional)
            <textarea className="textarea" rows={3} maxLength={1000} value={details} onChange={e => setDetails(e.target.value)} placeholder="Anything that helps us review it" />
          </label>
          {error && <p role="alert" style={{ margin: 0, color: "#b91c1c", fontSize: 13 }}>{error}</p>}
          <span style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-sm" disabled={busy}>{busy ? "Sending…" : "Send report"}</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
          </span>
        </form>
      )}
    </span>
  );
}
