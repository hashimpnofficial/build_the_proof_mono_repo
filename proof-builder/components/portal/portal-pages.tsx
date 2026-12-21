/* eslint-disable @next/next/no-img-element -- Private signed profile images. */
"use client";
import { DashboardSkeleton, DetailSkeleton } from "@/components/common/skeleton";
import { useCollection } from "./collections";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { ProofShowcase, type ShowcaseAction } from "@/components/proof-showcase";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, Fragment } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import {
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from "@/components/common";
import {
  applyToOpportunity,
  archiveProof,
  deleteProof,
  emptyAppData,
  getProof,
  getPublicOpportunity,
  restoreProof,
  submitProofForReview,
  useAppData,
  useAuthProfile,
  } from "@/lib/data";
import type {
  ProofDto,
  PublicOpportunityDto,
} from "@/types";
import {
  DataProfileProps,
  EmptyInline,
  Panel,
  Unknown,
} from "./shared";
import { LoginForm } from "@/components/auth/login-form";
import { publicAppHref } from "@/lib/role-apps";
import { ApiError } from "@/lib/api/client";
import { WrongWorkspace } from "@/components/auth/auth-guard";
import { formatEnumLabel } from "@/lib/utils";
import { proofAttachIssues } from "@/lib/proof-readiness";
import { buttonLikeProps } from "@/lib/keyboard";

// Every workspace URL shares one route, so each page is loaded on its own; otherwise all of them ship with the first.
const loading = () => <DetailSkeleton label="Loading page" />;
const HomePage = dynamic(() => import("./home-page").then(m => m.HomePage), { loading });
const ProofsPage = dynamic(() => import("./proofs-page").then(m => m.ProofsPage), { loading });
const OpportunitiesPage = dynamic(() => import("./opportunities-page").then(m => m.OpportunitiesPage), { loading });
const ApplicationsPage = dynamic(() => import("./applications-page").then(m => m.ApplicationsPage), { loading });
const ApplicationDetail = dynamic(() => import("./application-detail").then(m => m.ApplicationDetail), { loading });
const BookmarksPage = dynamic(() => import("./bookmarks-page").then(m => m.BookmarksPage), { loading });
const NotificationsPage = dynamic(() => import("./notifications-page").then(m => m.NotificationsPage), { loading });
const ConversationWorkspace = dynamic(() => import("./conversation-workspace").then(m => m.ConversationWorkspace), { loading });
const ChallengesPage = dynamic(() => import("./challenges-page").then(m => m.ChallengesPage), { loading });
const ChallengeDetail = dynamic(() => import("./challenge-detail").then(m => m.ChallengeDetail), { loading });
const BuilderOnboarding = dynamic(() => import("./onboarding-page").then(m => m.BuilderOnboarding), { loading });
const ProofEditor = dynamic(() => import("./proof-editor").then(m => m.ProofEditor), { loading });
const ProofStart = dynamic(() => import("./github-import").then(m => m.ProofStart), { loading });
const SettingsWorkspace = dynamic(() => import("./settings-workspace").then(m => m.SettingsWorkspace), { loading });
const BuilderProfilePage = dynamic(() => import("./social-pages").then(m => m.BuilderProfilePage), { loading });
const ExplorePage = dynamic(() => import("./social-pages").then(m => m.ExplorePage), { loading });
const ExploreProofPage = dynamic(() => import("./social-pages").then(m => m.ExploreProofPage), { loading });
const FollowingPage = dynamic(() => import("./social-pages").then(m => m.FollowingPage), { loading });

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
  if (appData.loading) return <DashboardSkeleton />;
  if (appData.error)
    return (
      <EmptyState
        title="Couldn't load your workspace"
        description={appData.error}
        action={<button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button>}
      />
    );
  const data = appData.data || emptyAppData;

  if (page === "dashboard") return <HomePage data={data} profile={profile} />;
  if (page === "proofs" && segments[1] === "new")
    return <ProofForm data={data} profile={profile} />;
  if (page === "proofs" && segments.length === 1)
    return <ProofsPage />;
  if (page === "proofs" && segments[1])
    return <OwnerProofPage id={segments[1]} data={data} profile={profile} />;
  if (page === "opportunities" && segments.length === 1)
    return <OpportunitiesPage />;
  if (page === "opportunities" && segments[1] && segments[2])
    return (
      <OpportunityDetail
        companySlug={segments[1]}
        slug={segments[2]}
        data={data}
      />
    );
  if (page === "challenges")
    return segments[1] ? <ChallengeDetail challengeId={segments[1]} /> : <ChallengesPage />;
  if (page === "explore" && segments[1]) return <ExploreProofPage slug={decodeURIComponent(segments[1])} viewer={profile} />;
  if (page === "explore") return <ExplorePage data={data} />;
  if (page === "profile") return <BuilderProfilePage username={profile.username} viewer={profile} />;
  if (page === "builders" && segments[1]) return <BuilderProfilePage username={decodeURIComponent(segments[1])} viewer={profile} />;
  if (page === "messages") return <ConversationWorkspace userId={profile.id} profileBase="/user/messages" />;
  if (page === "notifications") return <NotificationsPage />;
  if (page === "applications" && segments[1]) return <ApplicationDetail id={segments[1]} />;
  if (page === "applications") return <ApplicationsPage />;
  if (page === "bookmarks") return <BookmarksPage />;
  if (page === "following") return <FollowingPage />;
  if (page === "settings") return <SettingsWorkspace profile={profile} />;
  return <Unknown />;
}


