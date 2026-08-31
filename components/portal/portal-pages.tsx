"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, Fragment } from "react";
import {
  Award,
  Briefcase,
  Check,
  Copy,
  MapPin as MapPinIcon,
  FileCheck2,
  Plus,
  Send,
  UploadCloud,
  X,
} from "lucide-react";
import {
  EmptyState,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from "@/components/common";
import {
  addEvidenceLink,
  applyToOpportunity,
  archiveProof,
  createProof,
  deleteProof,
  emptyAppData,
  getProof,
  getPublicOpportunity,
  listPublicOpportunities,
  removeEvidence,
  restoreProof,
  submitProofForReview,
  updateProof,
  updateUserProfile,
  uploadProofFile,
  uploadResume,
  useAppData,
  useAuthProfile,
  withdrawApplication,
  type ProofFormInput,
} from "@/lib/data";
import type {
  BuilderApplicationDto,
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
import { BlockEditor, type Block } from "./block-editor";

export function PortalPage({ segments }: { segments: string[] }) {
  const authProfile = useAuthProfile();
  const appData = useAppData(authProfile.profile?.id ?? null);
  const page = segments[0] || "dashboard";
  if (authProfile.loading)
    return <LoadingSkeleton />;
  if (!authProfile.profile) return <LoginForm />;
  if (authProfile.profile.role !== "user")
    return (
      <WrongWorkspace
        role={authProfile.profile.role || "unknown"}
        expected="user"
      />
    );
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
      />
    );
  const data = appData.data || emptyAppData;

  if (page === "dashboard") return <UserDashboard data={data} profile={profile} />;
  if (page === "proofs" && segments[1] === "new")
    return <ProofForm data={data} profile={profile} />;
  if (page === "proofs" && segments.length === 1)
    return <UserProofs data={data} profile={profile} />;
  if (page === "proofs" && segments[1])
    return <OwnerProofPage id={segments[1]} data={data} profile={profile} />;
  if (page === "opportunities" && segments.length === 1)
    return <OpportunityBrowse />;
  if (page === "opportunities" && segments[1] && segments[2])
    return (
      <OpportunityDetail
        companySlug={segments[1]}
        slug={segments[2]}
        data={data}
      />
    );
  if (page === "applications") return <MyApplications data={data} />;
  if (page === "settings") return <SettingsPage profile={profile} />;
  return <Unknown />;
}

function statusLabel(status: string) {
  return formatEnumLabel(status);
}

function UserDashboard({ data, profile }: DataProfileProps) {
  const proofs = data.proofs;
  const verified = proofs.filter(
    (p) => p.status === "VERIFIED" || p.status === "FEATURED"
  );
  const drafts = proofs.filter(
    (p) => p.status === "DRAFT" || p.status === "REVISION_REQUESTED"
  );
  const applications = data.applications;
  const activeApplications = applications.filter(
    (a) => !a.withdrawnAt && a.stage !== "REJECTED" && a.stage !== "HIRED"
  );
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return (
    <>
      <PageHeader
        eyebrow="Proof Builder"
        title={`${greeting}, ${profile.name.split(" ")[0]}.`}
        description="Your proofs and job applications, backed by verified evidence."
        actions={
          <>
            <Link className="btn" href="/user/proofs/new">
              <Plus size={16} /> Create proof
            </Link>
            <ShareProfileButton username={profile.username} />
          </>
        }
      />
      <div className="stats-grid">
        <MetricCard
          label="Total proofs"
          value={String(proofs.length)}
          detail={`${drafts.length} in draft`}
          icon={FileCheck2}
        />
        <MetricCard
          label="Verified proofs"
          value={String(verified.length)}
          detail="VERIFIED or FEATURED"
          icon={Award}
        />
        <MetricCard
          label="Applications"
          value={String(applications.length)}
          detail={`${activeApplications.length} active`}
          icon={Send}
        />
        <MetricCard
          label="Opportunities"
          value="Browse"
          detail="Find your next role"
          icon={Briefcase}
        />
      </div>
      <div className="dashboard-grid">
        <div className="stack">
          <Panel
            title="Recent proofs"
            action={
              <Link className="tiny strong" href="/user/proofs">
                View all
              </Link>
            }
          >
            <div className="data-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Proof</th>
                    <th>Status</th>
                    <th>Updated</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {proofs.slice(0, 5).map((proof) => (
                    <tr key={proof.id}>
                      <td>
                        <strong>{proof.title}</strong>
                        <div className="tiny">{proof.skillCategory.name}</div>
                      </td>
                      <td>
                        <StatusBadge value={proof.status} />
                      </td>
                      <td>{new Date(proof.updatedAt).toLocaleDateString()}</td>
                      <td>
                        <Link
                          className="btn btn-secondary btn-sm"
                          href={`/user/proofs/${proof.id}`}
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <EmptyInline
              items={proofs}
              text="No proofs yet — create your first one."
            />
          </Panel>
        </div>
        <div className="stack">
          <Panel
            title="Recent applications"
            action={
              <Link className="tiny strong" href="/user/applications">
                View all
              </Link>
            }
          >
            {applications.slice(0, 5).map((app) => (
              <div className="list-row" key={app.id}>
                <div>
                  <strong style={{ fontSize: 13 }}>
                    {app.opportunity.title}
                  </strong>
                  <div className="tiny">{app.opportunity.company.displayName}</div>
                </div>
                <StatusBadge value={app.stage} />
              </div>
            ))}
            <EmptyInline
              items={applications}
              text="No applications yet — browse open opportunities."
            />
          </Panel>
        </div>
      </div>
    </>
  );
}

function UserProofs({ data }: DataProfileProps) {
  const [status, setStatus] = useState("All");
  const statuses = [
    "All",
    "DRAFT",
    "SUBMITTED",
    "UNDER_REVIEW",
    "REVISION_REQUESTED",
    "VERIFIED",
    "FEATURED",
    "REJECTED",
    "ARCHIVED",
  ];
  const mine = data.proofs.filter(
    (proof) => status === "All" || proof.status === status
  );
  return (
    <>
      <PageHeader
        eyebrow="My work"
        title="My proofs"
        description="Manage your proofs and their review status."
        actions={
          <Link className="btn" href="/user/proofs/new">
            <Plus size={16} /> Create proof
          </Link>
        }
      />
      <div className="filters">
        <select
          className="select"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s === "All" ? "All" : statusLabel(s)}
            </option>
          ))}
        </select>
      </div>
      <div className="data-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Proof</th>
              <th>Skill category</th>
              <th>Status</th>
              <th>Updated</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {mine.map((proof) => (
              <tr key={proof.id}>
                <td>
                  <strong>{proof.title}</strong>
                  <div className="tiny">
                    {proof.skills
                      .slice(0, 3)
                      .map((s) => s.name)
                      .join(", ")}
                  </div>
                </td>
                <td>{proof.skillCategory.name}</td>
                <td>
                  <StatusBadge value={proof.status} />
                </td>
                <td>{new Date(proof.updatedAt).toLocaleDateString()}</td>
                <td>
                  <Link
                    className="btn btn-secondary btn-sm"
                    href={`/user/proofs/${proof.id}`}
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <EmptyInline items={mine} text="No proofs match this filter." />
    </>
  );
}

function ProofForm({ data }: DataProfileProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [categoryId, setCategoryId] = useState<string>(
    data.skillCategories[0]?.id ?? ""
  );
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const skillsInCategory = data.skills;
  const [contentBlocks, setContentBlocks] = useState<Block[]>([]);

  function toggleSkill(id: string) {
    setSkillIds((prev) =>
      prev.includes(id)
        ? prev.filter((s) => s !== id)
        : prev.length >= 10
        ? prev
        : [...prev, id]
    );
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formRef.current || !formRef.current.reportValidity()) return;
    if (!categoryId) {
      setMessage("Choose a skill category.");
      return;
    }
    if (skillIds.length === 0) {
      setMessage("Choose at least one skill.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData(formRef.current);
      const firstText = contentBlocks.find((b) => b.type === "text")?.value || "";
      const summary = firstText.substring(0, 150) || "A visual showcase of my recent work and accomplishments.";
      const defaultDescription = "This proof contains visual blocks and evidence that demonstrate my skills and experience. Please review the detailed showcase below for more context and information.";
      const description = firstText.length >= 50 ? firstText : (firstText ? firstText + "\n\n" + defaultDescription : defaultDescription);
      
      const payload: ProofFormInput = {
        title: String(form.get("title")),
        summary,
        description,
        skillCategoryId: categoryId,
        skillIds,
        contentBlocks,
      };
      const proof = await createProof(payload);
      router.push(`/user/proofs/${proof.id}`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save this proof."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div style={{ padding: "0 40px", maxWidth: 1200, margin: "0 auto" }}>
        <PageHeader
          eyebrow="Proof Builder"
          title="Create a new proof"
          description="Build your proof like a Dribbble showcase. Add headings, text, and images to tell the story of your work."
        />
        <form ref={formRef} onSubmit={save} style={{ marginTop: 32 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ background: "white", padding: 32, borderRadius: 16, border: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 24 }}>
              <Field
                name="title"
                label="Project title"
                placeholder="What did you build or improve?"
              />
              <div className="field">
                <label>Skill category</label>
                <select
                  className="select"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  {data.skillCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Skills (up to 10)</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {skillsInCategory.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSkill(s.id)}
                      className={`btn btn-sm ${
                        skillIds.includes(s.id) ? "btn-primary" : "btn-secondary"
                      }`}
                      style={{ fontSize: 13, borderRadius: 8 }}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ background: "white", padding: 32, borderRadius: 16, border: "1px solid var(--line)" }}>
              <h3 style={{ margin: "0 0 24px" }}>Proof Content</h3>
              <BlockEditor blocks={contentBlocks} onChange={setContentBlocks} />
            </div>

            {message && <p className="badge badge-danger">{message}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button className="btn" type="submit" disabled={busy}>
                <Check size={16} /> {busy ? "Saving…" : "Save as draft"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}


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

  if (!proof) return <Unknown />;
  const editable = proof.status === "DRAFT" || proof.status === "REVISION_REQUESTED";
  const canFeature = proof.status === "VERIFIED";
  const canArchive =
    proof.status === "VERIFIED" ||
    proof.status === "FEATURED" ||
    proof.status === "REJECTED";
  const canRestore = proof.status === "ARCHIVED";

  async function submit() {
    setBusy(true);
    setMessage("");
    try {
      const updated = await submitProofForReview(proof!.id);
      setProof(updated);
      setMessage("Sent for review.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not submit this proof."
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
      const updated = await updateProof(proof!.id, {
        title: String(form.get("title")),
        summary: String(form.get("summary")),
        description: String(form.get("description")),
        contentBlocks,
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
      const result =
        action === "archive"
          ? await archiveProof(proof!.id)
          : await restoreProof(proof!.id);
      setProof(result.proof ?? result);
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
            {(proof.status === "VERIFIED" || proof.status === "FEATURED") && (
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
            {editable && (
              <button className="btn" disabled={busy} onClick={submit}>
                <Send size={16} /> {busy ? "Submitting…" : "Submit for review"}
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
                  <BlockEditor blocks={contentBlocks} onChange={setContentBlocks} />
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
                done={proof.status !== "DRAFT"}
                current={
                  proof.status === "SUBMITTED" || proof.status === "UNDER_REVIEW"
                }
                title="Review"
                text="A reviewer checks the evidence and gives feedback."
              />
              <TimelineItem
                done={proof.status === "VERIFIED" || proof.status === "FEATURED"}
                title="Verified"
                text="Public proof issued after approval."
              />
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function OpportunityBrowse() {
  const [items, setItems] = useState<PublicOpportunityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listPublicOpportunities()
      .then((page) => {
        if (!cancelled) setItems(page.data);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Could not load opportunities."
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  if (loading) return <LoadingSkeleton />;
  if (error) return <div className="badge badge-danger">{error}</div>;

  return <>
    <div className="page-header">
      <div>
        <h1>Opportunities</h1>
        <p className="subtle">Find your next role.</p>
      </div>
    </div>
    <div className="grid grid-2">{items.map((opp) => <Link key={opp.id} className="card card-pad card-hover" href={`/opportunities/${opp.slug}`}>
      <div className="program-card-top">
        <h3 style={{ margin: 0 }}>{opp.title}</h3>
      </div>
      <p className="subtle" style={{ margin: "4px 0 0" }}>{opp.company.displayName}</p>
      <div className="tag-row" style={{ marginTop: 10 }}>
        <span className="tag">{formatEnumLabel(opp.type)}</span>
        <span className="tag">{formatEnumLabel(opp.workMode)}</span>
      </div>
      {opp.location && <p className="tiny" style={{ marginTop: 10 }}>{opp.location.city}, {opp.location.country}</p>}
    </Link>)}</div>
    <EmptyInline items={items} text="No open opportunities right now."/>
  </>;
}

function OpportunityDetail({ companySlug, slug, data }: { companySlug: string; slug: string } & { data: DataProfileProps["data"] }) {
  const [opportunity, setOpportunity] = useState<PublicOpportunityDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverNote, setCoverNote] = useState("");
  const [selectedProofIds, setSelectedProofIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getPublicOpportunity(companySlug, slug)
      .then((res) => { if (!cancelled) setOpportunity(res); })
      .catch(() => { if (!cancelled) setOpportunity(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [companySlug, slug]);

  const verifiedProofs = data.proofs.filter((p) => p.status === "VERIFIED" || p.status === "FEATURED");

  function toggleProof(id: string) {
    setSelectedProofIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : prev.length >= 5 ? prev : [...prev, id]));
  }

  async function apply() {
    if (!opportunity?.id) return;
    setBusy(true); setMessage("");
    try {
      await applyToOpportunity(opportunity.id, { coverNote: coverNote || undefined, proofIds: selectedProofIds });
      setMessage("Application submitted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit your application.");
    } finally { setBusy(false); }
  }

  if (loading) return <EmptyState title="Loading opportunity" description="One moment…"/>;
  if (!opportunity) return <Unknown/>;
  const alreadyApplied = Boolean(opportunity.viewer?.hasApplied);

  return <>
    <PageHeader eyebrow={opportunity.company.displayName} title={opportunity.title} description={opportunity.description ?? undefined}/>
    <div className="detail-grid">
      <div className="stack">
        <Panel title="About the role">
          <div className="tag-row"><span className="tag">{formatEnumLabel(opportunity.type)}</span><span className="tag">{formatEnumLabel(opportunity.workMode)}</span><span className="tag">{formatEnumLabel(opportunity.experienceLevel)}</span></div>
          {opportunity.responsibilities && <><h3 style={{ marginTop: 18 }}>Responsibilities</h3><p className="subtle">{opportunity.responsibilities}</p></>}
          {opportunity.requirements && <><h3>Requirements</h3><p className="subtle">{opportunity.requirements}</p></>}
          <div className="tag-row" style={{ marginTop: 14 }}>{opportunity.skills.map((s) => <span className="tag" key={s.slug}>{s.name}</span>)}</div>
        </Panel>
      </div>
      <aside>
        <Panel title={alreadyApplied ? "You've applied" : "Apply"}>
          {alreadyApplied ? <p className="subtle">Stage: {formatEnumLabel(opportunity.viewer!.applicationStage)}</p> : <>
            <div className="field field-full"><label>Cover note</label><textarea className="textarea" value={coverNote} onChange={(event) => setCoverNote(event.target.value)}/></div>
            <div className="field field-full">
              <label>Attach proofs (verified only)</label>
              <div className="tag-row">{verifiedProofs.map((p) => <button type="button" key={p.id} className={`tag ${selectedProofIds.includes(p.id) ? "tag-active" : ""}`} onClick={() => toggleProof(p.id)}>{p.title}</button>)}</div>
              <EmptyInline items={verifiedProofs} text="You have no verified proofs to attach yet."/>
            </div>
            {message && <p className="badge badge-success">{message}</p>}
            <button className="btn" disabled={busy} onClick={apply}>{busy ? "Submitting…" : "Submit application"}</button>
          </>}
        </Panel>
      </aside>
    </div>
  </>;
}

function MyApplications({ data }: { data: DataProfileProps["data"] }) {
  const [applications, setApplications] = useState<BuilderApplicationDto[]>(data.applications);
  const [message, setMessage] = useState("");

  async function handleWithdraw(id: string) {
    try {
      await withdrawApplication(id);
      setApplications((prev) => prev.map((app) => (app.id === id ? { ...app, withdrawnAt: new Date().toISOString() } : app)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not withdraw this application.");
    }
  }

  return <>
    <PageHeader eyebrow="Pipeline" title="My applications" description="Track every opportunity you've applied to." actions={<Link className="btn" href="/user/opportunities">Browse opportunities</Link>}/>
    {message && <p className="badge badge-danger">{message}</p>}
    <div className="data-wrap">
      <table className="data-table">
        <thead><tr><th>Opportunity</th><th>Company</th><th>Stage</th><th>Applied</th><th></th></tr></thead>
        <tbody>{applications.map((app) => (
          <Fragment key={app.id}>
            <tr>
              <td><strong>{app.opportunity.title}</strong></td>
              <td>{app.opportunity.company.displayName}</td>
              <td><StatusBadge value={app.withdrawnAt ? "WITHDRAWN" : app.stage}/></td>
              <td>{new Date(app.createdAt).toLocaleDateString()}</td>
              <td>{!app.withdrawnAt && app.stage !== "HIRED" && app.stage !== "REJECTED" && <button className="btn btn-secondary btn-sm" onClick={() => handleWithdraw(app.id)}><X size={14}/> Withdraw</button>}</td>
            </tr>
            {app.interviews && app.interviews.length > 0 && (
              <tr>
                <td colSpan={5} style={{ padding: '12px 16px', backgroundColor: 'var(--panel-bg)', borderLeft: '4px solid var(--accent-1)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <strong style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>SCHEDULED INTERVIEWS</strong>
                    {app.interviews.map(inv => (
                      <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--border)', borderRadius: 8, backgroundColor: 'var(--page-bg)' }}>
                        <div>
                          <strong>{inv.type}</strong> • {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(inv.scheduledAt))} <span className="subtle">({inv.durationMinutes}m)</span>
                          {inv.location && <div style={{ marginTop: 4, color: 'var(--text-muted)', fontSize: '0.9em' }}><MapPinIcon size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }}/>{inv.location}</div>}
                        </div>
                        <StatusBadge value={inv.status} />
                      </div>
                    ))}
                  </div>
                </td>
              </tr>
            )}
          </Fragment>
        ))}</tbody>
      </table>
    </div>
    <EmptyInline items={applications} text="You haven't applied to anything yet."/>
  </>;
}

function SettingsPage({ profile }: { profile: User }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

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
        <div className="field field-full"><label>Headline</label><input name="headline" className="input" defaultValue={profile.headline}/></div>
        <div className="field field-full"><label>About</label><textarea name="bio" className="textarea" defaultValue={profile.bio}/></div>
        <div className="field field-full">
          <label>Resume</label>
          <label className="btn btn-secondary" style={{ cursor: "pointer" }}><UploadCloud size={16}/> Upload resume<input type="file" accept=".pdf,.doc,.docx" hidden onChange={handleResume}/></label>
        </div>
        {message && <p className="badge badge-success field-full">{message}</p>}
        <div className="field field-full"><button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></div>
      </form>
      <aside><Panel title="Profile readiness"><ProgressBar value={profile.headline && profile.bio ? 80 : 40} label="Profile complete"/></Panel></aside>
    </div>
  </>;
}

function ShareProfileButton({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard?.writeText(publicAppHref(`/builders/${username}`));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return <button type="button" className="btn btn-secondary" onClick={copy}><Copy size={16}/> {copied ? "Link copied" : "Share profile"}</button>;
}
