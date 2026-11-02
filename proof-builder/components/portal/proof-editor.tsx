"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  BookOpen,
  Wrench,
  Paperclip,
  Eye,
  CheckCircle2,
  Circle,
  ArrowRight,
  ArrowLeft,
  Save,
  Send,
  UploadCloud,
  ExternalLink,
  Trash2,
  Trophy
} from "lucide-react";
import {
  createProof,
  updateProof,
  getProof,
  uploadProofFile,
  addEvidenceLink,
  removeEvidence,
  submitProofForReview,
  type AppData,
  type ProofFormInput
} from "@/lib/data";
import type { ProofDto } from "@/types";
import { BlockEditor, type Block } from "./block-editor";
import { PageHeader } from "@/components/common";

type EditorStep = 1 | 2 | 3 | 4 | 5;

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function ProofEditor({ data, initial }: { data: AppData; initial?: ProofDto }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read possible challenge attribution from URL params
  const challengeIdFromUrl = searchParams.get("challengeId");
  const challengeTitleFromUrl = searchParams.get("challengeTitle");
  const challengeCompanyFromUrl = searchParams.get("challengeCompany");

  const [currentStep, setCurrentStep] = useState<EditorStep>(1);
  const [proof, setProof] = useState<ProofDto | undefined>(initial);

  const [values, setValues] = useState<ProofFormInput>(() => ({
    title: initial?.title ?? "",
    summary: initial?.summary ?? "",
    description: initial?.description ?? "",
    skillCategoryId: initial?.skillCategory?.id ?? data.skillCategories[0]?.id ?? null,
    skillIds: initial?.skills.map(s => s.id) ?? [],
    proofType: initial?.proofType ?? "PROJECT",
    clientType: initial?.clientType ?? "",
    clientName: initial?.clientName ?? "",
    showClientName: initial?.showClientName ?? false,
    durationText: initial?.durationText ?? "",
    roleTitle: initial?.roleTitle ?? "",
    contribution: initial?.contribution ?? "",
    challenge: initial?.challenge ?? "",
    approach: initial?.approach ?? "",
    solution: initial?.solution ?? "",
    outcome: initial?.outcome ?? "",
    keyOutcomes: initial?.keyOutcomes ?? "",
    methods: initial?.methods ?? "",
    tools: initial?.tools ?? [],
    visibility: initial?.visibility ?? "PUBLIC",
    sourceChallengeId: initial?.sourceChallengeId ?? challengeIdFromUrl ?? null,
    sourceChallengeTag: initial?.sourceChallengeTag ?? (challengeTitleFromUrl ? `${challengeTitleFromUrl}${challengeCompanyFromUrl ? ` — ${challengeCompanyFromUrl}` : ""}`.slice(0, 100) : null),
  }));

  const [blocks, setBlocks] = useState<Block[]>(initial?.contentBlocks ?? []);
  const [toolsString, setToolsString] = useState(initial?.tools?.join(", ") ?? "");

  // Evidence upload form state
  const [evidenceLabel, setEvidenceLabel] = useState("");
  const [evidenceDescription, setEvidenceDescription] = useState("");
  const [presentation, setPresentation] = useState("LINK");
  const [linkUrl, setLinkUrl] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Track dirty state
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({ values, blocks, toolsString }));
  const isDirty = JSON.stringify({ values, blocks, toolsString }) !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function change<K extends keyof ProofFormInput>(key: K, value: ProofFormInput[K]) {
    setValues(v => ({ ...v, [key]: value }));
    setMessage("");
  }

  // Calculate 0/8 completion scorecard
  const checklist = useMemo(() => {
    const hasTitle = (values.title?.trim().length ?? 0) >= 5;
    const hasSummary = (values.summary?.trim().length ?? 0) >= 10;
    const hasCategory = Boolean(values.skillCategoryId);
    const hasSkills = (values.skillIds?.length ?? 0) > 0;
    const hasContribution = Boolean(values.contribution?.trim() && values.contribution.trim().length >= 10);
    const hasStory = (values.description?.trim().length ?? 0) >= 50;
    const hasOutcomes = Boolean(values.keyOutcomes?.trim() || values.outcome?.trim());
    const hasEvidence = (proof?.files?.length ?? 0) > 0 || blocks.some(block => block.type === "video" ? Boolean(block.url?.trim()) : block.type === "image" ? Boolean(block.objectId) : Boolean(block.value?.trim()));

    const items = [
      { id: "title", label: "Descriptive title (5+ chars)", done: hasTitle },
      { id: "summary", label: "Concise summary (10+ chars)", done: hasSummary },
      { id: "contribution", label: "Specific contribution documented (10+ chars)", done: hasContribution },
      { id: "category", label: "Skill domain / category", done: hasCategory },
      { id: "skills", label: "At least one skill selected", done: hasSkills },
      { id: "story", label: "Problem, approach & solution explained (50+ chars)", done: hasStory },
      { id: "outcomes", label: "Measurable outcomes / results", done: hasOutcomes },
      { id: "evidence", label: "At least one evidence file or link", done: hasEvidence },
    ];

    const completedCount = items.filter(i => i.done).length;
    return { items, completedCount, total: items.length };
  }, [values, proof?.files, blocks]);

  const canPublish = (values.title?.trim().length ?? 0) >= 5
    && (values.summary?.trim().length ?? 0) >= 10
    && (values.description?.trim().length ?? 0) >= 50
    && (values.contribution?.trim().length ?? 0) >= 10
    && Boolean(values.skillCategoryId)
    && (values.skillIds?.length ?? 0) > 0
    && ((proof?.files?.length ?? 0) > 0 || blocks.some(block => block.type === "video" ? Boolean(block.url?.trim()) : block.type === "image" ? Boolean(block.objectId) : Boolean(block.value?.trim())));

  async function saveDraft(): Promise<ProofDto> {
    setBusy(true);
    setError("");
    try {
      const contentBlocks = blocks.filter(block => block.type !== "video" || Boolean(block.url)).map(block => {
        if (block.type === "image") {
          return { id: block.id, type: block.type, objectId: block.objectId, ...(block.caption ? { caption: block.caption } : {}) };
        }
        if (block.type === "video") {
          return { id: block.id, type: block.type, url: block.url ?? "", ...(block.caption ? { caption: block.caption } : {}) };
        }
        return { id: block.id, type: block.type, value: block.value ?? "" };
      });
      const tools = toolsString.split(",").map(t => t.trim()).filter(Boolean);
      const payload: ProofFormInput = {
        ...values,
        skillCategoryId: values.skillCategoryId || data.skillCategories[0]?.id || undefined,
        tools,
        contentBlocks,
      };

      const saved = proof ? await updateProof(proof.id, payload) : await createProof(payload);
      setProof(saved);
      setSavedSnapshot(JSON.stringify({ values, blocks, toolsString }));
      setMessage(saved.status === "PUBLISHED" ? "Changes saved." : "Draft saved.");
      return saved;
    } catch (err: unknown) {
      setError(errorMessage(err, "Failed to save draft."));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!values.contribution?.trim() || values.contribution.trim().length < 10) {
      setError("Please document your specific contribution (at least 10 characters) in Step 1 before publishing.");
      setCurrentStep(1);
      return;
    }
    if (!values.description?.trim() || values.description.trim().length < 50) {
      setError("Please explain the problem, approach, and solution (at least 50 characters) in Step 3 before publishing.");
      setCurrentStep(3);
      return;
    }
    if (!canPublish) {
      setError("Please complete the required title, summary, category, skills, and evidence before publishing.");
      return;
    }
    try {
      const saved = await saveDraft();
      await submitProofForReview(saved.id);
      router.push(`/user/proofs/${saved.id}`);
      router.refresh();
    } catch (err: unknown) {
      setError(errorMessage(err, "Could not publish proof. Please complete the required fields."));
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 100 * 1024 * 1024) {
      setError("File exceeds the maximum 100MB size limit. Please upload a smaller file or link to a repository / cloud drive.");
      e.target.value = "";
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const current = await saveDraft();
      await uploadProofFile(current.id, file, {
        label: evidenceLabel || file.name,
        description: evidenceDescription,
        presentation,
      });
      const reloaded = await getProof(current.id);
      setProof(reloaded);
      setMessage("Evidence file uploaded successfully.");
      setEvidenceLabel("");
      setEvidenceDescription("");
    } catch (err: unknown) {
      setError(errorMessage(err, "File upload failed."));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handleAddLink() {
    if (!linkUrl.trim()) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const current = await saveDraft();
      await addEvidenceLink(current.id, linkUrl.trim(), evidenceLabel || linkUrl.trim(), {
        description: evidenceDescription,
        presentation,
      });
      const reloaded = await getProof(current.id);
      setProof(reloaded);
      setMessage("Evidence link added.");
      setLinkUrl("");
      setEvidenceLabel("");
      setEvidenceDescription("");
    } catch (err: unknown) {
      setError(errorMessage(err, "Could not add evidence link."));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveEvidence(fileId: string) {
    if (!proof) return;
    setBusy(true);
    try {
      await removeEvidence(proof.id, fileId);
      const reloaded = await getProof(proof.id);
      setProof(reloaded);
      setMessage("Evidence item removed.");
    } catch (err: unknown) {
      setError(errorMessage(err, "Failed to remove evidence."));
    } finally {
      setBusy(false);
    }
  }

  const stepTitles = [
    { num: 1, label: "Basics & Context", Icon: FileText },
    { num: 2, label: "Upload your work", Icon: Paperclip },
    { num: 3, label: "Tell your story", Icon: BookOpen },
    { num: 4, label: "Skills & Tools", Icon: Wrench },
    { num: 5, label: "Review & Visibility", Icon: Eye },
  ];

  return (
    <div className="page-stack" style={{ maxWidth: 1040, margin: "0 auto" }}>
      <PageHeader
        eyebrow={proof?.status === "PUBLISHED" ? "Published Proof" : "Draft Proof"}
        title={initial ? `Edit: ${initial.title || "Untitled"}` : "Create a new proof"}
        description="Document how you solve real problems. Save a draft at any step and publish when you're ready to share."
      />

      {/* Challenge Link Banner if Originating from Challenge */}
      {(values.sourceChallengeId || values.sourceChallengeTag) && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, color: "#166534" }}>
          <Trophy size={20} color="#15803d" />
          <div style={{ flex: 1, fontSize: 13.5 }}>
            <strong>Challenge Sourced:</strong> This proof is tagged for challenge{" "}
            <strong>&ldquo;{values.sourceChallengeTag || "Active Challenge"}&rdquo;</strong>.
          </div>
          {values.sourceChallengeId && (
            <Link href={`/user/challenges/${values.sourceChallengeId}`} className="text-link" style={{ fontSize: 12, color: "#15803d" }}>
              View brief →
            </Link>
          )}
        </div>
      )}

      {/* 5-Step Navigation Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: 14, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", gap: 8, overflowX: "auto" }}>
          {stepTitles.map(step => {
            const Icon = step.Icon;
            const isActive = currentStep === step.num;
            return (
              <button
                key={step.num}
                type="button"
                className={`challenge-tab-btn ${isActive ? "active" : ""}`}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}
                onClick={() => setCurrentStep(step.num as EditorStep)}
              >
                <Icon size={15} />
                <span>{step.label}</span>
              </button>
            );
          })}
        </div>

        {/* 0/8 Completion Progress Badge */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#f8fafc", padding: "6px 14px", borderRadius: 9999, border: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: checklist.completedCount >= 6 ? "#059669" : "#475569" }}>
            {checklist.completedCount}/{checklist.total} complete
          </div>
          <div style={{ width: 64, height: 6, background: "#e2e8f0", borderRadius: 9999, overflow: "hidden" }}>
            <div
              style={{
                width: `${(checklist.completedCount / checklist.total) * 100}%`,
                height: "100%",
                background: checklist.completedCount >= 6 ? "#10b981" : "#3b82f6",
                borderRadius: 9999,
                transition: "width 0.3s ease",
              }}
            />
          </div>
        </div>
      </div>

      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {message && <p role="status" className="notice notice-success">{message}</p>}

      {/* Step Form Container */}
      <div className="card card-pad" style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14 }}>
        {/* STEP 1: BASICS & CONTEXT */}
        {currentStep === 1 && (
          <div className="form-stack">
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px" }}>Step 1: Basic Information & Role</h2>
              <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                Give your proof a clear title, brief synopsis, and project context.
              </p>
            </div>

            <label className="field">
              <span>Project Title *</span>
              <input
                className="input"
                maxLength={100}
                placeholder="e.g., Cross-Platform Financial Analytics Engine"
                value={values.title}
                onChange={e => change("title", e.target.value)}
              />
            </label>

            <label className="field">
              <span>Summary / Pitch *</span>
              <textarea
                className="textarea"
                rows={2}
                maxLength={200}
                placeholder="A 1-2 sentence executive overview of what was built and the problem it resolved..."
                value={values.summary}
                onChange={e => change("summary", e.target.value)}
              />
              <span className="subtle" style={{ fontSize: 12 }}>{values.summary.length}/200 characters</span>
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <label className="field">
                <span>Proof Type</span>
                <select
                  className="input"
                  value={values.proofType}
                  onChange={e => change("proofType", e.target.value)}
                >
                  <option value="PROJECT">Project</option>
                  <option value="CASE_STUDY">Case Study</option>
                  <option value="DESIGN_SYSTEM">Design System</option>
                  <option value="CODE_REPOSITORY">Code Repository</option>
                  <option value="CAMPAIGN">Campaign</option>
                  <option value="RESEARCH">Research</option>
                </select>
              </label>

              <label className="field">
                <span>Your Role Title</span>
                <input
                  className="input"
                  maxLength={100}
                  placeholder="e.g., Lead Engineer, Financial Modeler"
                  value={values.roleTitle ?? ""}
                  onChange={e => change("roleTitle", e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Your Specific Contribution *</span>
              <textarea
                className="textarea"
                rows={2}
                required
                maxLength={2000}
                placeholder="What exactly did you design, code, calculate, or deliver vs. any teammates or pre-existing templates?"
                value={values.contribution ?? ""}
                onChange={e => change("contribution", e.target.value)}
              />
              <span className="tiny" style={{ color: "#64748b" }}>Required. Be explicit about your exact ownership and responsibilities.</span>
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <label className="field">
                <span>Client / Project Context</span>
                <input
                  className="input"
                  maxLength={100}
                  placeholder="e.g., Enterprise Client, Personal Lab, Hackathon"
                  value={values.clientType ?? ""}
                  onChange={e => change("clientType", e.target.value)}
                />
              </label>

              <label className="field">
                <span>Project Duration</span>
                <input
                  className="input"
                  maxLength={100}
                  placeholder="e.g., 3 weeks, Q2 2026"
                  value={values.durationText ?? ""}
                  onChange={e => change("durationText", e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 3: THE STORY */}
        {currentStep === 3 && (
          <div className="form-stack">
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px" }}>Step 3: The Problem, Approach & Results</h2>
              <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                Explain the problem clearly and document how you arrived at the solution.
              </p>
            </div>

            <label className="field">
              <span>Detailed Overview *</span>
              <textarea
                className="textarea"
                rows={4}
                maxLength={5000}
                placeholder="Explain the problem, your approach, and the solution you delivered..."
                value={values.description ?? ""}
                onChange={e => change("description", e.target.value)}
              />
              <span className="subtle" style={{ fontSize: 12 }}>{values.description.length}/5000 characters</span>
            </label>

            <label className="field">
              <span>Problem or Challenge Statement *</span>
              <textarea
                className="textarea"
                rows={3}
                maxLength={2000}
                placeholder="What specific issue, bottleneck, or opportunity did this work address?"
                value={values.challenge ?? ""}
                onChange={e => change("challenge", e.target.value)}
              />
            </label>

            <label className="field">
              <span>Your Approach & Methodology</span>
              <textarea
                className="textarea"
                rows={3}
                maxLength={2000}
                placeholder="How did you break down the problem? What trade-offs did you consider?"
                value={values.approach ?? ""}
                onChange={e => change("approach", e.target.value)}
              />
            </label>

            <label className="field">
              <span>The Solution *</span>
              <textarea
                className="textarea"
                rows={3}
                maxLength={2000}
                placeholder="Describe the final architecture, system, strategy, or model you delivered..."
                value={values.solution ?? ""}
                onChange={e => change("solution", e.target.value)}
              />
            </label>

            <label className="field">
              <span>Measurable Outcomes & Key Results *</span>
              <textarea
                className="textarea"
                rows={3}
                maxLength={2000}
                placeholder="What were the quantitative and qualitative outcomes? (e.g., 40% latency reduction, $15k revenue generated, 99.8% test coverage)..."
                value={values.keyOutcomes ?? ""}
                onChange={e => change("keyOutcomes", e.target.value)}
              />
            </label>
          </div>
        )}

        {/* STEP 4: SKILLS & TOOLS */}
        {currentStep === 4 && (
          <div className="form-stack">
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px" }}>Step 4: Skills & Technology Stack</h2>
              <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                Tag your work with relevant skills so company recruiters can discover you through talent search.
              </p>
            </div>

            <label className="field">
              <span>Primary Category Domain *</span>
              <select
                className="input"
                value={values.skillCategoryId ?? ""}
                onChange={e => change("skillCategoryId", e.target.value || null)}
              >
                <option value="">Select a category</option>
                {data.skillCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </label>

            <div>
              <label className="field" style={{ marginBottom: 8 }}>
                <span>Select Relevant Skills (up to 10) *</span>
              </label>
              <div className="tag-row" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {data.skills
                  .filter(s => !values.skillCategoryId || s.categoryId === values.skillCategoryId)
                  .map(s => {
                    const isChecked = values.skillIds.includes(s.id);
                    return (
                      <button
                        type="button"
                        key={s.id}
                        className={`tag ${isChecked ? "tag-active" : ""}`}
                        style={{ cursor: "pointer", padding: "6px 12px", fontSize: 13 }}
                        onClick={() => {
                          const next = isChecked ? values.skillIds.filter(id => id !== s.id) : [...values.skillIds, s.id];
                          change("skillIds", next);
                        }}
                      >
                        {isChecked && "✓ "}
                        {s.name}
                      </button>
                    );
                  })}
              </div>
            </div>

            <label className="field" style={{ marginTop: 12 }}>
              <span>Tools & Frameworks (comma separated)</span>
              <input
                className="input"
                placeholder="e.g., PostgreSQL, Docker, Next.js, Figma, Python, Excel"
                value={toolsString}
                onChange={e => setToolsString(e.target.value)}
              />
            </label>
          </div>
        )}

        {/* STEP 2: EVIDENCE & MEDIA */}
        {currentStep === 2 && (
          <div className="form-stack">
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px" }}>Step 2: Evidence & Deliverables</h2>
              <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                Attach code repositories, demo links, datasets, presentation decks, or screenshots to prove your work.
              </p>
            </div>

            {/* Upload File Section */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
              <h3 style={{ fontSize: 15, margin: "0 0 12px" }}>Upload Evidence File</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <input
                  className="input"
                  placeholder="File label / title"
                  value={evidenceLabel}
                  onChange={e => setEvidenceLabel(e.target.value)}
                />
                <select
                  className="input"
                  value={presentation}
                  onChange={e => setPresentation(e.target.value)}
                >
                  <option value="DOCUMENT">Document (PDF/Doc)</option>
                  <option value="IMAGE">Image / Screenshot</option>
                  <option value="LINK">External Link</option>
                  <option value="VIDEO">Video Demo</option>
                </select>
              </div>

              <textarea
                className="textarea"
                rows={2}
                maxLength={500}
                placeholder="What this demonstrates (e.g. shows my API design and error handling)"
                value={evidenceDescription}
                onChange={e => setEvidenceDescription(e.target.value)}
                style={{ marginTop: 14 }}
              />

              <div style={{ marginTop: 14 }}>
                <label className="btn btn-secondary" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <UploadCloud size={16} /> Choose File to Upload
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.docx,.pptx,.xlsx"
                    hidden
                    onChange={handleUpload}
                  />
                </label>
                <span className="subtle" style={{ marginLeft: 12, fontSize: 12 }}>
                  Max 100MB per file · PDF, Images, Zip, PPTX, XLSX
                </span>
              </div>
            </div>

            {/* Add Link Section */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
              <h3 style={{ fontSize: 15, margin: "0 0 12px" }}>Or Add HTTPS Link (GitHub, Figma, Demo URL)</h3>
              <div style={{ display: "flex", gap: 10 }}>
                <input
                  className="input"
                  type="url"
                  placeholder="https://github.com/username/project or live demo link"
                  value={linkUrl}
                  onChange={e => setLinkUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!linkUrl.trim() || busy}
                  onClick={handleAddLink}
                >
                  Add Link
                </button>
              </div>
              <p className="subtle" style={{ fontSize: 12, marginTop: 8 }}>
                Google Drive: paste a share link above. Embedded video links are also supported.
              </p>
            </div>

            {/* Attached Evidence List */}
            {proof?.files && proof.files.length > 0 && (
              <div>
                <h3 style={{ fontSize: 15, margin: "16px 0 8px" }}>Attached Evidence Items ({proof.files.length})</h3>
                <div style={{ display: "grid", gap: 10 }}>
                  {proof.files.map(f => (
                    <div
                      key={f.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "12px 16px",
                        border: "1px solid #e2e8f0",
                        borderRadius: 8,
                        background: "#fff",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Paperclip size={16} color="#64748b" />
                        <div>
                          <strong>{f.label || f.kind}</strong>
                          <span className="subtle" style={{ fontSize: 12, marginLeft: 8 }}>({f.presentation || f.kind})</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        {f.url && (
                          <a href={f.url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm" style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                            Open <ExternalLink size={13} />
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ color: "#dc2626" }}
                          onClick={() => handleRemoveEvidence(f.id)}
                        >
                          <Trash2 size={13} /> Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Content Blocks (BlockEditor) */}
            <div style={{ marginTop: 14 }}>
              <h3 style={{ fontSize: 15, margin: "0 0 8px" }}>Visual Narrative & Blocks</h3>
              <BlockEditor proofId={proof?.id} blocks={blocks} onChange={setBlocks} />
              {!proof && <p className="subtle" style={{ fontSize: 12 }}>Save draft before uploading image blocks.</p>}
            </div>
          </div>
        )}

        {/* STEP 5: REVIEW & VISIBILITY */}
        {currentStep === 5 && (
          <div className="form-stack">
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 4px" }}>Step 5: Review & Visibility</h2>
              <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                Check your completion criteria and choose how this proof is published.
              </p>
            </div>

            {/* 8-Criteria Checklist Scorecard */}
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Proof Quality Checklist</h3>
                <span className="badge badge-info">{checklist.completedCount}/{checklist.total} Criteria Met</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {checklist.items.map(item => (
                  <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: item.done ? "#065f46" : "#64748b" }}>
                    {item.done ? <CheckCircle2 size={16} color="#10b981" /> : <Circle size={16} color="#cbd5e1" />}
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Visibility Options */}
            <div style={{ marginTop: 12 }}>
              <label className="field">
                <span>Who can see this proof?</span>
                <select
                  className="input"
                  value={values.visibility}
                  onChange={e => change("visibility", e.target.value as ProofFormInput["visibility"])}
                >
                  <option value="PUBLIC">Public — Discoverable on your profile and talent search</option>
                  <option value="UNLISTED">Unlisted — Accessible only by direct link</option>
                  <option value="PRIVATE">Private — Visible only to you</option>
                </select>
              </label>
              <p className="subtle" style={{ fontSize: 12, marginTop: 4 }}>
                Note: When you submit this proof to a job application or challenge, the company&apos;s hiring team receives an official evaluation snapshot with your explicit consent.
              </p>
            </div>
          </div>
        )}

        <div className="card card-pad" style={{ marginTop: 18, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <div>
              <div className="eyebrow">Live preview</div>
              <h2 style={{ margin: "6px 0 4px" }}>{values.title || "Your proof title"}</h2>
              <p className="subtle" style={{ margin: 0 }}>{values.summary || "Your summary will appear here."}</p>
            </div>
            <span className="badge">{values.visibility}</span>
          </div>
          {(values.challenge || values.approach || values.solution) && (
            <p style={{ margin: "14px 0 0", whiteSpace: "pre-wrap" }}>
              {[values.challenge, values.approach, values.solution].filter(Boolean).join("\n\n")}
            </p>
          )}
          <div className="tag-row" style={{ marginTop: 12 }}>
            {values.skillIds.map(id => {
              const skill = data.skills.find(item => item.id === id);
              return skill ? <span className="tag" key={id}>{skill.name}</span> : null;
            })}
          </div>
          <p className="tiny" style={{ marginTop: 12 }}>
            {proof?.files.length ?? 0} evidence item{(proof?.files.length ?? 0) === 1 ? "" : "s"} · {blocks.length} content block{blocks.length === 1 ? "" : "s"}
          </p>
        </div>

        {/* Persistent Bottom Action Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 28, paddingTop: 18, borderTop: "1px solid #f1f5f9", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", gap: 10 }}>
            {currentStep > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCurrentStep((currentStep - 1) as EditorStep)}
              >
                <ArrowLeft size={16} /> Previous
              </button>
            )}
            {currentStep < 5 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCurrentStep((currentStep + 1) as EditorStep)}
              >
                Next <ArrowRight size={16} />
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void saveDraft()}
            >
              <Save size={16} /> {busy ? "Saving…" : "Save draft"}
            </button>

            {(!proof || proof.status === "DRAFT") ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !canPublish}
                onClick={handlePublish}
              >
                <Send size={16} /> Publish Proof
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void saveDraft()}
              >
                Save Changes
              </button>
            )}

            <Link
              href={proof ? `/user/proofs/${proof.id}` : "/user/proofs"}
              className="btn btn-secondary"
            >
              Exit
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
