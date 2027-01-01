/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, MessageCircle, RefreshCw } from "@/lib/icons";
import { DetailSkeleton } from "@/components/common/skeleton";
import { ThemeRoot } from "@/components/layout/theme-root";
import { ImageLightbox, type GalleryFile } from "@/components/media-gallery";
import { ProofBlocks } from "@/components/proof-showcase";
import { apiClient } from "@/lib/api/client";
import { updateApplicationNotes } from "@/lib/data";
import { composeBlocks, hasWork, type GridItem } from "@/lib/proof-blocks";
import { dayText, isFinal } from "@/lib/review";
import { publicAppHref } from "@/lib/role-apps";
import { howToJoin, interviewStatus } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import type { CandidateProfileDto, CompanyApplicationDto } from "@/types";
import { Empty, Feedback, InputField } from "./ui";
import { UpdateStatusDialog } from "./update-status-dialog";
import { ApplicationStages, matClass, Photo, reviewHref, WorkArt } from "./work";

type SentProof = CompanyApplicationDto["proofs"][number];
const FACTS = [["roleTitle", "Role"], ["clientName", "Client"], ["durationText", "Duration"]] as const;
const STORY = [["description", "About this work"], ["challenge", "Challenge"], ["approach", "Approach"], ["contribution", "Contribution"], ["solution", "Solution"], ["outcome", "Results"], ["keyOutcomes", "Key outcomes"], ["methods", "Methods"]] as const;
const dateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The pictures of a proof as it was sent, in page order. */
function picturesOf(proof: SentProof): GalleryFile[] {
  if (!proof.snapshot) return [];
  return composeBlocks(proof.snapshot).flatMap((b): GridItem[] => b.type === "image" ? [b] : b.type === "grid" ? b.items : []).map(m => ({ objectId: m.objectId, url: m.src ?? null, mimeType: m.mimeType, label: m.caption, filename: m.name }));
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

function Decide({ app, profile, canManage, onUpdate }: { app: CompanyApplicationDto; profile: CandidateProfileDto | undefined; canManage: boolean; onUpdate: (app: CompanyApplicationDto) => void }) {
  const { data, capabilities } = useWorkspace(), recruit = canRecruit(data.company!), canDecide = canManage && !isFinal(app.stage) && !app.withdrawnAt, canMessage = recruit && capabilities.messages;
  const [isUpdating, setIsUpdating] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const [note, setNote] = useState(app.internalNote ?? "");

  async function saveNotes() {
    setBusy(true); setError(""); setDone("");
    try { await updateApplicationNotes(app.id, note); onUpdate((await apiClient("/applications/" + app.id)).data); setDone("Notes saved."); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save your notes."); }
    finally { setBusy(false); }
  }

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
      {(canDecide || canMessage) && <div className="wf-stack" style={{ gap: 8 }}>
        {canDecide && <button type="button" className="btn wf-wide" onClick={() => { setError(""); setDone(""); setIsUpdating(true); }}><RefreshCw size={18} /> Update status</button>}
        {canMessage && <Link className="btn btn-secondary" href={"/company/messages?builderId=" + app.builderId}><MessageCircle size={18} /> Message</Link>}
      </div>}
      {isUpdating && <UpdateStatusDialog app={app} onClose={() => setIsUpdating(false)} onDone={(next, message) => { onUpdate(next); if (message) setDone(message); }} />}
      {canManage && <form className="form-stack" onSubmit={e => { e.preventDefault(); void saveNotes(); }}>
        <InputField label="Recruiter notes" value={note} onChange={setNote} multiline maxLength={4000} hint="Only your team sees these." />
        <div className="actions"><button className="btn btn-secondary" disabled={busy}>Save notes</button></div>
      </form>}
    </aside>
  );
}

function Interviews({ app }: { app: CompanyApplicationDto }) {
  if (!app.interviews.length) return null;
  return <section className="wf-stack"><h2>Interviews</h2><ul className="wf-rows">{app.interviews.map(i => {
    const { link, mode, place } = howToJoin(i);
    return <li key={i.id}><div><strong>{mode}, {dateTime(i.scheduledAt)}</strong><p>{i.durationMinutes} minutes{place && ", " + place}</p>{link && <a className="text-link" href={link} target="_blank" rel="noreferrer">Open meeting link</a>}{i.instructions && <p>Sent to the candidate: {i.instructions}</p>}{i.notes && <p>Private note: {i.notes}</p>}</div><span className="badge">{interviewStatus(i)}</span></li>;
  })}</ul></section>;
}

/** One candidate: their work large on the left, the decision on the right. */
export function CandidateReview({ id, jobTitle, hiringManagerId, order, offset, total, onNextPage, onChanged }: {
  id: string; jobTitle: string | undefined; hiringManagerId: string | undefined; /** The candidates on this page of the list. */ order: string[]; offset: number; total: number; onNextPage: () => void; onChanged: () => void;
}) {
  const { data, auth } = useWorkspace(), company = data.company!;
  const result = useResource<{ data: CompanyApplicationDto }>("/applications/" + id), app = result.data?.data;
  const about = useResource<{ data: CandidateProfileDto }>("/applications/" + id + "/applicant-profile"), profile = about.data?.data;
  if (result.loading) return <DetailSkeleton label="Loading candidate" />;
  if (!app) return <Empty title="This application could not be opened" description={result.error || "It may have been removed."} action={<Link className="btn" href="/company/applications">All roles</Link>} />;

  const canManage = canRecruit(company) || (company.yourRole === "HIRING_MANAGER" && hiringManagerId === auth.profile?.id);
  const at = order.indexOf(id), before = order[at - 1], after = at >= 0 ? order[at + 1] : undefined, to = (next: string) => reviewHref({ id: next, opportunityId: app.opportunityId });
  const listHref = "/company/applications?job=" + app.opportunityId, isPageEnd = at === order.length - 1 && offset + order.length < total;
  const name = app.applicant.displayName.split(" ")[0];
  return (
    <div className="wf-page" style={{ gap: 20 }}>
      <nav className="wf-review-bar" aria-label="Candidates">
        <Link className="text-link" href={listHref}><ArrowLeft size={16} /> {jobTitle ?? "All candidates"}</Link>
        {at >= 0 && total > 1 && <div className="wf-actions"><span className="subtle">{offset + at + 1} of {total}</span>{before && <Link className="btn btn-secondary" href={to(before)}><ArrowLeft size={16} /> Previous</Link>}{after && <Link className="btn btn-secondary" href={to(after)}>Next candidate <ArrowRight size={16} /></Link>}{isPageEnd && <Link className="btn btn-secondary" href={listHref} onClick={onNextPage}>Next page <ArrowRight size={16} /></Link>}</div>}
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
          <section className="wf-stack"><h2>History</h2><ul className="wf-rows">{app.stageEvents.map(e => <li key={e.id}><div><strong>{formatEnumLabel(e.toStage)}</strong>{e.note && <p>{e.note}</p>}{e.message && <p>Sent to {name}: {e.message}</p>}</div><time dateTime={e.createdAt}>{dateTime(e.createdAt)}</time></li>)}</ul>
            {app.rejectionReason && <p className="wf-prose"><strong>Internal reason: </strong>{app.rejectionReason}</p>}{app.candidateMessage && <p className="wf-prose"><strong>Message sent to {name}: </strong>{app.candidateMessage}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
