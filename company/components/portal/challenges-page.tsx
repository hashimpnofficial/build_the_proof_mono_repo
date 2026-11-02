/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bookmark, Briefcase, Calendar, MessageSquare, Plus, Save, Send, Trophy, UploadCloud, Zap } from "@/lib/icons";
import { useWorkspace, canRecruit } from "@/lib/workspace";
import { apiClient } from "@/lib/api/client";
import { uploadWorkspaceFile, useResource, type ChallengeBrief, type ChallengeDto, type PageResult, type SubmissionDto, type TalentCandidate } from "@/lib/workspace-api";
import { StatusBadge } from "@/components/common";
import { Drawer, Empty, Feedback, InputField, PageBanner, Panel, Skeleton, Stepper } from "./ui";

const emptyBrief: ChallengeBrief = {
  type: "Design challenge",
  category: "",
  skills: [],
  objective: "",
  requirements: "",
  deliverables: "",
  criteria: [],
  rewards: [{ rank: 1, label: "First prize", currency: "INR" }],
  location: "Remote",
  experience: "Open to all"
};

const steps = ["Basic details", "Challenge brief", "Timeline and rewards", "Review"];

export function getChallengeStage(c: ChallengeDto): "DRAFT" | "UPCOMING" | "LIVE" | "JUDGING" | "RESULTS" | "ARCHIVED" {
  if (c.status === "DRAFT") return "DRAFT";
  if (c.status === "UPCOMING") return "UPCOMING";
  if (c.status === "LIVE") return "LIVE";
  if (c.status === "SUBMISSIONS_CLOSED" || c.status === "JUDGING") return "JUDGING";
  if (c.status === "RESULTS_ANNOUNCED" || c.status === "COMPLETED") return "RESULTS";
  return "ARCHIVED";
}

