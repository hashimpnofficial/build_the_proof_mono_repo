/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Calendar, ExternalLink, MessageCircle } from "@/lib/icons";
import { DetailSkeleton } from "@/components/common/skeleton";
import { ThemeRoot } from "@/components/layout/theme-root";
import { ImageLightbox, type GalleryFile } from "@/components/media-gallery";
import { ProofBlocks } from "@/components/proof-showcase";
import { apiClient } from "@/lib/api/client";
import { rejectApplication, scheduleInterview, updateApplicationNotes, updateApplicationStage } from "@/lib/data";
import { composeBlocks, hasWork } from "@/lib/proof-blocks";
import { dayText, isFinal, isMoveBack, nextStages } from "@/lib/review";
import { publicAppHref } from "@/lib/role-apps";
import { interviewStatus, meetingLink } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import type { ApplicationStageValue, CandidateProfileDto, CompanyApplicationDto } from "@/types";
import { Empty, Feedback, InputField } from "./ui";
import { ApplicationStages, matClass, Photo, reviewHref, WorkArt } from "./work";

type SentProof = CompanyApplicationDto["proofs"][number];
const FACTS = [["roleTitle", "Role"], ["clientName", "Client"], ["durationText", "Duration"]] as const;
const STORY = [["description", "About this work"], ["challenge", "Challenge"], ["approach", "Approach"], ["contribution", "Contribution"], ["solution", "Solution"], ["outcome", "Results"], ["keyOutcomes", "Key outcomes"], ["methods", "Methods"]] as const;
const dateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The pictures of a proof as it was sent, in page order. */
function picturesOf(proof: SentProof): GalleryFile[] {
  if (!proof.snapshot) return [];
  return composeBlocks(proof.snapshot).flatMap(b => b.type === "image" ? [b] : b.type === "grid" ? b.items : []).map(m => ({ objectId: m.objectId, url: m.src ?? null, mimeType: m.mimeType, label: m.caption, filename: m.name }));
}

export function SentWork({ proofs }: { proofs: SentProof[] }) {
  const [at, setAt] = useState(0), [open, setOpen] = useState<number | null>(null), [isFull, setFull] = useState(false);
  const proof = proofs[at];
  if (!proof) return <section className="wf-empty"><h2>No work attached</h2><p>This candidate applied without a proof.</p></section>;
  // Older copies did not say which files are pictures; the one on show can still be opened.
  const s = proof.snapshot, listed = picturesOf(proof), pictures = listed.length ? listed : [{ url: proof.thumbnailUrl ?? null, label: proof.snapshotTitle }], blocks = s ? composeBlocks(s).filter(hasWork) : [];
  const facts = FACTS.filter(([key]) => s?.[key]), story = STORY.filter(([key]) => s?.[key]?.trim()), hasMore = blocks.length > 0 || story.length > 0;
  return <>
    {proof.thumbnailUrl ? <button type="button" className={matClass(at) + " wf-stage-picture"} aria-label={"Look closer: " + proof.snapshotTitle} onClick={() => setOpen(0)}><img src={proof.thumbnailUrl} alt={"Picture of " + proof.snapshotTitle} /></button>
      : <div className={matClass(at) + " wf-stage-picture"} aria-hidden="true"><span className="wf-art"><span className="wf-art-title">{proof.snapshotTitle}</span></span></div>}
    <ImageLightbox images={pictures} active={open} onActive={setOpen} />
    <div className="wf-proof-head">
      <div><h2>{proof.snapshotTitle}</h2><p>{proofs.length > 1 && `Proof ${at + 1} of ${proofs.length}. `}{proof.snapshotSummary}</p></div>
      {proof.proofAvailable && <a className="btn btn-secondary" href={publicAppHref("/proofs/" + proof.snapshotSlug)} target="_blank" rel="noreferrer"><ExternalLink size={17} /> Open live proof</a>}
    </div>
    {proofs.length > 1 && <div className="wf-thumbs" role="group" aria-label="Proofs sent">{proofs.map((p, i) => <button key={p.proofId} type="button" aria-pressed={i === at} aria-label={p.snapshotTitle} onClick={() => { setAt(i); setFull(false); }}><WorkArt src={p.thumbnailUrl} title={p.snapshotTitle} index={i} /></button>)}</div>}
    {(facts.length > 0 || !!s?.tools?.length) && <dl className="wf-meta">{facts.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{s![key]}</dd></div>)}{!!s?.tools?.length && <div><dt>Tools</dt><dd>{s.tools.join(", ")}</dd></div>}</dl>}
    {!!s?.skills?.length && <div className="tag-row" role="group" aria-label="Skills shown in this proof">{s.skills.map(k => <span className="skill-tag" key={k.id}>{k.name}</span>)}</div>}
    {hasMore ? <div><button type="button" className="btn btn-secondary" aria-expanded={isFull} onClick={() => setFull(v => !v)}>{isFull ? "Show less" : "Read the full proof"}</button></div>
      : <p className="subtle">This older copy only kept the title and summary.</p>}
    {isFull && <div className="wf-stack" style={{ gap: 24 }} data-testid="full-proof">
      {story.map(([key, label]) => <div className="wf-stack" key={key} style={{ gap: 6 }}><h3>{label}</h3><p className="wf-prose">{s![key]}</p></div>)}
      {blocks.length > 0 && <ThemeRoot><ProofBlocks blocks={blocks} /></ThemeRoot>}
    </div>}
  </>;
}

