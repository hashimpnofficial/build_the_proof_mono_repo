"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Bell, Briefcase, Clock, FileText, Send, Trophy, UserPlus, Users } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { CardGridSkeleton, DetailSkeleton } from "@/components/common/skeleton";
import { MediaGallery } from "@/components/media-gallery";
import { apiClient } from "@/lib/api/client";
import { challengeSteps, placeName, rewardText, stageOf } from "@/lib/challenge";
import { localMinute, matchesFilter, submissionLabel, type SubmissionFilter } from "@/lib/challenge-review";
import { dayText, deadlineFact } from "@/lib/review";
import { formatEnumLabel } from "@/lib/utils";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { usePagedCollection, useResource, type ChallengeDto, type CompanyMedia, type SubmissionDto, type TalentCandidate } from "@/lib/workspace-api";
import { ChallengeEditor } from "./challenge-editor";
import { SubmissionReview } from "./challenge-submission";
import { Drawer, Empty, Feedback, InputField } from "./ui";
import { FactTiles, matClass, Photo, RoleCover, StageBar, WorkArt, Written, type Fact } from "./work";

const FILTERS: [SubmissionFilter, string][] = [["ALL", "All"], ["UNREVIEWED", "Not reviewed"], ["REVIEWED", "Reviewed"], ["SHORTLISTED", "Shortlisted"], ["NOT_SELECTED", "Not selected"]];
/** Places picked on this page but not saved yet, by submission. An empty string takes a place away. */
type Places = Record<string, string>;
export type Run = (action: () => Promise<unknown>, success: string) => Promise<boolean>;
const post = (path: string, body: object, method = "POST") => apiClient(path, { method, body: JSON.stringify(body) });

function facts(c: ChallengeDto, jobTitle: string | undefined): Fact[] {
  const first = c.brief.rewards[0];
  return [
    { icon: <Users size={22} />, value: String(c._count?.participants ?? 0), label: "Joined" },
    { icon: <Bell size={22} />, value: String(c._count?.interests ?? 0), label: "Interested" },
    { icon: <FileText size={22} />, value: String(c._count?.submissions ?? 0), label: "Submissions" },
    { icon: <Clock size={22} />, ...(c.deadline && ["DRAFT", "UPCOMING", "LIVE"].includes(c.status) ? deadlineFact(c.deadline) : { value: c.deadline ? dayText(c.deadline) : "Not set", label: "Deadline" }) },
    ...(first ? [{ icon: <Trophy size={22} />, value: rewardText(first).value, label: "First place" }] : []),
    ...(jobTitle ? [{ icon: <Briefcase size={22} />, value: jobTitle, label: "Linked job" }] : []),
  ];
}

/** Where the challenge stands in words, and everything that can move it on. */
function nextStep(c: ChallengeDto): { title: string; text: string } {
  const late = c.resultsDelayed && c.resultsDueAt, due = c.resultsDueAt ? (late ? `Results were due on ${dayText(c.resultsDueAt)}.` : `Results are due on ${dayText(c.resultsDueAt)}.`) : "";
  switch (c.status) {
    case "DRAFT": return { title: "This is a draft", text: "Only your team can see it. Builders see it once you publish." };
    case "UPCOMING": return { title: c.startsAt ? "Opens on " + dayText(c.startsAt) : "Ready to open", text: "Builders can join now and submit once it opens." };
    case "LIVE": return { title: c.deadline ? "Open until " + dayText(c.deadline) : "Open for submissions", text: `Look at the work as it comes in. ${due}`.trim() };
    case "SUBMISSIONS_CLOSED": case "JUDGING": return { title: late ? "Results are overdue" : "Choose the winners", text: `Give places to the best work below, then publish the results. ${due}`.trim() };
    case "RESULTS_ANNOUNCED": return { title: "The results are out", text: "Everyone who took part was told. The winners have a badge on their profile." };
    case "COMPLETED": return { title: "This challenge is complete", text: "Archive it when you no longer need it." };
    default: return { title: "This challenge is archived", text: "You can still look back at the work." };
  }
}

