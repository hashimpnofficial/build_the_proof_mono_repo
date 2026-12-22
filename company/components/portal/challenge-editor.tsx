/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ChartBar, Clock, Code2, Globe, Lock, MapPin, Megaphone, Palette, Plus, Save, Trash2, Trophy, Users } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";
import { placeName, rewardText } from "@/lib/challenge";
import { localDay, missingToPublish } from "@/lib/challenge-review";
import { dayText } from "@/lib/review";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import type { ChallengeBrief, ChallengeDto } from "@/lib/workspace-api";
import { ChallengeMediaEditor } from "./challenge-media-editor";
import { Empty, Feedback, InputField, Stepper } from "./ui";
import { FactTiles, matClass } from "./work";

const EMPTY: ChallengeBrief = { type: "Design challenge", category: "", skills: [], objective: "", requirements: "", deliverables: "", criteria: [], rewards: [{ rank: 1, label: "First prize", currency: "INR" }], location: "Remote", experience: "Open to all" };
const STEPS = ["Basic details", "Challenge brief", "Timeline and rewards", "Review"];
const TYPES = [["Design challenge", "Design", Palette], ["Development challenge", "Development", Code2], ["Marketing challenge", "Marketing", Megaphone], ["Business challenge", "Business", ChartBar]] as const;
const CRITERIA = ["Quality of work", "Creativity", "Problem solving", "User experience", "Technical execution", "Relevance to brief"];
const MAX = 20;
const startOf = (day: string) => new Date(day + "T00:00:00"), endOf = (day: string) => new Date(day + "T23:59:59"), same = (v: string): [string, string] => [v, v];

