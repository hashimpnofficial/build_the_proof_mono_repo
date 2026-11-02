"use client";
import { useCollection, LiveDashboard,LiveProofs,LiveOpportunities,LiveApplications,LiveApplication,LiveBookmarks,LiveNotifications } from "./live-pages";
import { ConversationWorkspace } from "./conversation-workspace";
import { LiveChallenges } from "./live-challenges";
import { BuilderOnboarding } from "./onboarding-page";
import Link from "next/link";
import { useEffect, useRef, useState, Fragment } from "react";
import {
  Send,
  UploadCloud,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import {
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from "@/components/common";
import {
  addEvidenceLink,
  applyToOpportunity,
  archiveProof,
  deleteProof,
  emptyAppData,
  getProof,
  getPublicOpportunity,
  removeEvidence,
  restoreProof,
  submitProofForReview,
  updateProof,
  updateUserProfile,
  uploadProofFile,
  uploadResume,
  useAppData,
  useAuthProfile,
  } from "@/lib/data";
import type {
  ProofDto,
  PublicOpportunityDto,
  User,
} from "@/types";
import {
  DataProfileProps,
  EmptyInline,
  Field,
  FileRow,
  Panel,
  Textarea,
  TimelineItem,
  Unknown,
} from "./shared";
import { LoginForm } from "@/components/auth/login-form";
import { publicAppHref } from "@/lib/role-apps";
import { WrongWorkspace } from "@/components/auth/auth-guard";
import { formatEnumLabel } from "@/lib/utils";
import { ProofEditor } from "./proof-editor";
import { BlockEditor, type Block } from "./block-editor";

export function PortalPage({ segments }: { segments: string[] }) {
  const authProfile = useAuthProfile();
  const appData = useAppData(authProfile.profile?.id ?? null);
  const page = segments[0] || "dashboard";
  if (authProfile.loading)
    return <LoadingSkeleton />;
  if(authProfile.error)return <div><EmptyState title="Could not load your account" description={authProfile.error}/><button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button></div>;
  if (!authProfile.profile) return <LoginForm />;
  if (authProfile.profile.role !== "user")
    return (
      <WrongWorkspace
        role={authProfile.profile.role || "unknown"}
        expected="user"
      />
    );
  if (!authProfile.hasBuilderProfile || page === "onboarding") {
    return <BuilderOnboarding profile={authProfile.profile} data={appData.data} onComplete={() => window.location.assign("/user/dashboard")} />;
  }
  const profile = authProfile.profile;
  if (appData.loading)
    return (
      <EmptyState
        title="Loading your workspace"
        description="Fetching the latest data."
      />
    );
  if (appData.error)
    return (
      <EmptyState
        title="Couldn't load your workspace"
        description={appData.error}
        action={<button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button>}
      />
    );
  const data = appData.data || emptyAppData;

  if (page === "dashboard") return <LiveDashboard data={data} profile={profile} />;
  if (page === "proofs" && segments[1] === "new")
    return <ProofForm data={data} profile={profile} />;
  if (page === "proofs" && segments.length === 1)
    return <LiveProofs />;
  if (page === "proofs" && segments[1])
    return <OwnerProofPage id={segments[1]} data={data} profile={profile} />;
  if (page === "opportunities" && segments.length === 1)
    return <LiveOpportunities />;
  if (page === "opportunities" && segments[1] && segments[2])
    return (
      <OpportunityDetail
        companySlug={segments[1]}
        slug={segments[2]}
        data={data}
      />
    );
  if (page === "challenges")
    return <LiveChallenges challengeId={segments[1]} />;
  if (page === "messages") return <ConversationWorkspace userId={profile.id} profileBase="/user/messages" />;
  if (page === "notifications") return <LiveNotifications />;
  if (page === "applications" && segments[1]) return <LiveApplication id={segments[1]} />;
  if (page === "applications") return <LiveApplications />;
  if (page === "bookmarks") return <LiveBookmarks />;
  if (page === "settings") return <SettingsPage profile={profile} />;
  return <Unknown />;
}


function ProofForm({ data }: DataProfileProps) { return <ProofEditor data={data}/>; }

function OwnerProofPage({ id, data }: { id: string } & DataProfileProps) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingLink, setPendingLink] = useState("");
  const [editing, setEditing] = useState(false);
  const [proof, setProof] = useState<ProofDto | undefined>(
    data.proofs.find((item) => item.id === id)
  );
  const [contentBlocks, setContentBlocks] = useState<Block[]>(
    proof?.contentBlocks || []
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { getProof(id).then(p => {setProof(p);setContentBlocks(p.contentBlocks ?? []);}).catch(e => setMessage(e.message)); }, [id]);
  if (!proof) return <p role={message ? "alert" : "status"}>{message || "Loading proof?"}</p>;
  if (editing) return <ProofEditor data={data} initial={proof}/>;
  const editable = ["DRAFT","PUBLISHED","FEATURED"].includes(proof.status);
  const canFeature = proof.status === "PUBLISHED";
  const canArchive =
    proof.status === "PUBLISHED" ||
    proof.status === "FEATURED" ||
    proof.status === "DRAFT";
  const canRestore = proof.status === "ARCHIVED";

  async function submit() {
    setBusy(true);
    setMessage("");
    try {
      const updated = await submitProofForReview(proof!.id);
      setProof(updated);
      setMessage("Proof published.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not publish this proof."
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveEdits(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData(event.currentTarget);
      const normalizedBlocks = contentBlocks.filter(block => block.type !== "video" || Boolean(block.url)).map(block => {
        if (block.type === "image") return { id: block.id, type: block.type, objectId: block.objectId, ...(block.caption ? { caption: block.caption } : {}) };
        if (block.type === "video") return { id: block.id, type: block.type, url: block.url ?? "", ...(block.caption ? { caption: block.caption } : {}) };
        return { id: block.id, type: block.type, value: block.value ?? "" };
      });
      const updated = await updateProof(proof!.id, {
        title: String(form.get("title")),
        summary: String(form.get("summary")),
        description: String(form.get("description")),
        contentBlocks: normalizedBlocks,
      });
      setProof(updated);
      setEditing(false);
      setMessage("Changes saved.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save your changes."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !proof) return;
    setBusy(true);
    setMessage("");
    try {
      await uploadProofFile(proof.id, file);
      setProof(await getProof(proof.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleAddLink() {
    if (!pendingLink.trim() || !proof) return;
    setBusy(true);
    setMessage("");
    try {
      await addEvidenceLink(proof.id, pendingLink.trim());
      setProof(await getProof(proof.id));
      setPendingLink("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not add that link."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveEvidence(fileId: string) {
    if (!proof) return;
    setBusy(true);
    try {
      await removeEvidence(proof.id, fileId);
      setProof(await getProof(proof.id));
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not remove that item."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!proof) return;
    setBusy(true);
    try {
      await deleteProof(proof.id);
      window.location.assign("/user/proofs");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not delete this proof."
      );
      setBusy(false);
    }
  }

  async function handleFeatureAction(action: "archive" | "restore") {
    setBusy(true);
    try {
      const proofId = proof!.id;
      if (action === "archive") await archiveProof(proofId);
      else await restoreProof(proofId);
      // Transition responses contain the updated record without its evidence
      // and skill relations. Reload the owner detail before rendering it.
      setProof(await getProof(proofId));
      setMessage(action === "archive" ? "Proof archived." : "Proof restored.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Proof"
        title={proof.title}
        description="Private owner view with evidence, status, and actions."
        actions={
          <>
            {(proof.status === "PUBLISHED" || proof.status === "FEATURED") && proof.visibility !== "PRIVATE" && (
              <Link className="btn" href={publicAppHref(`/proofs/${proof.slug}`)}>
                Public page
              </Link>
            )}
            {editable && !editing && (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            )}
            {proof.status === "DRAFT" && (
              <button className="btn" disabled={busy} onClick={submit}>
                <Send size={16} /> {busy ? "Publishing…" : "Publish proof"}
              </button>
            )}
            {editable && (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={handleDelete}
              >
                Delete
              </button>
            )}
            {canFeature && (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => handleFeatureAction("archive")}
              >
                Archive
              </button>
            )}
            {canArchive && !canFeature && (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => handleFeatureAction("archive")}
              >
                Archive
              </button>
            )}
            {canRestore && (
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => handleFeatureAction("restore")}
              >
                Restore
              </button>
            )}
          </>
        }
      />
      <div className="detail-grid">
        <div className="stack">
          <Panel
            title="Proof overview"
            action={
              editable &&
              editing && (
                <button
                  type="button"
                  className="tiny strong"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </button>
              )
            }
          >
            {editing ? (
              <form className="form-grid" onSubmit={saveEdits}>
                <Field name="title" label="Title" value={proof.title} />
                <Textarea
                  name="summary"
                  label="Summary"
                  placeholder="One or two sentences a recruiter can scan."
                  defaultValue={proof.summary}
                />
                <Textarea
                  name="description"
                  label="Description"
                  placeholder="The full story."
                  defaultValue={proof.description}
                />
                <div className="field-full">
                  <label>Proof Content</label>
                  <BlockEditor proofId={proof.id} blocks={contentBlocks} onChange={setContentBlocks} />
                </div>
                <div className="field-full actions">
                  <button className="btn" type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="subtle">{proof.summary}</p>
                <p className="subtle">{proof.description}</p>
                <div className="proof-blocks stack" style={{ marginTop: 24, marginBottom: 24 }}>
                  {proof.contentBlocks?.map((block: Block) => (
                    <div key={block.id} className="proof-block">
                      {block.type === "heading" && <h3>{block.value}</h3>}
                      {block.type === "text" && <p style={{ whiteSpace: "pre-wrap" }}>{block.value}</p>}
                      {block.type === "image" && (
                        <figure style={{ margin: 0, marginTop: 16, marginBottom: 16 }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={block.url} alt={block.caption || "Image"} style={{ maxWidth: "100%", borderRadius: "var(--radius)" }} />
                          {block.caption && <figcaption className="tiny subtle" style={{ marginTop: 8, textAlign: "center" }}>{block.caption}</figcaption>}
                        </figure>
                      )}
                      {block.type === "video" && block.url && (
                        <a className="btn btn-secondary" href={block.url} target="_blank" rel="noreferrer">
                          {block.caption || "Open video"}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
                <div className="tag-row">
                  {proof.skills.map((skill) => (
                    <span className="tag" key={skill.id}>
                      {skill.name}
                    </span>
                  ))}
                </div>
              </>
            )}
          </Panel>
          <Panel title="Evidence">
            {proof.files.map((file) => (
              <FileRow
                key={file.id}
                name={file.label || (file.kind === "LINK" ? file.url! : "Uploaded file")}
                meta={file.kind}
                href={file.url ?? undefined}
              />
            ))}
            <EmptyInline items={proof.files} text="No evidence attached yet." />
            {editable && (
              <div className="field-full" style={{ marginTop: 14 }}>
                <label
                  className="btn btn-secondary"
                  style={{ cursor: "pointer" }}
                >
                  <UploadCloud size={16} /> Upload file
                  <input
                    ref={fileInputRef}
                    type="file"
                    hidden
                    onChange={handleFile}
                  />
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <input
                    className="input"
                    placeholder="https://example.com/case-study"
                    value={pendingLink}
                    onChange={(event) => setPendingLink(event.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleAddLink}
                    disabled={busy}
                  >
                    Add link
                  </button>
                </div>
                {proof.files.length > 0 && (
                  <div className="list" style={{ marginTop: 10 }}>
                    {proof.files.map((f) => (
                      <div key={f.id} className="list-row">
                        <span className="tiny">{f.label || f.url || "File"}</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleRemoveEvidence(f.id)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Panel>
        </div>
        <aside>
          <Panel title="Current status">
            <StatusBadge value={proof.status} />
            {message && (
              <p className="badge badge-success" style={{ marginTop: 12 }}>
                {message}
              </p>
            )}
            <div className="timeline" style={{ marginTop: 20 }}>
              <TimelineItem done title="Draft created" text="Work and context added." />
              <TimelineItem
                done={proof.status === "PUBLISHED" || proof.status === "FEATURED"}
                title="Published"
                text="Published by you with your chosen visibility."
              />
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function OpportunityDetail({ companySlug, slug }: { companySlug: string; slug: string } & { data: DataProfileProps["data"] }) {
  const [opportunity, setOpportunity] = useState<PublicOpportunityDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverNote, setCoverNote] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [selectedProofIds, setSelectedProofIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPublicOpportunity(companySlug, slug)
      .then((res) => { if (!cancelled) setOpportunity(res); })
      .catch(() => { if (!cancelled) setOpportunity(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [companySlug, slug]);

  const attachable = useCollection<ProofDto>("/proofs?limit=50");
  const publishedProofs = attachable.items.filter((p) => p.status !== "ARCHIVED");

  function toggleProof(id: string) {
    setSelectedProofIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : prev.length >= 5 ? prev : [...prev, id]
    );
  }

  async function apply() {
    if (!opportunity?.id) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await applyToOpportunity(opportunity.id, {
        coverNote: coverNote || undefined,
        proofIds: selectedProofIds,
        shareConsent,
      });
      setMessage("Your application has been successfully submitted!");
      setSubmittedAppId(res?.id || "submitted");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit your application.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <EmptyState title="Loading opportunity" description="Fetching role details…" />;
  if (!opportunity) return <Unknown />;

  const alreadyApplied = Boolean(opportunity.viewer?.hasApplied) || Boolean(submittedAppId);
  const appStage = opportunity.viewer?.applicationStage || "APPLIED";
  const mappedStage = appStage;

  return (
    <>
      <div style={{ marginBottom: 14 }}>
        <Link href="/user/opportunities" className="btn btn-secondary btn-sm" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          <ArrowLeft size={14} /> Back to all opportunities
        </Link>
      </div>

      <PageHeader
        eyebrow={opportunity.company.displayName}
        title={opportunity.title}
        description={opportunity.description ?? "Review role expectations, compensation, and submit your relevant proof."}
      />

      <div className="detail-grid">
        <div className="stack">
          <Panel title="About the role">
            <div className="tag-row" style={{ marginBottom: 12 }}>
              <span className="tag">{formatEnumLabel(opportunity.type)}</span>
              <span className="tag">{formatEnumLabel(opportunity.workMode)}</span>
              <span className="tag">{formatEnumLabel(opportunity.experienceLevel)}</span>
              {opportunity.location && (
                <span className="tag">{opportunity.location.city}, {opportunity.location.country}</span>
              )}
            </div>

            {opportunity.compensation && (
              <div style={{ padding: "12px 16px", background: "#f8fafc", borderRadius: 8, margin: "14px 0", fontSize: 14 }}>
                <strong>Compensation:</strong> {opportunity.compensation.currency} {opportunity.compensation.min.toLocaleString()} – {opportunity.compensation.max.toLocaleString()} / {formatEnumLabel(opportunity.compensation.period)}
              </div>
            )}

            {opportunity.responsibilities && (
              <>
                <h3 style={{ marginTop: 18, fontSize: 16 }}>Key Responsibilities</h3>
                <p className="subtle" style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{opportunity.responsibilities}</p>
              </>
            )}

            {opportunity.requirements && (
              <>
                <h3 style={{ marginTop: 18, fontSize: 16 }}>Requirements & Qualifications</h3>
                <p className="subtle" style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{opportunity.requirements}</p>
              </>
            )}

            <h3 style={{ marginTop: 18, fontSize: 16 }}>Relevant Skills Expected</h3>
            <div className="tag-row" style={{ marginTop: 8 }}>
              {opportunity.skills.map((s) => (
                <span className="tag" key={s.slug}>{s.name}</span>
              ))}
            </div>
          </Panel>
        </div>

        <aside>
          <Panel title={alreadyApplied ? "Application Submitted" : "Submit Your Application"}>
            {alreadyApplied ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <StatusBadge value={mappedStage} />
                </div>
                <p className="subtle" style={{ fontSize: 13, margin: 0 }}>
                  You have applied to this role. The hiring team is evaluating your portfolio.
                </p>
                <Link href="/user/applications" className="btn btn-secondary btn-sm" style={{ marginTop: 4 }}>
                  Track in Applications →
                </Link>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div className="field field-full">
                  <label htmlFor="application-cover-note">Cover Note / Message to Recruiter</label>
                  <textarea
                    id="application-cover-note"
                    className="textarea"
                    rows={4}
                    placeholder="Introduce yourself, your key strengths, and highlight which proof best showcases your abilities for this role..."
                    value={coverNote}
                    onChange={(event) => setCoverNote(event.target.value)}
                  />
                </div>

                <div className="field field-full">
                  <label>Attach Proofs (up to 5)</label>
                  <p className="subtle" style={{ fontSize: 12, margin: "2px 0 8px" }}>
                    Select the work samples that prove your fitness for this specific position:
                  </p>
                  <div style={{ display: "grid", gap: 8 }}>
                    {publishedProofs.map((p) => {
                      const isSelected = selectedProofIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className={`proof-selectable-card ${isSelected ? "selected" : ""}`}
                          style={{ padding: "10px 12px", cursor: "pointer" }}
                          onClick={() => toggleProof(p.id)}
                        >
                          <div>
                            <strong style={{ fontSize: 13 }}>{p.title}</strong>
                            <p className="subtle" style={{ fontSize: 11, margin: 0 }}>
                              {p.skills.slice(0, 2).map((s) => s.name).join(", ")}
                            </p>
                          </div>
                          {isSelected && <CheckCircle2 size={16} color="#2563eb" />}
                        </div>
                      );
                    })}
                  </div>

                  {!publishedProofs.length && !attachable.loading && (
                    <EmptyInline items={publishedProofs} text="You have no proofs to attach yet. Create a proof first." />
                  )}
                </div>

                {selectedProofIds.length > 0 && (
                  <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, cursor: "pointer", lineHeight: 1.5 }}>
                    <input
                      type="checkbox"
                      checked={shareConsent}
                      onChange={(e) => setShareConsent(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      I consent to share a snapshot of these selected proofs and evidence files with <strong>{opportunity.company.displayName}</strong>, even if set to unlisted or private.
                    </span>
                  </label>
                )}

                {message && <p role="status" className="notice notice-success">{message}</p>}

                <button
                  className="btn btn-primary"
                  disabled={busy || (selectedProofIds.length > 0 && !shareConsent)}
                  onClick={apply}
                >
                  {busy ? "Submitting application…" : "Submit Application"}
                </button>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

function SettingsPage({ profile }: { profile: User }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [allowMessages, setAllowMessages] = useState<boolean>(profile.allowMessages !== false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await updateUserProfile({
        username: String(form.get("username")) || undefined,
        headline: String(form.get("headline")) || undefined,
        bio: String(form.get("bio")) || undefined,
        location: String(form.get("location")) || undefined,
        phone: String(form.get("phone")) || undefined,
        allowMessages,
      });
      setMessage("Profile saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResume(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await uploadResume(file);
      setMessage("Resume uploaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Resume upload failed.");
    }
  }

  return <>
    <PageHeader eyebrow="Profile" title="Your profile and settings" description="This is your public builder profile."/>
    <div className="detail-grid">
      <form className="card card-pad form-grid" onSubmit={handleSubmit}>
        <div className="field field-full"><div className="person"><span className="avatar avatar-lg">{profile.initials}</span><div><strong>{profile.name}</strong><div className="tiny">@{profile.username}</div></div></div></div>
        <Field name="username" label="Username" value={profile.username}/>
        <Field name="location" label="Location" value={profile.location} required={false}/>
        <Field name="phone" label="Phone number" value={profile.phone} required={false}/>
        <div className="field field-full"><label htmlFor="profile-headline">Headline</label><input id="profile-headline" name="headline" className="input" defaultValue={profile.headline}/></div>
        <div className="field field-full"><label htmlFor="profile-bio">About</label><textarea id="profile-bio" name="bio" className="textarea" defaultValue={profile.bio}/></div>
        <div className="field field-full" style={{ padding: "16px 0", borderTop: "1px solid var(--border, #2a2a2a)", borderBottom: "1px solid var(--border, #2a2a2a)", margin: "8px 0" }}>
          <label style={{ display: "flex", gap: 12, alignItems: "flex-start", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={allowMessages}
              onChange={e => setAllowMessages(e.target.checked)}
              style={{ marginTop: 4 }}
            />
            <div>
              <strong>Allow recruiters to message you</strong>
              <p className="subtle" style={{ margin: "4px 0 0", fontSize: 13 }}>
                When enabled, company recruiters can start conversations with you about relevant roles and challenges.
              </p>
            </div>
          </label>
        </div>
        <div className="field field-full">
          <label>Resume</label>
          <label className="btn btn-secondary" style={{ cursor: "pointer" }}><UploadCloud size={16}/> Upload resume<input type="file" accept=".pdf,.doc,.docx" hidden onChange={handleResume}/></label>
        </div>
        {message && <p role="status" className="badge field-full">{message}</p>}
        <div className="field field-full"><button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></div>
      </form>
      <aside><Panel title="Profile readiness"><ProgressBar value={profile.headline && profile.bio ? 80 : 40} label="Profile complete"/></Panel></aside>
    </div>
  </>;
}