function NextStep({ challenge: c, editable, busy, placed, onEdit, onLifecycle, onExtend, onSavePlaces, onPublish }: {
  challenge: ChallengeDto; editable: boolean; busy: boolean; placed: number; onEdit: () => void; onLifecycle: (action: string) => void; onExtend: (iso: string) => Promise<boolean>; onSavePlaces: () => void; onPublish: () => Promise<boolean>;
}) {
  const [form, setForm] = useState<"extend" | "publish" | null>(null), [until, setUntil] = useState(""), { title, text } = nextStep(c);
  const isJudging = stageOf(c.status) === "JUDGING", toggle = (next: typeof form) => setForm(old => old === next ? null : next);
  const plain = (label: string, action: string, primary = false) => <button type="button" className={primary ? "btn" : "btn btn-secondary"} disabled={busy} onClick={() => onLifecycle(action)}>{label}</button>;
  return (
    <section className={"wf-next" + (c.resultsDelayed && isJudging ? " late" : "")} aria-label="Next step">
      {c.status !== "ARCHIVED" && <StageBar label="Challenge progress" steps={challengeSteps(c.status, true)} />}
      <div className="wf-next-row">
        <div><h2>{title}</h2><p>{text}</p></div>
        {editable && <div className="wf-actions">
          {c.status === "DRAFT" && <><button type="button" className="btn btn-secondary" disabled={busy} onClick={onEdit}>Edit brief</button>{plain("Publish challenge", "publish", true)}</>}
          {["UPCOMING", "LIVE"].includes(c.status) && <button type="button" className="btn btn-secondary" disabled={busy} aria-expanded={form === "extend"} onClick={() => toggle("extend")}>Extend deadline</button>}
          {c.status === "UPCOMING" && plain("Start challenge", "start", true)}
          {c.status === "LIVE" && plain("Close submissions", "close")}
          {c.status === "SUBMISSIONS_CLOSED" && plain("Start judging", "judge")}
          {isJudging && <><button type="button" className="btn btn-secondary" disabled={busy || !placed} onClick={onSavePlaces}>Save places</button><button type="button" className="btn" disabled={busy} aria-expanded={form === "publish"} onClick={() => toggle("publish")}><Trophy size={17} /> Publish results</button></>}
          {c.status === "RESULTS_ANNOUNCED" && plain("Mark completed", "complete")}
          {stageOf(c.status) === "RESULTS" && plain("Archive challenge", "archive")}
        </div>}
      </div>
      {editable && form === "extend" && <form className="form-stack wf-inset" onSubmit={async e => { e.preventDefault(); if (await onExtend(new Date(until).toISOString())) { setForm(null); setUntil(""); } }}>
        <InputField label="New submission deadline" type="datetime-local" value={until} min={c.deadline ? localMinute(new Date(new Date(c.deadline).getTime() + 60000).toISOString()) : undefined} onChange={setUntil} required hint="Everyone who joined or submitted is told. The results date moves too." />
        <div className="actions"><button className="btn" disabled={busy || !until}>{busy ? "Saving…" : "Extend deadline"}</button><button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setForm(null)}>Cancel</button></div>
      </form>}
      {editable && isJudging && form === "publish" && <div className="wf-inset wf-stack" role="group" aria-label="Publish the results">
        <h3>{placed ? "Publish the results?" : "Choose a winner first"}</h3>
        <p>{placed ? "Everyone who took part is told, and the winners get a badge that anyone can see on their profile. You cannot take this back." : "Give at least one submission a place below."}</p>
        <div className="actions">{placed > 0 && <button type="button" className="btn" disabled={busy} onClick={async () => { if (await onPublish()) setForm(null); }}>{busy ? "Publishing…" : "Yes, publish the results"}</button>}<button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setForm(null)}>Cancel</button></div>
      </div>}
    </section>
  );
}

/** One select for each submission. A place given to one submission cannot be given to another. */
function PlacePicker({ challenge, submission: s, placeOf, taken, onChange }: { challenge: ChallengeDto; submission: SubmissionDto; placeOf: (s: SubmissionDto) => string; taken: Set<string>; onChange: (place: string) => void }) {
  const value = placeOf(s), rewards = challenge.brief.rewards, label = "Place for " + s.builder.displayName;
  const ranks = rewards.length ? rewards.map(r => ({ rank: r.rank, text: `${placeName(r.rank)}${r.label ? ": " + r.label : ""}` })) : Array.from({ length: 20 }, (_, i) => ({ rank: i + 1, text: placeName(i + 1) }));
  return <select className="input wf-place" aria-label={label} value={value} onChange={e => onChange(e.target.value)}><option value="">No place</option>{ranks.map(r => <option key={r.rank} value={String(r.rank)} disabled={value !== String(r.rank) && taken.has(String(r.rank))}>{r.text}</option>)}</select>;
}