function Card({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return <section className="wf-card"><div><h2>{title}</h2>{text && <p className="subtle">{text}</p>}</div><div className="form-stack" style={{ marginTop: 20 }}>{children}</div></section>;
}

/** How long people have, or what is wrong with the dates. */
function lengthText(startsAt: string, deadline: string): string {
  const from = startsAt ? startOf(startsAt) : new Date(new Date().toDateString()), days = Math.round((endOf(deadline).getTime() - from.getTime()) / 86400000);
  return days < 1 ? "The deadline must be after the start date." : `People have ${days} ${days === 1 ? "day" : "days"}${startsAt ? "" : " from today"}. Submissions close at the end of the last day.`;
}

/** The top of the page builders will see. */
function Preview({ title, brief, deadline, company, coverUrl }: { title: string; brief: ChallengeBrief; deadline: string; company: { displayName: string; logoUrl: string | null }; coverUrl: string | null }) {
  const first = brief.rewards[0];
  return (
    <article className="wf-preview" aria-label="Preview">
      <div className="wf-preview-top">{coverUrl && <img src={coverUrl} alt={(title || "Challenge") + " cover"} />}</div>
      <div className="wf-preview-body">
        <span className="wf-logo" aria-hidden="true">{company.logoUrl ? <img src={company.logoUrl} alt="" /> : company.displayName.slice(0, 1)}</span>
        <h2>{title || "Your challenge title"}</h2>
        <p className="subtle">{company.displayName}</p>
        <p className="wf-clamp">{brief.objective || "Your objective appears here."}</p>
        <ul className="wf-preview-facts">
          <li><Clock size={18} /> {deadline ? "Closes " + dayText(endOf(deadline).toISOString()) : "No deadline yet"}</li>
          {first && <li><Trophy size={18} /> {rewardText(first).value}</li>}
          <li><MapPin size={18} /> {brief.location || "Anywhere"}</li>
          <li><Users size={18} /> {brief.experience}</li>
        </ul>
        {brief.skills.length > 0 && <div className="tag-row">{brief.skills.slice(0, 8).map(s => <span className="skill-tag" key={s}>{s}</span>)}</div>}
      </div>
    </article>
  );
}

export function ChallengeEditor({ initial, onSaved, onCancel }: { initial?: ChallengeDto; onSaved?: (challenge: ChallengeDto) => void; onCancel?: () => void }) {
  const { data } = useWorkspace(), company = data.company!, router = useRouter(), form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(initial?.title ?? ""), [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">(initial?.visibility ?? "PUBLIC"), [format, setFormat] = useState<"STANDARD" | "SPRINT">(initial?.format ?? "STANDARD");
  const [linkedJob, setLinkedJob] = useState(initial?.linkedOpportunityId ?? ""), [isHiring, setIsHiring] = useState(Boolean(initial?.linkedOpportunityId)), [brief, setBrief] = useState<ChallengeBrief>(initial?.brief ?? EMPTY);
  const [startsAt, setStartsAt] = useState(localDay(initial?.startsAt)), [deadline, setDeadline] = useState(localDay(initial?.deadline)), [resultsDueAt, setResultsDueAt] = useState(localDay(initial?.resultsDueAt));
  const [step, setStep] = useState(0), [saved, setSaved] = useState(initial), [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? null), [ownCriterion, setOwnCriterion] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const update = (key: keyof ChallengeBrief) => (value: string) => setBrief(old => ({ ...old, [key]: value }));
  const toggle = (key: "skills" | "criteria", value: string) => setBrief(old => ({ ...old, [key]: old[key].includes(value) ? old[key].filter(v => v !== value) : old[key].length < MAX ? [...old[key], value] : old[key] }));
  const setReward = (index: number, change: Partial<ChallengeBrief["rewards"][number]>) => setBrief(old => ({ ...old, rewards: old.rewards.map((r, i) => i === index ? { ...r, ...change } : r) }));

  if (!canRecruit(company)) return <Empty title="Recruiter access required" description="Ask an Admin for permission to manage company challenges." />;
  const openJobs = data.opportunities.filter(o => o.status === "PUBLISHED"), missing = missingToPublish(brief, startsAt, deadline);

  function go(next: number) {
    if (busy || (next > step && !form.current?.reportValidity())) return;
    setError(""); setStep(next);
  }
  async function persist(): Promise<ChallengeDto> {
    const body = JSON.stringify({
      title, visibility, format, brief, linkedOpportunityId: linkedJob || null,
      startsAt: startsAt ? startOf(startsAt).toISOString() : null, deadline: deadline ? endOf(deadline).toISOString() : null,
      ...(resultsDueAt ? { resultsDueAt: endOf(resultsDueAt).toISOString() } : {}),
    });
    const response = await apiClient(saved ? "/challenges/" + saved.id : "/companies/" + company.id + "/challenges", { method: saved ? "PATCH" : "POST", body });
    setSaved(response.data);
    return response.data;
  }
  async function save(publish = false) {
    setBusy(true); setError(""); setMessage("");
    try {
      const draft = await persist();
      setMessage("Draft saved.");
      if (!publish) return onSaved?.(draft);
      await apiClient("/challenges/" + draft.id + "/lifecycle", { method: "POST", body: JSON.stringify({ action: "publish" }) });
      if (initial) onSaved?.(draft); else router.push("/company/challenges/" + draft.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save your challenge."); }
    finally { setBusy(false); }
  }

  return (
    <div className="wf-page" style={{ gap: 24 }}>
      <header className="wf-stack">
        <div>{onCancel ? <button type="button" className="text-link" onClick={onCancel}><ArrowLeft size={16} /> Back to the challenge</button> : <Link className="text-link" href="/company/challenges"><ArrowLeft size={16} /> All challenges</Link>}</div>
        <div><h1 className="wf-title">{initial ? "Edit your challenge" : "Create a challenge"}</h1><p className="wf-by">Ask for a small piece of real work, and see who does it best.</p></div>
      </header>
      <Stepper steps={STEPS} step={step} onChange={go} />
      <Feedback message={error} error /><Feedback message={message} />
      <div className="editor-layout">
        <form ref={form} className="editor-form" onSubmit={e => { e.preventDefault(); if (step < 3) go(step + 1); else void save(true); }}>
          {step === 0 && <>
            <Card title="What kind of work is it?">
              <div className="wf-types" role="group" aria-label="Challenge type">{TYPES.map(([value, label, Icon], i) => <button key={value} type="button" className="wf-choice" aria-pressed={brief.type === value} onClick={() => update("type")(value)}><span className={matClass(i)} aria-hidden="true"><Icon size={34} /></span><strong>{label}</strong></button>)}</div>
              <InputField label="Challenge title" value={title} onChange={setTitle} required maxLength={160} placeholder="For example: Design a landing page for a payments product" />
              <div className="form-grid">
                <InputField label="Category" value={brief.category} onChange={update("category")} options={[["", "Choose category"], ...data.skillCategories.map((c): [string, string] => [c.slug, c.name])]} />
                <InputField label="Challenge format" value={format} onChange={v => setFormat(v as "STANDARD" | "SPRINT")} options={[["STANDARD", "Standard challenge"], ["SPRINT", "Time-boxed sprint"]]} />
              </div>
              <div className="field"><span className="field-label">Skills required</span><div className="skill-selector" role="group" aria-label="Skills required">{data.skills.map(s => <button key={s.id} type="button" className={"tag" + (brief.skills.includes(s.name) ? " active" : "")} aria-pressed={brief.skills.includes(s.name)} onClick={() => toggle("skills", s.name)}>{s.name}</button>)}</div></div>
            </Card>
            <Card title="Who can take part?">
              <div className="form-grid">
                <InputField label="Participation Visibility" value={visibility} onChange={v => setVisibility(v as "PUBLIC" | "PRIVATE")} options={[["PUBLIC", "Public (Open to all builders)"], ["PRIVATE", "Private (Invite-only by company)"]]} hint={visibility === "PRIVATE" ? "Only builders you invite can see it and join." : "Every builder can see it and join."} />
                <InputField label="Experience level" value={brief.experience} onChange={update("experience")} options={["Open to all", "Entry level", "Experienced professionals"].map(same)} />
              </div>
              <InputField label="Location / Working Mode" value={brief.location} onChange={update("location")} maxLength={160} placeholder="Remote, Hybrid, or On-site" />
              <label className="wf-tick"><input type="checkbox" checked={isHiring} onChange={e => { setIsHiring(e.target.checked); if (!e.target.checked) setLinkedJob(""); }} /><span><strong>This challenge is for hiring</strong><small>Link a job, so you can invite the people who do well.</small></span></label>
              {isHiring && <InputField label="Linked job" value={linkedJob} onChange={setLinkedJob} options={[["", "Choose a published job"], ...openJobs.map((o): [string, string] => [o.id, o.title])]} hint={openJobs.length ? "You can invite winners and finalists to this job." : "Publish a job first, then link it here."} />}
            </Card>
          </>}
          {step === 1 && <>
            <Card title="The brief" text="Say what the work is for and what a good answer looks like.">
              <InputField label="Objective" value={brief.objective} onChange={update("objective")} multiline maxLength={4000} hint="At least 20 characters are needed to publish." />
              <InputField label="Requirements" value={brief.requirements} onChange={update("requirements")} multiline maxLength={10000} hint="One on each line reads best." />
              <InputField label="Deliverables" value={brief.deliverables} onChange={update("deliverables")} multiline maxLength={4000} hint="Put each file, link or thing to hand in on its own line. Builders tick them off before they submit." />
            </Card>
            <Card title="Pictures and files" text="The cover is the first thing builders see.">
              <ChallengeMediaEditor initial={saved} ensureChallenge={persist} onCover={setCoverUrl} onBusy={setBusy} />
            </Card>
            <Card title="How will you judge the work?" text="Builders see this list.">
              <div className="criteria-grid">{[...new Set([...CRITERIA, ...brief.criteria])].map(c => <label key={c}><input type="checkbox" checked={brief.criteria.includes(c)} onChange={() => toggle("criteria", c)} />{c}</label>)}</div>
              <div className="wf-add"><input className="input" aria-label="Custom evaluation criterion" value={ownCriterion} onChange={e => setOwnCriterion(e.target.value)} maxLength={160} placeholder="Add your own" /><button type="button" className="btn btn-secondary" disabled={!ownCriterion.trim() || brief.criteria.length >= MAX} onClick={() => { if (!brief.criteria.includes(ownCriterion.trim())) toggle("criteria", ownCriterion.trim()); setOwnCriterion(""); }}>Add</button></div>
            </Card>
          </>}
          {step === 2 && <>
            <Card title="Dates" text={`In your time zone, ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`}>
              <div className="form-grid"><InputField label="Start date" type="date" value={startsAt} onChange={setStartsAt} hint="Leave empty to open as soon as you publish." /><InputField label="Submission deadline" type="date" value={deadline} onChange={setDeadline} required /></div>
              {deadline && <p className="subtle" role="status">{lengthText(startsAt, deadline)}</p>}
              <InputField label="Results due date" type="date" value={resultsDueAt} onChange={setResultsDueAt} hint="Leave empty for 7 days after the deadline." />
            </Card>
            <Card title="Prizes" text="Your company gives these to the winners directly.">
              <div className="reward-list">{brief.rewards.map((reward, i) => (
                <div className={matClass(i) + " wf-prize-edit"} key={i} role="group" aria-label={placeName(i + 1)}>
                  <div><strong><Trophy size={20} /> {placeName(i + 1)}</strong><button className="btn btn-secondary" type="button" aria-label={"Remove " + placeName(i + 1).toLowerCase()} onClick={() => setBrief(old => ({ ...old, rewards: old.rewards.filter((_, n) => n !== i).map((r, n) => ({ ...r, rank: n + 1 })) }))}><Trash2 size={16} /> Remove</button></div>
                  <InputField label="Reward description" value={reward.label} onChange={label => setReward(i, { label })} maxLength={160} />
                  <div className="form-grid"><InputField label="Amount (optional)" type="number" min={0} value={reward.amount?.toString() ?? ""} onChange={v => setReward(i, { amount: v === "" ? undefined : Number(v) })} /><InputField label="Currency" value={reward.currency} onChange={currency => setReward(i, { currency })} options={["INR", "USD", "EUR"].map(same)} /></div>
                </div>
              ))}</div>
              <div><button type="button" className="btn btn-secondary" disabled={brief.rewards.length >= MAX} onClick={() => setBrief(old => ({ ...old, rewards: [...old.rewards, { rank: old.rewards.length + 1, label: "", currency: "INR" }] }))}><Plus size={17} /> Add a prize</button></div>
            </Card>
          </>}
          {step === 3 && <Card title={missing.length ? "Almost ready" : "Ready to publish"} text={missing.length ? "Finish these first. You can save a draft at any time." : "You can change the brief until the first submission arrives."}>
            {missing.length > 0 && <ul className="wf-list">{missing.map(m => <li key={m}>{m}</li>)}</ul>}
            <FactTiles label="Challenge summary" items={[
              { icon: visibility === "PRIVATE" ? <Lock size={22} /> : <Globe size={22} />, value: visibility === "PRIVATE" ? "By invitation" : "All builders", label: "Who can take part" },
              { icon: <Clock size={22} />, value: startsAt ? dayText(startOf(startsAt).toISOString()) : "When you publish", label: "Opens" },
              { icon: <Clock size={22} />, value: deadline ? dayText(endOf(deadline).toISOString()) : "Not set", label: "Deadline" },
              { icon: <Trophy size={22} />, value: resultsDueAt ? dayText(endOf(resultsDueAt).toISOString()) : "7 days later", label: "Results due" },
            ]} />
            <dl className="wf-meta">
              <div><dt>Format</dt><dd>{format === "SPRINT" ? "Time-boxed sprint" : "Standard challenge"}</dd></div>
              {linkedJob && <div><dt>Linked job</dt><dd>{data.opportunities.find(o => o.id === linkedJob)?.title ?? "Chosen"}</dd></div>}
              <div><dt>Judged on</dt><dd>{brief.criteria.join(", ") || "Nothing chosen"}</dd></div>
            </dl>
          </Card>}
          <div className="editor-actions">
            <button type="button" className="btn btn-secondary" disabled={busy || title.trim().length < 5} onClick={() => void save()}><Save size={17} /> Save draft</button>
            <div className="actions">
              {step > 0 && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => go(step - 1)}>Back</button>}
              <button className="btn" type="submit" disabled={busy || (step === 3 && missing.length > 0)}>{busy ? "Saving…" : step === 3 ? "Publish challenge" : "Continue"}{!busy && step < 3 && <ArrowRight size={16} />}</button>
            </div>
          </div>
        </form>
        <aside className="editor-preview" aria-label="What builders will see"><strong>What builders will see</strong><Preview title={title} brief={brief} deadline={deadline} company={company} coverUrl={coverUrl} /></aside>
      </div>
    </div>
  );
}