export function ChallengeEditor({ initial, onSaved }: { initial?: ChallengeDto; onSaved?: (challenge: ChallengeDto) => void }) {
  const { data } = useWorkspace(), company = data.company!, router = useRouter(), form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">(initial?.visibility ?? "PUBLIC");
  const [format, setFormat] = useState<"STANDARD" | "SPRINT">(initial?.format ?? "STANDARD");
  const [linkedOpportunityId, setLinkedOpportunityId] = useState(initial?.linkedOpportunityId ?? "");
  const [brief, setBrief] = useState<ChallengeBrief>(initial?.brief ?? emptyBrief);
  const [startsAt, setStartsAt] = useState(initial?.startsAt?.slice(0, 10) ?? "");
  const [deadline, setDeadline] = useState(initial?.deadline?.slice(0, 10) ?? "");
  const [resultsDueAt, setResultsDueAt] = useState(initial?.resultsDueAt?.slice(0, 10) ?? "");
  const [step, setStep] = useState(0);
  const [id, setId] = useState(initial?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resources, setResources] = useState(initial?.resourceObjectIds ?? []);
  const [customCriterion, setCustomCriterion] = useState("");

  const update = (key: keyof ChallengeBrief) => (value: string) => setBrief(old => ({ ...old, [key]: value }));

  if (!canRecruit(company)) return <Empty title="Recruiter access required" description="Ask an Admin for permission to manage company challenges." />;

  function go(next: number) {
    if (next > step && !form.current?.reportValidity()) return;
    setStep(next);
  }

  async function persist() {
    const payload = {
      title,
      visibility,
      format,
      linkedOpportunityId: linkedOpportunityId || null,
      brief,
      startsAt: startsAt ? new Date(startsAt + "T00:00:00").toISOString() : null,
      deadline: deadline ? new Date(deadline + "T23:59:59").toISOString() : null,
      ...(resultsDueAt ? { resultsDueAt: new Date(resultsDueAt + "T23:59:59").toISOString() } : {})
    };
    const response = await apiClient(id ? "/challenges/" + id : "/companies/" + company.id + "/challenges", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(payload)
    });
    setId(response.data.id);
    return response.data as ChallengeDto;
  }

  async function save(publish = false) {
    setBusy(true);
    setError("");
    try {
      let result = await persist();
      setMessage("Challenge draft saved.");
      if (publish) {
        const r = await apiClient("/challenges/" + result.id + "/lifecycle", {
          method: "POST",
          body: JSON.stringify({ action: "publish" })
        });
        result = r.data;
        router.push("/company/challenges/" + result.id);
      } else onSaved?.(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your challenge.");
    } finally {
      setBusy(false);
    }
  }

  async function addResource(file: File) {
    setBusy(true);
    setError("");
    try {
      const result = await persist();
      const r = await uploadWorkspaceFile("/challenges/" + result.id + "/resources", file);
      setResources(old => [...old, r.data.objectId]);
      setMessage("Reference file uploaded.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload resource.");
    } finally {
      setBusy(false);
    }
  }

  const criteria = ["Quality of work", "Creativity", "Problem solving", "User experience", "Technical execution", "Relevance to brief"];

  return (
    <div className="page-stack">
      <PageBanner title={initial ? "Edit" : "Create"} accent="Challenge" description="Discover great talent through practical, real-world work.">
        <Link className="btn btn-secondary btn-sm" href="/company/challenges">Manage challenges</Link>
      </PageBanner>
      <Stepper steps={steps} step={step} onChange={go} />
      <Feedback message={error} error />
      <Feedback message={message} />
      <div className="editor-layout">
        <form ref={form} className="editor-form" onSubmit={e => { e.preventDefault(); if (step < 3) go(step + 1); else void save(true); }}>
          {step === 0 && (
            <Panel title="Basic information" description="Start with the key details about your challenge.">
              <div className="form-stack">
                <InputField label="Challenge title" value={title} onChange={setTitle} required maxLength={160} placeholder="e.g. Design a landing page for a fintech product" />
                <div className="form-grid">
                  <InputField label="Challenge type" value={brief.type} onChange={update("type")} options={["Design challenge", "Development challenge", "Marketing challenge", "Business challenge"].map(v => [v, v])} />
                  <InputField label="Category" value={brief.category} onChange={update("category")} options={[["", "Choose category"], ...data.skillCategories.map(c => [c.slug, c.name] as [string, string])]} />
                </div>
                <div className="form-grid">
                  <InputField
                    label="Participation Visibility"
                    value={visibility}
                    onChange={v => setVisibility(v as "PUBLIC" | "PRIVATE")}
                    options={[
                      ["PUBLIC", "Public (Open to all builders)"],
                      ["PRIVATE", "Private (Invite-only by company)"]
                    ]}
                    hint={visibility === "PRIVATE" ? "Only builders with an invitation or private link can view and join." : "Visible to all builders on the platform."}
                  />
                  <InputField label="Experience level" value={brief.experience} onChange={update("experience")} options={["Open to all", "Entry level", "Experienced professionals"].map(v => [v, v])} />
                </div>
                <div className="form-grid">
                  <InputField
                    label="Challenge format"
                    value={format}
                    onChange={v => setFormat(v as "STANDARD" | "SPRINT")}
                    options={[["STANDARD", "Standard challenge"], ["SPRINT", "Time-boxed sprint"]]}
                  />
                  <InputField
                    label="Linked job (optional)"
                    value={linkedOpportunityId}
                    onChange={setLinkedOpportunityId}
                    options={[["", "No linked job"], ...data.opportunities.filter(o => o.status === "PUBLISHED").map(o => [o.id, o.title] as [string, string])]}
                    hint="Winners can be invited directly to this job."
                  />
                </div>
                <div className="field">
                  <span className="field-label">Skills required</span>
                  <div className="skill-selector">
                    {data.skills.map(s => (
                      <button
                        type="button"
                        className={"tag" + (brief.skills.includes(s.name) ? " active" : "")}
                        aria-pressed={brief.skills.includes(s.name)}
                        key={s.id}
                        onClick={() => setBrief(old => ({
                          ...old,
                          skills: old.skills.includes(s.name) ? old.skills.filter(v => v !== s.name) : old.skills.length < 20 ? [...old.skills, s.name] : old.skills
                        }))}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
                <InputField label="Location / Working Mode" value={brief.location} onChange={update("location")} maxLength={160} placeholder="Remote, Hybrid, or On-site" />
              </div>
            </Panel>
          )}

          {step === 1 && (
            <>
              <Panel title="Challenge brief" description="Explain the goal, requirements, and expected deliverables.">
                <div className="form-stack">
                  <InputField label="Objective" value={brief.objective} onChange={update("objective")} multiline maxLength={4000} hint="At least 20 characters are needed to publish." />
                  <InputField label="Requirements" value={brief.requirements} onChange={update("requirements")} multiline maxLength={10000} />
                  <InputField label="Deliverables" value={brief.deliverables} onChange={update("deliverables")} multiline maxLength={4000} hint="List each required file, link, or artifact on a new line." />
                  <label className="upload-zone">
                    <UploadCloud size={26} />
                    <strong>Upload reference resources</strong>
                    <span>PDF, images, or DOCX · Up to 10 files · 10MB each</span>
                    <input
                      type="file"
                      aria-label="Upload challenge reference"
                      hidden
                      disabled={busy || title.trim().length < 5 || resources.length >= 10}
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.docx"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) void addResource(file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <small>{resources.length} reference files uploaded. Save a title before uploading.</small>
                </div>
              </Panel>
              <Panel title="Evaluation criteria">
                <div className="criteria-grid">
                  {[...new Set([...criteria, ...brief.criteria])].map(c => (
                    <label key={c}>
                      <input
                        type="checkbox"
                        checked={brief.criteria.includes(c)}
                        onChange={e => setBrief(old => ({
                          ...old,
                          criteria: e.target.checked ? [...old.criteria, c] : old.criteria.filter(v => v !== c)
                        }))}
                      />
                      {c}
                    </label>
                  ))}
                </div>
                <div className="actions">
                  <input
                    className="input"
                    aria-label="Custom evaluation criterion"
                    value={customCriterion}
                    onChange={e => setCustomCriterion(e.target.value)}
                    maxLength={160}
                    placeholder="Add a custom criterion"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!customCriterion.trim() || brief.criteria.length >= 20}
                    onClick={() => {
                      setBrief(old => ({ ...old, criteria: [...new Set([...old.criteria, customCriterion.trim()])] }));
                      setCustomCriterion("");
                    }}
                  >
                    Add
                  </button>
                </div>
              </Panel>
            </>
          )}

          {step === 2 && (
            <Panel title="Timeline and rewards" description="Set clear dates and describe what winners will receive.">
              <div className="form-stack">
                <div className="form-grid">
                  <InputField label="Start date" type="date" value={startsAt} onChange={setStartsAt} />
                  <InputField label="Submission deadline" type="date" value={deadline} onChange={setDeadline} required />
                </div>
                <div className="form-grid">
                  <InputField label="Results due date" type="date" value={resultsDueAt} onChange={setResultsDueAt} hint="Defaults to 7 days after the submission deadline." />
                  <div className="field">
                    <span className="field-label">Challenge timeline</span>
                    <p className="tiny" style={{ marginTop: 8 }}>
                      {deadline ? `Participants have until ${deadline}. Results are due ${resultsDueAt || "7 days after the deadline"}.` : "Set a deadline to calculate when results are due."}
                    </p>
                  </div>
                </div>
                <p className="tiny">Dates use {Intl.DateTimeFormat().resolvedOptions().timeZone}. Submissions close at the end of the deadline date.</p>
                <div className="reward-list">
                  {brief.rewards.map((reward, index) => (
                    <div className="reward-editor" key={index}>
                      <strong><Trophy size={18} /> Rank {index + 1}</strong>
                      <InputField label="Reward description" value={reward.label} onChange={label => setBrief(old => ({ ...old, rewards: old.rewards.map((r, i) => i === index ? { ...r, label } : r) }))} maxLength={160} />
                      <InputField label="Amount (optional)" value={reward.amount?.toString() ?? ""} type="number" min={0} onChange={amount => setBrief(old => ({ ...old, rewards: old.rewards.map((r, i) => i === index ? { ...r, amount: amount === "" ? undefined : Number(amount) } : r) }))} />
                      <InputField label="Currency" value={reward.currency} onChange={currency => setBrief(old => ({ ...old, rewards: old.rewards.map((r, i) => i === index ? { ...r, currency } : r) }))} options={[["INR", "INR"], ["USD", "USD"], ["EUR", "EUR"]]} />
                      <button className="text-link" type="button" onClick={() => setBrief(old => ({ ...old, rewards: old.rewards.filter((_, i) => i !== index).map((r, i) => ({ ...r, rank: i + 1 })) }))}>Remove</button>
                    </div>
                  ))}
                </div>
                <button type="button" className="btn btn-secondary" disabled={brief.rewards.length >= 20} onClick={() => setBrief(old => ({ ...old, rewards: [...old.rewards, { rank: old.rewards.length + 1, label: "", currency: "INR" }] }))}>
                  <Plus size={17} /> Add reward
                </button>
                <p className="tiny">Rewards are commitments made by your company. Prizes and payments are arranged directly with winners.</p>
              </div>
            </Panel>
          )}

          {step === 3 && (
            <Panel title="Review your challenge">
              <p className="subtle">Check the preview before publishing. The brief is frozen once the first submission arrives.</p>
              <div className="review-checks">
                <p><strong>Participation:</strong> {visibility === "PRIVATE" ? "Private (Invite-only)" : "Public (Open to all builders)"}</p>
                <p><strong>Company:</strong> {company.displayName} · {company.isSuspended ? "Suspended" : "Active"}</p>
                <p><strong>Timeline:</strong> {startsAt ? `Starts ${startsAt} · ` : ""}Deadline: {deadline || "Not selected"} · Results due: {resultsDueAt || "7 days after deadline"}</p>
                <p><strong>Format:</strong> {format === "SPRINT" ? "Time-boxed sprint" : "Standard challenge"}{linkedOpportunityId ? " · Linked job" : ""}</p>
                <p><strong>Evaluation criteria:</strong> {brief.criteria.join(", ") || "None selected"}</p>
              </div>
            </Panel>
          )}

          <div className="editor-actions">
            <button type="button" className="btn btn-secondary" disabled={busy || title.trim().length < 5} onClick={() => save()}>
              <Save size={17} /> Save draft
            </button>
            <div className="actions">
              {step > 0 && <button type="button" className="btn btn-secondary" onClick={() => go(step - 1)}>Back</button>}
              <button className="btn" type="submit" disabled={busy}>
                {busy ? "Saving…" : step === 3 ? "Publish challenge" : "Continue"}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </form>
        <aside className="editor-preview">
          <div className="preview-heading">
            <strong>Live preview</strong>
            <span className="badge">Participant view</span>
          </div>
          <ChallengePreview title={title} brief={brief} deadline={deadline} companyName={company.displayName} />
          <div className="editor-tips">
            <strong>Tips for a great challenge</strong>
            <p>Keep the task practical, define clear deliverables, and tell participants how you will judge their work.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function ChallengePreview({ title, brief, deadline, companyName }: { title: string; brief: ChallengeBrief; deadline: string | null; companyName: string }) {
  return (
    <article className="card challenge-preview">
      <div className="challenge-preview-art"><Zap size={60} weight="fill" /></div>
      <div className="card-pad">
        <span className="skill-tag">{brief.type}</span>
        <h2>{title || "Your challenge title"}</h2>
        <strong>{companyName}</strong>
        <div className="tag-row">{brief.skills.map(s => <span className="skill-tag" key={s}>{s}</span>)}</div>
        <p className="preview-prose">{brief.objective || "Your challenge objective will appear here."}</p>
        <div className="preview-details">
          <span><Calendar size={17} /> {deadline ? new Date(deadline).toLocaleDateString() : "Select a deadline"}</span>
          <span>{brief.location} · {brief.experience}</span>
        </div>
        {brief.rewards.length > 0 && (
          <div className="reward-preview">
            {brief.rewards.map(r => (
              <div key={r.rank}>
                <Trophy size={20} />
                <strong>{r.label || "Rank " + r.rank}</strong>
                {r.amount !== undefined && <span>{r.currency} {r.amount.toLocaleString()}</span>}
              </div>
            ))}
          </div>
        )}
        <h3>Deliverables</h3>
        <p className="preview-prose">{brief.deliverables || "Specify the work participants should submit."}</p>
      </div>
    </article>
  );
}

export function ChallengeList() {
  const { data } = useWorkspace();
  const [tab, setTab] = useState<"ALL" | "DRAFT" | "UPCOMING" | "LIVE" | "JUDGING" | "RESULTS">("ALL");
  const [items, setItems] = useState<ChallengeDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const result = useResource<PageResult<ChallengeDto>>("/companies/" + data.company!.id + "/challenges?limit=50");

  useEffect(() => {
    setItems(result.data?.data ?? []);
    setCursor(result.data?.meta.nextCursor ?? null);
  }, [result.data]);

  async function more() {
    setBusy(true);
    try {
      const r = await apiClient("/companies/" + data.company!.id + "/challenges?limit=50&cursor=" + cursor);
      setItems(old => [...old, ...r.data]);
      setCursor(r.meta.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load challenges.");
    } finally {
      setBusy(false);
    }
  }

  const filtered = items.filter(c => {
    if (tab === "ALL") return true;
    return getChallengeStage(c) === tab;
  });

  const tabCounts = {
    ALL: items.length,
    DRAFT: items.filter(c => getChallengeStage(c) === "DRAFT").length,
    UPCOMING: items.filter(c => getChallengeStage(c) === "UPCOMING").length,
    LIVE: items.filter(c => getChallengeStage(c) === "LIVE").length,
    JUDGING: items.filter(c => getChallengeStage(c) === "JUDGING").length,
    RESULTS: items.filter(c => getChallengeStage(c) === "RESULTS").length,
  };

  return (
    <div className="page-stack">
      <PageBanner title="Company" accent="Challenges" description="Manage your practical assessments, submissions, and winners.">
        {canRecruit(data.company!) && (
          <Link className="btn" href="/company/challenges/new"><Plus size={17} /> Create Challenge</Link>
        )}
      </PageBanner>

      {/* Lifecycle Stage Tabs (T08) */}
      <div className="tab-row" style={{ display: "flex", gap: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 10 }}>
        {(["ALL", "DRAFT", "UPCOMING", "LIVE", "JUDGING", "RESULTS"] as const).map(t => (
          <button
            key={t}
            type="button"
            className={`btn btn-sm ${tab === t ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setTab(t)}
          >
            {t === "ALL" ? "All Challenges" : t.charAt(0) + t.slice(1).toLowerCase()} ({tabCounts[t]})
          </button>
        ))}
      </div>

      <Feedback error message={result.error || error} />
      {result.loading ? (
        <Skeleton />
      ) : filtered.length ? (
        <div className="position-grid">
          {filtered.map(c => {
            const stage = getChallengeStage(c);
            return (
              <Link className="position-card" href={"/company/challenges/" + c.id} key={c.id}>
                <div className="position-head">
                  <span className="icon-box"><Zap size={23} /></span>
                  <div>
                    <h3>{c.title}</h3>
                    {c.visibility === "PRIVATE" && <span className="tiny" style={{ color: "#7c3aed" }}>Private / Invite-only</span>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <StatusBadge value={stage} />
                  {stage === "JUDGING" && <span className="badge badge-warning">Judging Phase</span>}
                </div>
                <p className="subtle">
                  {c._count?.submissions ?? 0} submissions · {c.deadline ? `Deadline: ${new Date(c.deadline).toLocaleDateString()}` : "No deadline"}
                </p>
                <span className="text-link">Manage challenge →</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty
          title={tab === "ALL" ? "Create your first challenge" : `No ${tab.toLowerCase()} challenges`}
          description={tab === "ALL" ? "Invite candidates to demonstrate their skills through a practical task." : "Challenges in this lifecycle stage will appear here."}
          action={tab === "ALL" && canRecruit(data.company!) ? <Link className="btn" href="/company/challenges/new">Create Challenge</Link> : undefined}
        />
      )}
      {cursor && <button className="btn btn-secondary load-more" disabled={busy} onClick={more}>Load more</button>}
    </div>
  );
}

export function ChallengeManagement({ id }: { id: string }) {
  const { data } = useWorkspace();
  const router = useRouter();
  const company = data.company!;
  const editable = canRecruit(company);

  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<SubmissionDto | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [winnerRanks, setWinnerRanks] = useState<Record<string, string>>({});
  const [confirmPublishResults, setConfirmPublishResults] = useState(false);

  // Hire from challenge states (T12)
  const [hireTarget, setHireTarget] = useState<SubmissionDto | null>(null);
  const [selectedJobId, setSelectedJobId] = useState("");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTalent, setInviteTalent] = useState<TalentCandidate[]>([]);
  const [inviteSelected, setInviteSelected] = useState<string[]>([]);
  const [inviteNote, setInviteNote] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);

  const result = useResource<{ data: ChallengeDto }>("/challenges/" + id);
  const submissions = useResource<PageResult<SubmissionDto>>(editable ? "/challenges/" + id + "/submissions?limit=100" : null);

  const [moreSubmissions, setMoreSubmissions] = useState<SubmissionDto[]>([]);
  const [submissionCursor, setSubmissionCursor] = useState<string | null>(null);

  useEffect(() => {
    setMoreSubmissions([]);
    setSubmissionCursor(submissions.data?.meta.nextCursor ?? null);
  }, [submissions.data]);

  const entries = [...(submissions.data?.data ?? []), ...moreSubmissions];
  const challenge = result.data?.data;

  useEffect(() => {
    if (!inviteOpen) return;
    let active = true;
    apiClient("/companies/" + company.id + "/talent?saved=true&limit=100")
      .then((response: PageResult<TalentCandidate>) => {
        if (active) setInviteTalent(response.data);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load saved talent.");
      });
    return () => { active = false; };
  }, [inviteOpen, company.id]);

  useEffect(() => {
    if (submissions.data) {
      setWinnerRanks(Object.fromEntries(submissions.data.data.map(s => [s.id, s.winnerRank?.toString() ?? ""])));
    }
  }, [submissions.data]);

  async function lifecycle(action: string) {
    setBusy(true);
    setError("");
    try {
      await apiClient("/challenges/" + id + "/lifecycle", { method: "POST", body: JSON.stringify({ action }) });
      result.reload();
      setMessage("Challenge updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update challenge.");
    } finally {
      setBusy(false);
    }
  }

  async function saveWinners() {
    setBusy(true);
    setError("");
    try {
      const winners = Object.entries(winnerRanks)
        .filter(([, rank]) => rank)
        .map(([submissionId, rank]) => ({ submissionId, rank: Number(rank) }));
      await apiClient("/challenges/" + id + "/winners", { method: "PUT", body: JSON.stringify({ winners }) });
      submissions.reload();
      setMessage("Winner rankings saved as draft.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save winners.");
    } finally {
      setBusy(false);
    }
  }

  // T11: Publish results officially (declares winners, awards badges, notifies builders)
  async function publishResults() {
    setBusy(true);
    setError("");
    try {
      // 1. Ensure rankings are persisted
      const winners = Object.entries(winnerRanks)
        .filter(([, rank]) => rank)
        .map(([submissionId, rank]) => ({ submissionId, rank: Number(rank) }));
      await apiClient("/challenges/" + id + "/winners", { method: "PUT", body: JSON.stringify({ winners }) });

      // 2. Publish results; badges and notifications are awarded on announce.
      await apiClient("/challenges/" + id + "/lifecycle", { method: "POST", body: JSON.stringify({ action: "announce" }) });

      setConfirmPublishResults(false);
      result.reload();
      submissions.reload();
      setMessage("Results published! Winner badges awarded and all participants notified.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish results.");
    } finally {
      setBusy(false);
    }
  }

  // T12: Save candidate to Saved Talent
  async function saveToTalent(builderId: string, builderName: string) {
    setBusy(true);
    try {
      await apiClient("/companies/" + company.id + "/saved-talent/" + builderId, {
        method: "PUT",
        body: JSON.stringify({ sourceTag: challenge?.title, sourceChallengeId: challenge?.id }),
      });
      setMessage(`${builderName} saved to talent directory.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save candidate to talent.");
    } finally {
      setBusy(false);
    }
  }

  // T12: Invite candidate to job
  async function inviteToJob(e: React.FormEvent) {
    e.preventDefault();
    if (!hireTarget || !selectedJobId) return;
    setBusy(true);
    setError("");
    try {
      await apiClient(`/opportunities/${selectedJobId}/invite`, {
        method: "POST",
        body: JSON.stringify({ builderId: hireTarget.builder.id, message: `We were impressed by your submission to ${challenge?.title}. We'd love for you to consider this opportunity.` }),
      });

      setMessage(`Invitation sent to ${hireTarget.builder.displayName}!`);
      setHireTarget(null);
      setSelectedJobId("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send job invite.");
    } finally {
      setBusy(false);
    }
  }

  async function sendChallengeInvites() {
    if (!inviteSelected.length) return;
    setInviteBusy(true);
    setError("");
    try {
      await apiClient("/challenges/" + id + "/invites", {
        method: "POST",
        body: JSON.stringify({ builderIds: inviteSelected, message: inviteNote.trim() || undefined }),
      });
      setMessage(`${inviteSelected.length} invitation${inviteSelected.length === 1 ? "" : "s"} sent.`);
      setInviteSelected([]);
      setInviteNote("");
      setInviteOpen(false);
      result.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send challenge invitations.");
    } finally {
      setInviteBusy(false);
    }
  }

  if (result.loading) return <Skeleton />;
  if (!challenge) return <Empty title="Challenge unavailable" description={result.error || "This challenge could not be found."} />;
  if (editing) return <ChallengeEditor initial={challenge} onSaved={() => { setEditing(false); result.reload(); }} />;

  const stage = getChallengeStage(challenge);

  return (
    <div className="page-stack">
      <PageBanner title="Manage" accent="Challenge" description={challenge.title}>
        <Link href="/company/challenges" className="btn btn-secondary btn-sm">All challenges</Link>
      </PageBanner>

      <Feedback error message={error || submissions.error} />
      <Feedback message={message} />

      {challenge.resultsDueAt && !["RESULTS_ANNOUNCED", "COMPLETED", "ARCHIVED"].includes(challenge.status) && (
        <div className="card card-pad" style={{ background: challenge.resultsDelayed ? "#fef2f2" : "#f8fafc", border: `1px solid ${challenge.resultsDelayed ? "#fecaca" : "#e2e8f0"}` }}>
          <strong>{challenge.resultsDelayed ? "Results are overdue" : "Results due"}: {new Date(challenge.resultsDueAt).toLocaleDateString()}</strong>
          <p className="tiny" style={{ margin: "4px 0 0" }}>Rank the winners, then announce results when ready. Participants are notified on announcement.</p>
        </div>
      )}

      {/* Challenge Control Bar */}
      <div className="actions" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <StatusBadge value={stage} />
          {challenge.visibility === "PRIVATE" && <span className="badge" style={{ background: "#ede9fe", color: "#6d28d9" }}>Private Challenge</span>}
          <span className="tiny">{challenge._count?.participants ?? 0} joined · {challenge._count?.interests ?? 0} interested · {challenge._count?.submissions ?? 0} submissions</span>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {editable && !["DRAFT", "RESULTS_ANNOUNCED", "COMPLETED", "ARCHIVED"].includes(challenge.status) && (
            <button className="btn btn-secondary" disabled={busy} onClick={() => setInviteOpen(true)}>Invite talent</button>
          )}
          {editable && challenge.status === "DRAFT" && (
            <>
              <button className="btn btn-secondary" onClick={() => setEditing(true)}>Edit brief</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => lifecycle("publish")}>Publish Challenge</button>
            </>
          )}

          {editable && challenge.status === "UPCOMING" && (
            <button className="btn btn-primary" disabled={busy} onClick={() => lifecycle("start")}>
              Start Challenge
            </button>
          )}

          {editable && challenge.status === "LIVE" && (
            <button className="btn btn-secondary" disabled={busy} onClick={() => lifecycle("close")}>
              Close Submissions
            </button>
          )}

          {editable && challenge.status === "SUBMISSIONS_CLOSED" && (
            <button className="btn btn-secondary" disabled={busy} onClick={() => lifecycle("judge")}>
              Start Judging
            </button>
          )}

          {editable && ["SUBMISSIONS_CLOSED", "JUDGING"].includes(challenge.status) && (
            <>
              <button className="btn btn-secondary" disabled={busy} onClick={saveWinners}>
                Save Draft Rankings
              </button>
              <button className="btn btn-primary" disabled={busy} onClick={() => setConfirmPublishResults(true)}>
                <Trophy size={16} /> Publish Results
              </button>
            </>
          )}

          {editable && challenge.status === "RESULTS_ANNOUNCED" && (
            <button className="btn btn-secondary" disabled={busy} onClick={() => lifecycle("complete")}>
              Mark Completed
            </button>
          )}

          {editable && ["RESULTS_ANNOUNCED", "COMPLETED"].includes(challenge.status) && (
            <button className="btn btn-secondary" disabled={busy} onClick={() => lifecycle("archive")}>
              Archive Challenge
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Publishing Results (T11) */}
      {confirmPublishResults && (
        <div className="card card-pad" style={{ background: "#fffbeb", border: "2px solid #f59e0b", borderRadius: 12, margin: "16px 0" }}>
          <h3 style={{ color: "#92400e", margin: "0 0 8px", fontSize: 18 }}>Publish Challenge Results?</h3>
          <p style={{ margin: "0 0 16px", color: "#78350f", fontSize: 14 }}>
            Publishing results will officially announce the winners, attach public Winner & Finalist badges to the top builders&apos; profiles, and notify all participants of the outcome.
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-primary" disabled={busy} onClick={publishResults}>
              {busy ? "Publishing…" : "Yes, Publish Official Results"}
            </button>
            <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirmPublishResults(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="detail-grid">
        <Panel
          title={`Submissions (${entries.length})`}
          description={stage === "JUDGING" ? "Review submissions, assign winner ranks, or reach out to hire talented builders." : "Review participant proofs and deliverable artifacts."}
        >
          {submissions.loading ? (
            <Skeleton />
          ) : entries.length ? (
            <>
              <div className="submission-list">
                {entries.map(s => (
                  <div className="submission-row" key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ flex: 1 }}>
                      <strong>{s.builder.displayName}</strong>
                      <p className="tiny" style={{ margin: "2px 0 0" }}>{s.snapshot.title}</p>
                      {s.winnerRank && <span className="skill-tag" style={{ background: "#ecfdf5", color: "#059669", fontWeight: 700, marginTop: 4, display: "inline-block" }}>Winner · Rank {s.winnerRank}</span>}
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => { setSelected(s); setReviewNote(s.reviewNote ?? ""); }}>
                        Review Work
                      </button>

                      {/* Rank assignment input */}
                      {editable && ["SUBMISSIONS_CLOSED", "JUDGING"].includes(challenge.status) && (
                        <input
                          aria-label={"Winner rank for " + s.builder.displayName}
                          className="input winner-rank"
                          type="number"
                          min={1}
                          max={20}
                          style={{ width: 75 }}
                          placeholder="Rank"
                          value={winnerRanks[s.id] ?? ""}
                          onChange={e => setWinnerRanks(old => ({ ...old, [s.id]: e.target.value }))}
                        />
                      )}

                      {/* Hire Action Menu Trigger (T12) */}
                      {editable && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Hire or contact builder"
                          onClick={() => setHireTarget(s)}
                        >
                          <Briefcase size={14} /> Hire
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {editable && ["SUBMISSIONS_CLOSED", "JUDGING"].includes(challenge.status) && (
                <div style={{ marginTop: 16 }}>
                  <button className="btn btn-secondary" disabled={busy} onClick={saveWinners}>
                    Save Winner Rankings
                  </button>
                </div>
              )}

              {submissionCursor && (
                <button
                  className="btn btn-secondary"
                  onClick={async () => {
                    try {
                      const r = await apiClient("/challenges/" + id + "/submissions?limit=100&cursor=" + submissionCursor);
                      setMoreSubmissions(old => [...old, ...r.data]);
                      setSubmissionCursor(r.meta.nextCursor);
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Could not load submissions.");
                    }
                  }}
                >
                  Load more submissions
                </button>
              )}
            </>
          ) : (
            <Empty title="No submissions yet" description="Participant submissions will appear here once builders submit to this challenge." />
          )}
        </Panel>

        <aside>
          <ChallengePreview title={challenge.title} brief={challenge.brief} deadline={challenge.deadline} companyName={data.company!.displayName} />
        </aside>
      </div>

      {/* Review Drawer */}
      {selected && (
        <Drawer title="Review submission" onClose={() => setSelected(null)}>
          <div className="form-stack">
            <h2>{selected.snapshot.title}</h2>
            <p className="subtle">Submitted by <strong>{selected.builder.displayName}</strong></p>
            <p className="preview-prose">{selected.snapshot.description}</p>
            {selected.note && (
              <div>
                <strong>Candidate Note:</strong>
                <p className="preview-prose">{selected.note}</p>
              </div>
            )}
            <div>
              <strong>Submitted Deliverables:</strong>
              {selected.snapshot.files.map(f => (
                <SubmissionFile key={f.id} file={f} />
              ))}
            </div>

            {/* Quick Hire Actions inside Drawer (T12) */}
            <div style={{ background: "#f8fafc", padding: "16px", borderRadius: 10, margin: "14px 0" }}>
              <strong style={{ fontSize: 14 }}>Hire from this challenge:</strong>
              <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => router.push(`/company/messages?builderId=${selected.builder.id}`)}
                >
                  <MessageSquare size={14} /> Message Builder
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setHireTarget(selected);
                  }}
                >
                  <Briefcase size={14} /> Invite to Job
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => saveToTalent(selected.builder.id, selected.builder.displayName)}
                >
                  <Bookmark size={14} /> Save to Talent
                </button>
              </div>
            </div>

            {editable && (
              <>
                <InputField label="Internal review notes" value={reviewNote} onChange={setReviewNote} multiline maxLength={4000} />
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiClient("/challenges/" + id + "/submissions/" + selected.id, {
                        method: "PATCH",
                        body: JSON.stringify({ reviewNote })
                      });
                      setSelected(null);
                      submissions.reload();
                      setMessage("Review notes saved.");
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Could not save review.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Save review
                </button>
              </>
            )}
          </div>
        </Drawer>
      )}

      {/* Hire Target Modal / Drawer (T12: Hire from Challenge C8) */}
      {hireTarget && (
        <Drawer title={`Hire ${hireTarget.builder.displayName}`} onClose={() => setHireTarget(null)}>
          <div className="form-stack">
            <p className="subtle">
              Reach out to <strong>{hireTarget.builder.displayName}</strong> regarding their work on <em>{challenge.title}</em>.
            </p>

            <div style={{ display: "grid", gap: 14 }}>
              <div style={{ padding: 14, border: "1px solid #e2e8f0", borderRadius: 10 }}>
                <strong>Direct Conversation</strong>
                <p style={{ margin: "4px 0 10px", fontSize: 13, color: "#64748b" }}>
                  Start a direct chat about potential roles, contract work, or internship opportunities.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => router.push(`/company/messages?builderId=${hireTarget.builder.id}`)}
                >
                  <MessageSquare size={14} /> Open Messages
                </button>
              </div>

              <div style={{ padding: 14, border: "1px solid #e2e8f0", borderRadius: 10 }}>
                <strong>Save to Talent Directory</strong>
                <p style={{ margin: "4px 0 10px", fontSize: 13, color: "#64748b" }}>
                  Bookmark this profile in your company talent pool tagged with this challenge.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => saveToTalent(hireTarget.builder.id, hireTarget.builder.displayName)}
                >
                  <Bookmark size={14} /> Save Candidate
                </button>
              </div>

              <form onSubmit={inviteToJob} style={{ padding: 14, border: "1px solid #e2e8f0", borderRadius: 10 }}>
                <strong>Invite to an Open Role</strong>
                <p style={{ margin: "4px 0 10px", fontSize: 13, color: "#64748b" }}>
                  Fast-track this builder into your active hiring pipeline for an open job.
                </p>
                <div style={{ marginBottom: 12 }}>
                  <select
                    className="input"
                    value={selectedJobId}
                    onChange={e => setSelectedJobId(e.target.value)}
                    required
                  >
                    <option value="">Select an open job…</option>
                    {data.opportunities.filter(o => o.status === "PUBLISHED").map(o => (
                      <option key={o.id} value={o.id}>
                        {o.title} ({o.type})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!selectedJobId || busy}
                >
                  <Send size={14} /> Send Job Invitation
                </button>
              </form>
            </div>
          </div>
        </Drawer>
      )}

      {inviteOpen && (
        <Drawer title="Invite saved talent" onClose={() => setInviteOpen(false)}>
          <div className="form-stack">
            <p className="subtle">Invite builders from your saved talent pool to this challenge. Private challenges are only visible to invited builders.</p>
            {inviteTalent.filter(candidate => !candidate.unavailable).length ? (
              <div style={{ display: "grid", gap: 8, maxHeight: 320, overflowY: "auto" }}>
                {inviteTalent.filter(candidate => !candidate.unavailable).map(candidate => (
                  <label key={candidate.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 10, border: "1px solid #e2e8f0", borderRadius: 8 }}>
                    <input
                      type="checkbox"
                      checked={inviteSelected.includes(candidate.id)}
                      onChange={() => setInviteSelected(old => old.includes(candidate.id) ? old.filter(value => value !== candidate.id) : [...old, candidate.id])}
                    />
                    <span>
                      <strong>{candidate.name}</strong>
                      <span className="tiny" style={{ display: "block" }}>{candidate.headline ?? "Proof builder"}{candidate.skills.length ? ` · ${candidate.skills.slice(0, 3).map(skill => skill.name).join(", ")}` : ""}</span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <Empty title="No saved talent" description="Save candidates from Find Talent to invite them to private challenges." />
            )}
            <InputField label="Invitation message (optional)" value={inviteNote} onChange={setInviteNote} multiline maxLength={1000} />
            <div className="actions">
              <button type="button" className="btn btn-secondary" onClick={() => setInviteOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={!inviteSelected.length || inviteBusy} onClick={sendChallengeInvites}>
                {inviteBusy ? "Sending." : `Invite ${inviteSelected.length || ""}`}
              </button>
            </div>
          </div>
        </Drawer>
      )}
    </div>
  );
}

function SubmissionFile({ file }: { file: SubmissionDto["snapshot"]["files"][number] }) {
  const [error, setError] = useState("");
  const [url, setUrl] = useState(file.objectId ? null : file.url);
  return (
    <div style={{ margin: "4px 0" }}>
      {url ? (
        <a className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer">
          {file.label ?? "Open evidence file"} ↗
        </a>
      ) : (
        <button
          className="btn btn-secondary btn-sm"
          onClick={async () => {
            try {
              const result = await apiClient("/files/" + file.objectId + "/url");
              setUrl(result.data.url);
            } catch (e) {
              setError(e instanceof Error ? e.message : "File is unavailable.");
            }
          }}
        >
          Get evidence link
        </button>
      )}
      <Feedback error message={error} />
    </div>
  );
}