function InviteDrawer({ companyId, isPrivate, busy, onSend, onClose }: { companyId: string; isPrivate: boolean; busy: boolean; onSend: (builderIds: string[], message: string) => void; onClose: () => void }) {
  const saved = usePagedCollection<TalentCandidate>(`/companies/${companyId}/talent?saved=true&limit=50`), people = saved.items.filter(p => !p.unavailable);
  const [chosen, setChosen] = useState<string[]>([]), [note, setNote] = useState("");
  return (
    <Drawer title="Invite saved talent" onClose={onClose}>
      <div className="form-stack">
        <p className="subtle">{isPrivate ? "Only the people you invite can see this challenge." : "They get a notification with a link to this challenge."}</p>
        <Feedback error message={saved.error} />
        {saved.loading ? <CardGridSkeleton cards={3} label="Loading saved talent" /> : people.length ? <ul className="wf-people">{people.map(p => (
          <li key={p.id}><label><input type="checkbox" checked={chosen.includes(p.id)} onChange={() => setChosen(old => old.includes(p.id) ? old.filter(id => id !== p.id) : [...old, p.id])} /><Photo name={p.name} url={p.avatarUrl} /><span><strong>{p.name}</strong><small>{[p.headline ?? "Proof builder", ...p.skills.slice(0, 3).map(s => s.name)].join(", ")}</small></span></label></li>
        ))}</ul> : !saved.error && !saved.cursor && <Empty title="No saved talent" description="Save people from Find talent, then invite them here." action={<Link className="btn btn-secondary" href="/company/talent">Find talent</Link>} />}
        {saved.cursor && <button type="button" className="btn btn-secondary load-more" disabled={saved.busy} onClick={saved.more}>Load more people</button>}
        <InputField label="Invitation message (optional)" value={note} onChange={setNote} multiline maxLength={1000} />
        <div className="actions"><button type="button" className="btn" disabled={!chosen.length || busy} onClick={() => onSend(chosen, note.trim())}>{busy ? "Sending…" : chosen.length > 1 ? `Invite ${chosen.length} people` : "Invite"}</button><button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button></div>
      </div>
    </Drawer>
  );
}

function JobInviteDrawer({ name, jobs, startId, busy, onSend, onClose }: { name: string; jobs: { id: string; title: string; type: string }[]; startId: string; busy: boolean; onSend: (jobId: string) => void; onClose: () => void }) {
  const [jobId, setJobId] = useState(startId);
  return (
    <Drawer title={`Invite ${name} to a job`} onClose={onClose}>
      <form className="form-stack" onSubmit={(e: FormEvent) => { e.preventDefault(); if (jobId) onSend(jobId); }}>
        <p className="subtle">They get your invitation with a kind word about this work.</p>
        <InputField label="Open job" value={jobId} onChange={setJobId} required options={[["", jobs.length ? "Choose a job" : "You have no open jobs"], ...jobs.map((j): [string, string] => [j.id, `${j.title} (${formatEnumLabel(j.type)})`])]} />
        <div className="actions"><button className="btn" disabled={!jobId || busy}><Send size={17} /> {busy ? "Sending…" : "Send invitation"}</button><button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button></div>
      </form>
    </Drawer>
  );
}

function Brief({ challenge: c }: { challenge: ChallengeDto }) {
  const b = c.brief;
  return (
    <section className="wf-stack" style={{ gap: 24 }} aria-labelledby="brief-heading">
      <h2 id="brief-heading">The brief</h2>
      <p className="wf-prose">{b.objective || "No objective yet."}</p>
      <div className="wf-halves"><Written title="What to do" text={b.requirements} asList /><Written title="What to hand in" text={b.deliverables} asList /><Written title="How the work is judged" text={b.criteria.join("\n")} asList />
        {b.skills.length > 0 && <div className="wf-stack"><h3>Skills</h3><div className="tag-row">{b.skills.map(s => <span className="skill-tag" key={s}>{s}</span>)}</div></div>}
      </div>
      <dl className="wf-meta"><div><dt>Format</dt><dd>{c.format === "SPRINT" ? "Time-boxed sprint" : "Standard challenge"}</dd></div>{b.location && <div><dt>Where</dt><dd>{b.location}</dd></div>}{b.experience && <div><dt>Experience</dt><dd>{b.experience}</dd></div>}</dl>
      {b.rewards.length > 0 && <div className="wf-stack"><h3>Prizes</h3><ul className="wf-prizes">{b.rewards.map((r, i) => { const { value, detail } = rewardText(r); return <li key={r.rank} className={matClass(i)}><Trophy size={26} aria-hidden="true" /><span>{placeName(r.rank)}</span><strong>{value}</strong>{detail && <span>{detail}</span>}</li>; })}</ul></div>}
      {!!c.resources?.length && <div><h3>Pictures and files</h3><MediaGallery files={c.resources} /></div>}
    </section>
  );
}