function ProofForm({ data }: DataProfileProps) { return <ProofStart data={data}/>; }

function OwnerProofPage({ id, data }: { id: string } & DataProfileProps) {
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const { profile } = useAuthProfile();
  // The editor is open exactly when the URL says ?edit=1, so the editor's Exit link (same path,
  // no query) closes it, and a reload or a shared link reopens the same view.
  const editing = useSearchParams().get("edit") === "1";
  const [proof, setProof] = useState<ProofDto | undefined>(
    data.proofs.find((item) => item.id === id)
  );

  // Refetch on leaving the editor, so the owner view shows what was just saved.
  useEffect(() => { getProof(id).then(p => setProof(p)).catch(e => setFailure(e.message)); }, [id, editing]);
  if (!proof) return message ? <p role="alert">{message}</p> : <DetailSkeleton label="Loading proof" />;
  if (editing) return <ProofEditor data={data} initial={proof}/>;
  const editable = ["DRAFT","PUBLISHED","FEATURED"].includes(proof.status);
  const isLive = proof.status === "PUBLISHED" || proof.status === "FEATURED";
  const publicUrl = publicAppHref(`/proofs/${proof.slug}`);
  const shared = isLive && proof.visibility !== "PRIVATE";
  const actions: ShowcaseAction[] = [
    ...(editable ? [{ key: "edit", label: proof.status === "DRAFT" ? "Continue editing" : "Edit", icon: Pencil, href: `/user/proofs/${proof.id}?edit=1`, primary: true, endName: "Edit this proof" }] : []),
    ...(proof.status === "ARCHIVED" ? [{ key: "restore", label: "Restore", icon: ArchiveRestore, onPress: () => void moveTo("restore"), primary: true, busy, endName: "Restore this proof" }] : []),
    ...(proof.status === "DRAFT" ? [{ key: "publish", label: busy ? "Publishing…" : "Publish", name: "Publish proof", icon: Send, onPress: () => void submit(), busy }] : []),
    ...(shared ? [{ key: "public", label: "Public page", icon: ExternalLink, href: publicUrl }] : []),
  ];
  const overflow: ShowcaseAction[] = editable ? [
    { key: "archive", label: "Archive", icon: Archive, onPress: () => void moveTo("archive"), disabled: busy },
    { key: "delete", label: "Delete", icon: Trash2, onPress: () => void handleDelete(), disabled: busy },
  ] : [];

  async function submit() {
    setBusy(true);
    setMessage(""); setFailure("");
    try {
      const updated = await submitProofForReview(proof!.id);
      setProof(updated);
      setMessage("Proof published.");
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Could not publish this proof."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!proof) return;
    if (!window.confirm(`Delete "${proof.title || "this proof"}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteProof(proof.id);
      window.location.assign("/user/proofs");
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Could not delete this proof."
      );
      setBusy(false);
    }
  }

  async function moveTo(action: "archive" | "restore") {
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
      setFailure(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProofShowcase
      proof={proof}
      owner={{ name: profile?.name || "You", username: profile?.username, avatarUrl: profile?.avatarUrl, href: "/user/profile" }}
      back={{ href: "/user/proofs", label: "My proofs" }}
      status={<><Token label={formatEnumLabel(proof.status)} color={isLive ? "green" : proof.status === "DRAFT" ? "yellow" : "default"} /><Token label={formatEnumLabel(proof.visibility)} /></>}
      notice={failure ? <Text as="p" className="notice notice-danger"><span role="alert">{failure}</span></Text> : message ? <Text as="p" className="notice notice-success"><span role="status">{message}</span></Text> : undefined}
      actions={actions}
      overflow={overflow}
      share={shared ? publicUrl : undefined}
    />
  );
}

function OpportunityDetail({ companySlug, slug }: { companySlug: string; slug: string } & { data: DataProfileProps["data"] }) {
  const [opportunity, setOpportunity] = useState<PublicOpportunityDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverNote, setCoverNote] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [selectedProofIds, setSelectedProofIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPublicOpportunity(companySlug, slug)
      .then((res) => { if (!cancelled) setOpportunity(res); })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Only "no such role" is a not-found; a network or server problem must not look like one.
        if (error instanceof ApiError && error.status === 404) setOpportunity(null);
        else setLoadError(error instanceof Error ? error.message : "Something went wrong.");
      })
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
    setMessage(""); setFailure("");
    try {
      const res = await applyToOpportunity(opportunity.id, {
        coverNote: coverNote || undefined,
        proofIds: selectedProofIds,
        shareConsent,
      });
      setMessage("Your application has been successfully submitted!");
      setSubmittedAppId(res?.id || "submitted");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not submit your application.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <DetailSkeleton label="Loading opportunity" />;
  if (loadError) return <EmptyState title="Could not load this opportunity" description={`${loadError} Reload the page to try again.`} />;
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
              <div style={{ padding: "12px 16px", background: "#f8fafc", borderRadius: 8, margin: "14px 0", fontSize: "var(--text-body)" }}>
                <strong>Compensation:</strong> {opportunity.compensation.currency} {opportunity.compensation.min.toLocaleString()} – {opportunity.compensation.max.toLocaleString()} / {formatEnumLabel(opportunity.compensation.period)}
              </div>
            )}

            {opportunity.responsibilities && (
              <>
                <h3 style={{ marginTop: 18 }}>Key Responsibilities</h3>
                <p className="subtle" style={{ whiteSpace: "pre-wrap", lineHeight: "var(--leading-body)" }}>{opportunity.responsibilities}</p>
              </>
            )}

            {opportunity.requirements && (
              <>
                <h3 style={{ marginTop: 18 }}>Requirements & Qualifications</h3>
                <p className="subtle" style={{ whiteSpace: "pre-wrap", lineHeight: "var(--leading-body)" }}>{opportunity.requirements}</p>
              </>
            )}

            <h3 style={{ marginTop: 18 }}>Relevant Skills Expected</h3>
            <div className="tag-row" style={{ marginTop: 8 }}>
              {opportunity.skills.map((s) => (
                <span className="tag" key={s.slug}>{s.name}</span>
              ))}
            </div>
          </Panel>
        </div>

        <aside>
          <span id="apply" style={{ scrollMarginTop: 80 }} />
          <Panel title={alreadyApplied ? "Application Submitted" : "Submit Your Application"}>
            {alreadyApplied ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <StatusBadge value={mappedStage} />
                </div>
                <p className="subtle" style={{ fontSize: "var(--text-card-desc)", margin: 0 }}>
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
                  <p className="subtle" style={{ fontSize: "var(--text-card-desc)", margin: "2px 0 8px" }}>
                    Select the work samples that prove your fitness for this specific position:
                  </p>
                  <div style={{ display: "grid", gap: 8 }}>
                    {publishedProofs.map((p) => {
                      const isSelected = selectedProofIds.includes(p.id);
                      const issues = proofAttachIssues(p);
                      const blocked = issues.length > 0;
                      return (
                        <div
                          key={p.id}
                          className={`proof-selectable-card ${isSelected ? "selected" : ""}`}
                          style={{ padding: "10px 12px", cursor: blocked ? "not-allowed" : "pointer", opacity: blocked ? 0.65 : 1 }}
                          {...buttonLikeProps(() => toggleProof(p.id), { pressed: isSelected, disabled: blocked })}
                        >
                          <div>
                            <strong style={{ fontSize: "var(--text-card-desc)" }}>{p.title || "Untitled proof"}</strong>
                            <p className="subtle" style={{ fontSize: "var(--text-meta)", margin: 0 }}>
                              {blocked ? `Finish this proof first: ${issues.join(", ")}.` : p.skills.slice(0, 2).map((s) => s.name).join(", ")}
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
                  <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: "var(--text-card-desc)", cursor: "pointer", lineHeight: "var(--leading-body)" }}>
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

                {message && <p role="status" className="notice notice-success">{message}</p>}{failure && <p role="alert" className="badge badge-danger">{failure}</p>}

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