type Form = "interview" | "stage" | "reject" | null;
function Decide({ app, profile, canManage, onUpdate }: { app: CompanyApplicationDto; profile: CandidateProfileDto | undefined; canManage: boolean; onUpdate: (app: CompanyApplicationDto) => void }) {
  const { data, capabilities } = useWorkspace(), recruit = canRecruit(data.company!), canDecide = canManage && !isFinal(app.stage) && !app.withdrawnAt;
  const [form, setForm] = useState<Form>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const [toStage, setToStage] = useState<ApplicationStageValue | "">(""), [stageNote, setStageNote] = useState("");
  const [reason, setReason] = useState(""), [candidateMessage, setCandidateMessage] = useState(""), [note, setNote] = useState(app.internalNote ?? "");
  const [when, setWhen] = useState(""), [duration, setDuration] = useState("60"), [type, setType] = useState("VIDEO"), [place, setPlace] = useState("");
  const back = Boolean(toStage && isMoveBack(app.stage, toStage));

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setDone("");
    try { await action(); onUpdate((await apiClient("/applications/" + app.id)).data); setForm(null); setToStage(""); setStageNote(""); setDone(success); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update this application."); }
    finally { setBusy(false); }
  }
  const toggle = (next: Form) => { setForm(old => old === next ? null : next); setError(""); setDone(""); };
  const cancel = <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setForm(null)}>Cancel</button>;

  return (
    <aside className="wf-decide" aria-label="Candidate and decision">
      <div>
        <Photo name={app.applicant.displayName} url={app.applicant.avatarUrl} large />
        <h1>{app.applicant.displayName}</h1>
        <p className="subtle">{[app.applicant.headline ?? "@" + app.applicant.username, profile?.location].filter(Boolean).join(", ")}</p>
        {!!profile?.skills.length && <div className="tag-row">{profile.skills.slice(0, 6).map(s => <span className="skill-tag" key={s.skill.slug}>{s.skill.name}</span>)}</div>}
        <Link className="text-link" href={`/company/builders/${app.builderId}?applicationId=${app.id}`}>View builder portfolio</Link>
      </div>
      <div className="wf-stack"><strong>{app.withdrawnAt ? "Withdrawn by the candidate" : `${formatEnumLabel(app.stage)} ${app.stage === "UNDER_REVIEW" || app.stage === "INTERVIEW" ? "since" : "on"} ${dayText(app.stageChangedAt)}`}</strong><ApplicationStages application={app} /></div>
      <Feedback error message={error} /><Feedback message={done} />
      {(canDecide || (recruit && capabilities.messages)) && <div className="wf-stack" style={{ gap: 8 }}>
        {canDecide && <button type="button" className="btn wf-wide" aria-expanded={form === "interview"} onClick={() => toggle("interview")}><Calendar size={18} /> Schedule interview</button>}
        <div className={canDecide && recruit && capabilities.messages ? "wf-pair" : "wf-stack"}>
          {canDecide && <button type="button" className="btn btn-secondary" aria-expanded={form === "stage"} onClick={() => toggle("stage")}>Change stage</button>}
          {recruit && capabilities.messages && <Link className="btn btn-secondary" href={"/company/messages?builderId=" + app.builderId}><MessageCircle size={18} /> Message</Link>}
        </div>
        {canDecide && <button type="button" className="btn wf-reject" aria-expanded={form === "reject"} onClick={() => toggle("reject")}>Reject</button>}
      </div>}

      {canDecide && form === "stage" && <form className="form-stack wf-inset" onSubmit={e => { e.preventDefault(); if (toStage) void run(() => updateApplicationStage(app.id, toStage, app.updatedAt, stageNote.trim() || undefined), "Stage changed to " + formatEnumLabel(toStage).toLowerCase() + "."); }}>
        <InputField label="New stage" value={toStage} onChange={v => setToStage(v as ApplicationStageValue)} required options={[["", "Choose a stage"], ...nextStages(app.stage).map((s): [string, string] => [s, formatEnumLabel(s)])]} />
        <InputField label="Stage note" value={stageNote} onChange={setStageNote} multiline maxLength={2000} required={back} hint={back ? "Say why it moves back, in at least 5 characters. Only your team sees it." : "Optional. Only your team sees it."} />
        <div className="actions"><button className="btn" disabled={busy || !toStage || (back && stageNote.trim().length < 5)}>{busy ? "Saving…" : "Change stage"}</button>{cancel}</div>
      </form>}
      {canDecide && form === "interview" && <form className="form-stack wf-inset" onSubmit={e => { e.preventDefault(); void run(() => scheduleInterview(app.id, { scheduledAt: new Date(when).toISOString(), durationMinutes: Number(duration), type, location: place }), "Interview scheduled."); }}>
        <InputField label={"Date and time (" + Intl.DateTimeFormat().resolvedOptions().timeZone + ")"} type="datetime-local" value={when} onChange={setWhen} required />
        <InputField label="Duration (minutes)" type="number" min={15} max={480} value={duration} onChange={setDuration} required />
        <InputField label="Interview type" value={type} onChange={setType} options={["VIDEO", "PHONE", "IN_PERSON", "TECHNICAL", "PANEL"].map(s => [s, formatEnumLabel(s)])} />
        <InputField label="Location or meeting link" value={place} onChange={setPlace} hint="The candidate sees this." />
        <div className="actions"><button className="btn" disabled={busy || !when}>{busy ? "Saving…" : "Save interview"}</button>{cancel}</div>
      </form>}
      {canDecide && form === "reject" && <form className="form-stack wf-inset" onSubmit={e => { e.preventDefault(); void run(() => rejectApplication(app.id, reason, app.updatedAt, candidateMessage.trim() || undefined), "Application rejected."); }}>
        <InputField label="Internal rejection reason" value={reason} onChange={setReason} required multiline maxLength={2000} hint="At least 20 characters. Only your team sees it." />
        <InputField label="Message to candidate (optional)" value={candidateMessage} onChange={setCandidateMessage} multiline maxLength={1000} hint="The candidate sees this." />
        <div className="actions"><button className="btn btn-danger" disabled={busy || reason.trim().length < 20}>{busy ? "Saving…" : "Confirm rejection"}</button>{cancel}</div>
      </form>}
      {canManage && <form className="form-stack" onSubmit={e => { e.preventDefault(); void run(() => updateApplicationNotes(app.id, note), "Notes saved."); }}>
        <InputField label="Recruiter notes" value={note} onChange={setNote} multiline maxLength={4000} hint="Only your team sees these." />
        <div className="actions"><button className="btn btn-secondary" disabled={busy}>Save notes</button></div>
      </form>}
    </aside>
  );
}