/** One challenge. `?submission=` opens one builder's work, so Back and shared links work. */
export function ChallengeManagement({ id }: { id: string }) {
  const { data, capabilities } = useWorkspace(), company = data.company!, editable = canRecruit(company), openId = useSearchParams().get("submission");
  const result = useResource<{ data: ChallengeDto }>("/challenges/" + id), challenge = result.data?.data;
  const media = useResource<{ data: CompanyMedia }>(capabilities.media ? "/companies/" + company.id + "/media" : null);
  const sent = usePagedCollection<SubmissionDto>("/challenges/" + id + "/submissions?limit=100", editable);
  const [editing, setEditing] = useState(false), [inviting, setInviting] = useState(false), [hiring, setHiring] = useState<SubmissionDto | null>(null);
  const [filter, setFilter] = useState<SubmissionFilter>("ALL"), [order, setOrder] = useState<"NEW" | "OLD">("NEW"), [places, setPlaces] = useState<Places>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { setError(""); setMessage(""); }, [openId]);

  if (result.loading) return <DetailSkeleton label="Loading challenge" />;
  if (!challenge) return <Empty title="Challenge unavailable" description={result.error || "This challenge could not be found."} action={<Link className="btn" href="/company/challenges">All challenges</Link>} />;
  if (editing) return <ChallengeEditor initial={challenge} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); result.reload(); }} />;

  const run: Run = async (action, success) => {
    setBusy(true); setError(""); setMessage("");
    try { await action(); setMessage(success); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "This did not work. Please try again."); return false; }
    finally { setBusy(false); }
  };
  // The answer has no pictures or counts, so keep the ones already here.
  const merge = (next: Partial<ChallengeDto>) => result.setData({ data: { ...challenge, ...next } });
  const lifecycle = async (action: string) => merge((await post(`/challenges/${id}/lifecycle`, { action })).data);
  const placeOf = (s: SubmissionDto) => places[s.id] ?? s.winnerRank?.toString() ?? "", taken = new Set(sent.items.map(placeOf).filter(Boolean)), isJudging = stageOf(challenge.status) === "JUDGING", canStillSubmit = ["UPCOMING", "LIVE"].includes(stageOf(challenge.status));
  async function savePlaces() {
    // The server replaces every place, so a winner that is not loaded here would lose theirs.
    if (sent.cursor) throw new Error("Load all submissions first, so that no place is lost.");
    await post(`/challenges/${id}/winners`, { winners: sent.items.filter(placeOf).map(s => ({ submissionId: s.id, rank: Number(placeOf(s)) })) }, "PUT");
    sent.setItems(old => old.map(s => placeOf(s) ? { ...s, winnerRank: Number(placeOf(s)), status: "WINNER" } : s.winnerRank || s.status === "WINNER" ? { ...s, winnerRank: null, status: "SUBMITTED" } : s));
    setPlaces({});
  }
  const openJobs = data.opportunities.filter(o => o.status === "PUBLISHED"), linked = data.opportunities.find(o => o.id === challenge.linkedOpportunityId);
  const picker = (s: SubmissionDto) => editable && isJudging && <PlacePicker challenge={challenge} submission={s} placeOf={placeOf} taken={taken} onChange={place => setPlaces(old => ({ ...old, [s.id]: place }))} />;
  const shown = sent.items.filter(s => matchesFilter(s, filter)).sort((a, b) => (order === "NEW" ? -1 : 1) * (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  const href = (s: SubmissionDto) => `/company/challenges/${id}?submission=${s.id}`;
  const jobDrawer = hiring && <JobInviteDrawer name={hiring.builder.displayName} jobs={openJobs} startId={linked?.status === "PUBLISHED" ? linked.id : ""} busy={busy} onClose={() => setHiring(null)}
    onSend={async jobId => { await run(() => post(`/opportunities/${jobId}/invite`, { builderId: hiring.builder.id, message: `We were impressed by your submission to ${challenge.title}. We'd love for you to consider this opportunity.` }), `Invitation sent to ${hiring.builder.displayName}.`); setHiring(null); }} />;

  if (openId && editable) {
    const open = sent.items.find(s => s.id === openId);
    if (sent.loading) return <DetailSkeleton label="Loading submission" />;
    if (!open) return <Empty title="This submission could not be opened" description={sent.error || "It may have been removed."} action={<Link className="btn" href={"/company/challenges/" + id}>All submissions</Link>} />;
    return <><SubmissionReview key={open.id} challenge={challenge} submission={open} order={shown.some(s => s.id === open.id) ? shown : sent.items} href={href} busy={busy} error={error} message={message} canMessage={capabilities.messages} place={picker(open)} hasUnsavedPlaces={Object.keys(places).length > 0} run={run}
      onChange={change => sent.setItems(old => old.map(s => s.id === open.id ? { ...s, ...change } : s))} onInvite={() => setHiring(open)} />{jobDrawer}</>;
  }

  return (
    <div className="wf-page">
      <RoleCover coverUrl={challenge.coverUrl ?? media.data?.data.coverUrl} coverAlt={challenge.coverUrl ? challenge.title + " cover" : ""} logoUrl={company.logoUrl} companyName={company.displayName} backHref="/company/challenges" backLabel="Challenges" title={challenge.title} by={`${challenge.brief.type}, ${challenge.visibility === "PRIVATE" ? "by invitation" : "open to all builders"}`}
        actions={<><StatusBadge value={stageOf(challenge.status)} />{editable && ["UPCOMING", "LIVE", "SUBMISSIONS_CLOSED", "JUDGING"].includes(challenge.status) && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setInviting(true)}><UserPlus size={18} /> Invite talent</button>}</>} />
      {(error || message) && <div><Feedback error message={error} /><Feedback message={message} /></div>}
      <NextStep challenge={challenge} editable={editable} busy={busy} placed={taken.size} onEdit={() => setEditing(true)} onLifecycle={action => void run(() => lifecycle(action), "Challenge updated.")}
        onExtend={iso => run(async () => merge((await post(`/challenges/${id}/extend`, { deadline: iso })).data), "Deadline extended. Everyone who takes part has been told.")}
        onSavePlaces={() => void run(savePlaces, "Places saved. Only your team sees them until you publish.")} onPublish={() => run(async () => { await savePlaces(); await lifecycle("announce"); }, "Results published. The winners have their badges and everyone has been told.")} />
      <FactTiles label="About this challenge" items={facts(challenge, linked?.title)} />
      {challenge.status !== "DRAFT" && <section aria-labelledby="submissions-heading">
        <div className="wf-head"><h2 id="submissions-heading">The work</h2>{sent.items.length > 1 && <select className="input wf-sort" aria-label="Sort submissions" value={order} onChange={e => setOrder(e.target.value as typeof order)}><option value="NEW">Newest first</option><option value="OLD">Oldest first</option></select>}</div>
        <Feedback error message={sent.error} />
        {!editable ? <div className="wf-empty"><h3>Only recruiters see the work</h3><p>Ask an admin of your company if you need to judge this challenge.</p></div>
          : sent.loading ? <div className="proof-skeleton"><CardGridSkeleton cards={3} label="Loading submissions" /></div>
            : !sent.items.length ? !sent.error && <div className="wf-empty"><h3>{canStillSubmit ? "No submissions yet" : "No submissions"}</h3><p>{challenge.status === "UPCOMING" ? "Builders can submit once the challenge opens." : canStillSubmit ? "The proof builders send appears here." : "Nobody sent a proof for this challenge."}</p></div>
              : <div className="wf-stack" style={{ gap: 20 }}>
                <div className="wf-tabs" role="group" aria-label="Filter submissions">{FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label} <span>{sent.items.filter(s => matchesFilter(s, value)).length}</span></button>)}</div>
                {shown.length ? <ul className="wf-works wide">{shown.map((s, i) => (
                  <li key={s.id} className="wf-work" data-testid="submission-card">
                    <WorkArt src={s.thumbnailUrl} title={s.snapshot.title} index={i} />
                    <div className="wf-person"><Photo name={s.builder.displayName} url={s.builder.avatarUrl} /><div><h3><Link href={href(s)}><span className="visually-hidden">Review </span>{s.builder.displayName}<span className="visually-hidden">: {s.snapshot.title}</span></Link></h3><p>{submissionLabel(s)}</p></div></div>
                    {picker(s)}
                  </li>
                ))}</ul> : <p className="subtle">No submissions here.</p>}
                {sent.cursor && <button type="button" className="btn btn-secondary load-more" disabled={sent.busy} onClick={sent.more}>Load more submissions</button>}
              </div>}
      </section>}
      <Brief challenge={challenge} />
      {inviting && <InviteDrawer companyId={company.id} isPrivate={challenge.visibility === "PRIVATE"} busy={busy} onClose={() => setInviting(false)} onSend={async (builderIds, note) => { await run(() => post(`/challenges/${id}/invites`, { builderIds, message: note || undefined }), builderIds.length === 1 ? "Invitation sent." : `${builderIds.length} invitations sent.`); setInviting(false); }} />}
    </div>
  );
}
