"use client";
import Link from "next/link";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/workspace-api";
import { Drawer, Feedback } from "./ui";

/** Invites a builder to one of the company's published jobs. The builder gets a notification and an email. */
export function HireDrawer({ companyId, builder, onClose, onSent }: { companyId: string; builder: { id: string; name: string }; onClose: () => void; onSent: () => void }) {
  const jobs = useResource<{ data: { id: string; title: string }[] }>(`/companies/${companyId}/opportunities?status=PUBLISHED&limit=100`);
  const [job, setJob] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const published = jobs.data?.data ?? [];
  async function send() {
    setBusy(true); setError("");
    try {
      await apiClient(`/opportunities/${job}/invite`, { method: "POST", body: JSON.stringify({ builderId: builder.id, ...(note.trim() ? { message: note.trim() } : {}) }) });
      onSent();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the invitation."); setBusy(false); }
  }
  return (
    <Drawer title={"Hire " + builder.name} onClose={onClose}>
      <Feedback error message={error || jobs.error || ""} />
      {jobs.loading ? <p className="subtle" role="status">Loading your jobs…</p>
        : !published.length ? !jobs.error && <div className="form-stack"><p>You have no published jobs yet. Post a job first, then invite {builder.name} to it.</p><Link className="btn" href="/company/opportunities/new">Post a job</Link></div>
        : <div className="form-stack">
          <p className="subtle">Choose a job and {builder.name} will be invited to apply.</p>
          <label className="field"><span>Job</span><select className="input" value={job} onChange={e => setJob(e.target.value)}><option value="">Choose a published job</option>{published.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
          <label className="field"><span>Message (optional)</span><textarea className="textarea" rows={4} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder="Why their work caught your eye" /></label>
          <div className="actions"><button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button><button type="button" className="btn" disabled={busy || !job} onClick={() => void send()}>{busy ? "Sending…" : "Send invitation"}</button></div>
        </div>}
    </Drawer>
  );
}