function Interviews({ app }: { app: CompanyApplicationDto }) {
  if (!app.interviews.length) return null;
  return <section className="wf-stack"><h2>Interviews</h2><ul className="wf-rows">{app.interviews.map(i => {
    const link = meetingLink(i.location);
    return <li key={i.id}><div><strong>{formatEnumLabel(i.type)}, {dateTime(i.scheduledAt)}</strong><p>{i.durationMinutes} minutes{i.location && !link ? ", " + i.location : ""}</p>{link && <a className="text-link" href={link} target="_blank" rel="noreferrer">Open meeting link</a>}</div><span className="badge">{interviewStatus(i)}</span></li>;
  })}</ul></section>;
}

/** One candidate: their work large on the left, the decision on the right. */
export function CandidateReview({ id, jobTitle, hiringManagerId, order, hasMore, onChanged }: { id: string; jobTitle: string | undefined; hiringManagerId: string | undefined; order: string[]; hasMore: boolean; onChanged: () => void }) {
  const { data, auth } = useWorkspace(), company = data.company!;
  const result = useResource<{ data: CompanyApplicationDto }>("/applications/" + id), app = result.data?.data;
  const about = useResource<{ data: CandidateProfileDto }>("/applications/" + id + "/applicant-profile"), profile = about.data?.data;
  if (result.loading) return <DetailSkeleton label="Loading candidate" />;
  if (!app) return <Empty title="This application could not be opened" description={result.error || "It may have been removed."} action={<Link className="btn" href="/company/applications">All roles</Link>} />;

  const canManage = canRecruit(company) || (company.yourRole === "HIRING_MANAGER" && hiringManagerId === auth.profile?.id);
  const at = order.indexOf(id), before = order[at - 1], after = at >= 0 ? order[at + 1] : undefined, to = (next: string) => reviewHref({ id: next, opportunityId: app.opportunityId });
  const name = app.applicant.displayName.split(" ")[0];
  return (
    <div className="wf-page" style={{ gap: 20 }}>
      <nav className="wf-review-bar" aria-label="Candidates">
        <Link className="text-link" href={"/company/applications?job=" + app.opportunityId}><ArrowLeft size={16} /> {jobTitle ?? "All candidates"}</Link>
        {at >= 0 && order.length > 1 && <div className="wf-actions"><span className="subtle">{at + 1} of {order.length}{hasMore && "+"}</span>{before && <Link className="btn btn-secondary" href={to(before)}><ArrowLeft size={16} /> Previous</Link>}{after && <Link className="btn btn-secondary" href={to(after)}>Next candidate <ArrowRight size={16} /></Link>}</div>}
      </nav>
      <div className="wf-review">
        <div className="wf-review-work"><SentWork proofs={app.proofs} /></div>
        <Decide app={app} profile={profile} canManage={canManage} onUpdate={next => { result.setData({ data: next }); onChanged(); }} />
        <div className="wf-review-work">
          {app.coverNote && <section className="wf-stack"><h2>Why this work fits</h2><p className="wf-prose">{app.coverNote}</p></section>}
          <Interviews app={app} />
          <section className="wf-stack"><h2>About {name}</h2>
            {about.error ? <Feedback error message={about.error} /> : about.loading ? <p className="subtle">Loading profile…</p> : <>
              <p className="wf-prose">{profile?.bio || "No profile summary yet."}</p>
              {(profile?.user.email || profile?.phone) && <dl className="wf-meta">{profile.user.email && <div><dt>Email</dt><dd>{profile.user.email}</dd></div>}{profile.phone && <div><dt>Phone</dt><dd>{profile.phone}</dd></div>}</dl>}
              {!!profile?.experience.length && <ul className="wf-rows">{profile.experience.map(e => <li key={e.id}><div><strong>{e.role}</strong><p>{e.company}</p></div></li>)}</ul>}
            </>}
          </section>
          <section className="wf-stack"><h2>History</h2><ul className="wf-rows">{app.stageEvents.map(e => <li key={e.id}><div><strong>{formatEnumLabel(e.toStage)}</strong>{e.note && <p>{e.note}</p>}</div><time dateTime={e.createdAt}>{dateTime(e.createdAt)}</time></li>)}</ul>
            {app.rejectionReason && <p className="wf-prose"><strong>Internal reason: </strong>{app.rejectionReason}</p>}{app.candidateMessage && <p className="wf-prose"><strong>Message sent to {name}: </strong>{app.candidateMessage}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
