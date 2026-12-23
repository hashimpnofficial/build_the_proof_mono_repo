"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Bookmark, Briefcase, MessageCircle } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";
import { submissionLabel } from "@/lib/challenge-review";
import { dayText } from "@/lib/review";
import type { ChallengeDto, SubmissionDto } from "@/lib/workspace-api";
import type { Run } from "./challenge-manage";
import { SentWork } from "./candidate-review";
import { Feedback, InputField } from "./ui";
import { Photo } from "./work";

/** One builder's submission: their work large on the left, the decision on the right. */
export function SubmissionReview({ challenge, submission: s, order, href, busy, error, message, canMessage, place, hasUnsavedPlaces, run, onChange, onInvite }: {
  challenge: ChallengeDto; submission: SubmissionDto; order: SubmissionDto[]; href: (s: SubmissionDto) => string; busy: boolean; error: string; message: string; canMessage: boolean; place: ReactNode; hasUnsavedPlaces: boolean;
  run: Run; onChange: (change: Partial<SubmissionDto>) => void; onInvite: () => void;
}) {
  const [note, setNote] = useState(s.reviewNote ?? ""), { builder } = s, name = builder.displayName, first = name.split(" ")[0];
  const at = order.findIndex(o => o.id === s.id), before = order[at - 1], after = order[at + 1], back = "/company/challenges/" + challenge.id;
  const canDecide = ["LIVE", "SUBMISSIONS_CLOSED", "JUDGING"].includes(challenge.status) && !s.winnerRank;
  const change = (body: { status?: string; reviewNote?: string }, success: string) => run(async () => { await apiClient(`/challenges/${challenge.id}/submissions/${s.id}`, { method: "PATCH", body: JSON.stringify(body) }); onChange(body); }, success);
  return (
    <div className="wf-page" style={{ gap: 20 }}>
      <nav className="wf-review-bar" aria-label="Submissions">
        <Link className="text-link" href={back}><ArrowLeft size={16} /> {challenge.title}</Link>
        {order.length > 1 && <div className="wf-actions"><span className="subtle">{at + 1} of {order.length}</span>{before && <Link className="btn btn-secondary" href={href(before)}><ArrowLeft size={16} /> Previous</Link>}{after && <Link className="btn btn-secondary" href={href(after)}>Next submission <ArrowRight size={16} /></Link>}</div>}
      </nav>
      <div className="wf-review">
        <div className="wf-review-work"><SentWork proofs={[{ proofId: s.proofId, snapshot: s.snapshot, snapshotTitle: s.snapshot.title, snapshotSummary: s.snapshot.summary, thumbnailUrl: s.thumbnailUrl, snapshotSlug: "", snapshotPublishedAt: null, proofAvailable: false }]} /></div>
        <aside className="wf-decide" aria-label="Builder and decision">
          <div>
            <Photo name={name} url={builder.avatarUrl} large />
            <h1>{name}</h1>
            <p className="subtle">{submissionLabel(s)}{s.createdAt && `, sent ${dayText(s.createdAt)}`}</p>
            <Link className="text-link" href={`/company/builders/${builder.id}?challengeId=${challenge.id}&submissionId=${s.id}`}>View builder portfolio</Link>
          </div>
          <Feedback error message={error} /><Feedback message={message} />
          {place && <div className="field"><span className="field-label">Place</span>{place}<small>{hasUnsavedPlaces ? "Not saved yet. " : ""}Save and publish places on <Link href={back}>the challenge page</Link>.</small></div>}
          {canDecide && <div className="wf-stack" style={{ gap: 8 }}>
            <button type="button" className="btn wf-wide" disabled={busy || s.status === "SHORTLISTED"} onClick={() => void change({ status: "SHORTLISTED" }, `${name} is shortlisted and has been told.`)}>{s.status === "SHORTLISTED" ? "Shortlisted" : "Shortlist"}</button>
            <button type="button" className="btn wf-reject" disabled={busy || s.status === "NOT_SELECTED"} onClick={() => void change({ status: "NOT_SELECTED" }, `${name} is marked as not selected.`)}>{s.status === "NOT_SELECTED" ? "Not selected" : "Reject"}</button>
            {["SHORTLISTED", "NOT_SELECTED"].includes(s.status) && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void change({ status: "SUBMITTED" }, "Decision cleared.")}>Clear decision</button>}
          </div>}
          <div className="wf-stack" style={{ gap: 8 }}><strong>Work with {first}</strong>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={onInvite}><Briefcase size={18} /> Invite to a job</button>
            {canMessage && <Link className="btn btn-secondary" href={"/company/messages?builderId=" + builder.id}><MessageCircle size={18} /> Message</Link>}
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run(() => apiClient(`/companies/${challenge.companyId}/saved-talent/${builder.id}`, { method: "PUT", body: JSON.stringify({ sourceTag: "From: " + challenge.title, sourceChallengeId: challenge.id }) }), `${name} is in your saved talent.`)}><Bookmark size={18} /> Save to talent</button>
          </div>
          <form className="form-stack" onSubmit={e => { e.preventDefault(); void change({ reviewNote: note }, "Review notes saved."); }}>
            <InputField label="Internal review notes" value={note} onChange={setNote} multiline maxLength={4000} hint="Only your team sees these." />
            <div className="actions"><button className="btn btn-secondary" disabled={busy}>Save review</button></div>
          </form>
        </aside>
        <div className="wf-review-work">
          {s.note && <section className="wf-stack"><h2>What {first} says</h2><p className="wf-prose">{s.note}</p></section>}
          {challenge.brief.criteria.length > 0 && <section className="wf-stack"><h2>What to look for</h2><ul className="wf-list">{challenge.brief.criteria.map(c => <li key={c}>{c}</li>)}</ul></section>}
        </div>
      </div>
    </div>
  );
}
