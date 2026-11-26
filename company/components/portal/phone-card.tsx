"use client";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";

/** Optional contact phone number for the account. */
export function PhoneCard({ phone, onChanged }: { phone: string | null; onChanged: () => void }) {
  const [value, setValue] = useState(phone ?? "");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [saved, setSaved] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setSaved(false);
    try { await apiClient("/auth/me", { method: "PATCH", body: JSON.stringify({ phone: value.trim() || null }) }); setSaved(true); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save your phone number."); }
    finally { setBusy(false); }
  }
  return (
    <form className="form-stack" style={{ maxWidth: 420 }} onSubmit={e => void submit(e)}>
      <label className="field"><span>Phone number (optional)</span><input className="input" type="tel" autoComplete="tel" maxLength={32} value={value} onChange={e => { setValue(e.target.value); setSaved(false); }} /></label>
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}
      {saved && <p role="status" style={{ margin: 0 }}>Phone number saved.</p>}
      <span><button className="btn btn-secondary btn-sm" disabled={busy || value.trim() === (phone ?? "")}>{busy ? "Saving…" : "Save phone"}</button></span>
    </form>
  );
}
