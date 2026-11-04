/* eslint-disable @next/next/no-img-element -- Private signed challenge images. */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import {
  Trophy,
  Clock,
  Search,
  CheckCircle2,
  ChevronRight,
  ArrowLeft,
  Bookmark,
  Zap,
  FileCheck
} from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useBookmarks } from "./live-pages";
import { PageHeader } from "@/components/common";
import { MediaGallery } from "@/components/media-gallery";
import { ReportButton } from "@/components/report-button";
import type { ChallengeDto, ChallengeSubmissionDto } from "@/types";
import { proofAttachIssues } from "@/lib/proof-readiness";
import { buttonLikeProps } from "@/lib/keyboard";

interface AttachableProof {
  id: string;
  title: string;
  summary: string;
  description?: string | null;
  status: string;
  archivedAt: string | null;
  skillCategory?: { id: string; name: string } | null;
  skills: { id: string; name: string }[];
  files: { id: string }[];
  contentBlocks?: Array<{ type: string; value?: string; url?: string; objectId?: string }> | null;
}

interface ChallengeInvitation {
  id: string;
  message: string | null;
  status: string;
  challenge: {
    id: string;
    title: string;
    status: string;
    deadline: string | null;
    company: { displayName: string; slug: string };
  };
}

function useCountdown(targetDate: string | null) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    isExpired: boolean;
  }>({ days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: false });

  useEffect(() => {
    if (!targetDate) return;

    function calculate() {
      const difference = new Date(targetDate!).getTime() - Date.now();
      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true });
        return;
      }
      setTimeLeft({
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60),
        isExpired: false,
      });
    }

    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  return timeLeft;
}

export function LiveChallenges({ challengeId }: { challengeId?: string }) {
  const router = useRouter();
  const bookmarks = useBookmarks("challenge");
  const [challenges, setChallenges] = useState<ChallengeDto[]>([]);
  const [invites, setInvites] = useState<ChallengeInvitation[]>([]);
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<{ challengeId: string; participation: string; winnerRank: number | null }[]>([]);
  const [notifyIds, setNotifyIds] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    apiClient("/me/challenges").then(r => { if (active) setMine(r.data); }).catch(() => { if (active) setMine([]); });
    return () => { active = false; };
  }, []);

  // B4 Filter states
  const [activeTab, setActiveTab] = useState<"ALL" | "LIVE" | "UPCOMING" | "RESULTS" | "JOINED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDomain, setSelectedDomain] = useState<string>("ALL");
  const [selectedFormat, setSelectedFormat] = useState<string>("ALL");

  // B5 Detail states
  const [detailTab, setDetailTab] = useState<"BRIEF" | "RESOURCES" | "EVALUATION" | "WINNERS">("BRIEF");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // B6 Submission states
  const [submission, setSubmission] = useState<ChallengeSubmissionDto | null>(null);
  const [userProofs, setUserProofs] = useState<AttachableProof[]>([]);
  const [selectedProofId, setSelectedProofId] = useState("");
  const [submissionNote, setSubmissionNote] = useState("");
  const [shareConsent, setShareConsent] = useState(false);
  const [checkedDeliverables, setCheckedDeliverables] = useState<Record<number, boolean>>({});

  // Load challenges or specific challenge
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setSuccess("");

    async function load() {
      try {
        if (challengeId) {
          const [res, proofsRes, subRes] = await Promise.all([
            apiClient(`/challenges/${challengeId}`),
            loadUserProofs(),
            apiClient(`/challenges/${challengeId}/submission`).catch(() => ({ data: null }))
          ]);
          if (active) {
            setSelectedChallenge(res.data);
            setUserProofs(proofsRes);
            if (subRes.data) {
              setSubmission(subRes.data);
              setSelectedProofId(subRes.data.proofId);
              setSubmissionNote(subRes.data.note || "");
              setShareConsent(true);
            } else if (res.data.draft) {
              const draft = res.data.draft as { proofId: string | null; note: string; checked: number[] };
              setSelectedProofId(draft.proofId ?? "");
              setSubmissionNote(draft.note ?? "");
              setCheckedDeliverables(Object.fromEntries((draft.checked ?? []).map(i => [i, true])));
              setSuccess("Your saved draft was restored.");
            }
          }
        } else {
          const [res, inviteRes] = await Promise.all([
            apiClient("/public/challenges?limit=50"),
            apiClient("/challenge-invites?limit=20").catch(() => ({ data: [] })),
          ]);
          if (active) {
            setChallenges(res.data || []);
            setInvites(inviteRes.data || []);
          }
        }
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : "Could not load challenge data.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [challengeId]);

  async function loadUserProofs(): Promise<AttachableProof[]> {
    const proofs: AttachableProof[] = [];
    let next: string | null = null;
    do {
      const res = await apiClient("/proofs?limit=100" + (next ? `&cursor=${next}` : ""));
      proofs.push(...res.data);
      next = res.meta?.nextCursor ?? null;
    } while (next);
    return proofs.filter(p => !p.archivedAt && p.status !== "ARCHIVED");
  }

  // Save the unsent form so the builder can come back to it (never visible to the company).
  async function saveDraft() {
    if (!challengeId) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      await apiClient(`/challenges/${challengeId}/draft`, {
        method: "PUT",
        body: JSON.stringify({ proofId: selectedProofId || null, note: submissionNote, checked: Object.entries(checkedDeliverables).filter(([, v]) => v).map(([k]) => Number(k)) }),
      });
      setSuccess("Draft saved. Only you can see it.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save your draft.");
    } finally { setBusy(false); }
  }

  // Handle B6 submission
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProofId || !shareConsent || !challengeId) return;
    if (!allDelivered) { setError("Check off every deliverable before submitting."); return; }
    if (selectedChallenge?.deadline && new Date(selectedChallenge.deadline).getTime() <= Date.now()) { setError("The deadline has passed, so this submission is locked."); return; }

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const res = await apiClient(`/challenges/${challengeId}/submission`, {
        method: "PUT",
        body: JSON.stringify({
          proofId: selectedProofId,
          note: submissionNote,
          shareConsent: true
        })
      });
      setSubmission(res.data);
      setSuccess("Your submission has been saved! The company review team can now inspect this proof snapshot.");
      setIsSubmitting(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit proof to challenge.");
    } finally {
      setBusy(false);
    }
  }

  async function joinChallenge() {
    if (!challengeId) return;
    setBusy(true);
    setError("");
    try {
      await apiClient(`/challenges/${challengeId}/join`, { method: "POST" });
      setSelectedChallenge(prev => prev ? { ...prev, joined: true } : prev);
      setSuccess("You joined this challenge. We'll notify you when it opens.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not join this challenge.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleInterest() {
    if (!challengeId || !selectedChallenge) return;
    setBusy(true);
    setError("");
    try {
      await apiClient(`/challenges/${challengeId}/interest`, { method: selectedChallenge.interested ? "DELETE" : "PUT" });
      setSelectedChallenge(prev => prev ? { ...prev, interested: !prev.interested } : prev);
      setSuccess(selectedChallenge.interested ? "Notifications turned off for this challenge." : "Done. We will notify you as soon as this challenge opens.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update your interest.");
    } finally {
      setBusy(false);
    }
  }

  // Countdown timer for detail view
  const countdown = useCountdown(selectedChallenge?.deadline ?? null);

  async function respondToInvite(invitation: ChallengeInvitation, status: "ACCEPTED" | "DECLINED") {
    setBusy(true);
    setError("");
    try {
      await apiClient(`/challenges/${invitation.challenge.id}/invites/respond`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      setInvites(old => old.filter(item => item.id !== invitation.id));
      if (status === "ACCEPTED") {
        router.push(`/user/challenges/${invitation.challenge.id}`);
        return;
      }
      setSuccess("Invitation declined.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not respond to this invitation.");
    } finally {
      setBusy(false);
    }
  }

  // Filtered challenges for B4 list
  const filteredChallenges = useMemo(() => {
    return challenges.filter(c => {
      const isLive = c.status === "LIVE";
      const isUpcoming = c.status === "UPCOMING";
      const hasResults = ["RESULTS_ANNOUNCED", "COMPLETED"].includes(c.status);
      const isJoined = Boolean(c.joined) || mine.some(row => row.challengeId === c.id);

      // Tab match
      if (activeTab === "LIVE" && !isLive) return false;
      if (activeTab === "UPCOMING" && !isUpcoming) return false;
      if (activeTab === "RESULTS" && !hasResults) return false;
      if (activeTab === "JOINED" && !isJoined) return false;

      // Format match
      if (selectedFormat !== "ALL" && c.format !== selectedFormat) return false;

      // Domain match
      if (selectedDomain !== "ALL") {
        const skills = c.brief?.skills || [];
        const hasDomainSkill = skills.some(s => s.toLowerCase().includes(selectedDomain.toLowerCase()));
        if (!hasDomainSkill) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesCompany = c.company.displayName.toLowerCase().includes(q);
        const matchesObjective = (c.brief?.objective || "").toLowerCase().includes(q);
        if (!matchesTitle && !matchesCompany && !matchesObjective) return false;
      }

      return true;
    });
  }, [challenges, activeTab, selectedFormat, selectedDomain, searchQuery, mine]);

  // Parse deliverables list for checklist
  const deliverablesList = useMemo(() => {
    if (!selectedChallenge?.brief?.deliverables) return [];
    return selectedChallenge.brief.deliverables
      .split(/\r?\n/)
      .map(line => line.replace(/^[-*•\d.]+\s*/, "").trim())
      .filter(line => line.length > 0);
  }, [selectedChallenge]);
  // Every deliverable on the brief must be ticked before a submission is sent.
  const allDelivered = deliverablesList.every((_, index) => Boolean(checkedDeliverables[index]));

  // Determine challenge status label and timing
  function getChallengeStatusInfo(c: ChallengeDto) {
    const now = Date.now();
    const deadline = c.deadline ? new Date(c.deadline).getTime() : null;
    const startsAt = c.startsAt ? new Date(c.startsAt).getTime() : null;

    if (c.status === "RESULTS_ANNOUNCED" || c.status === "COMPLETED") {
      return { label: "Results available", color: "badge-neutral", isLive: false, timeText: c.resultsDelayed ? "Results delayed" : "Results available" };
    }
    if (c.status === "UPCOMING") {
      const days = startsAt ? Math.max(0, Math.ceil((startsAt - now) / (1000 * 60 * 60 * 24))) : 0;
      return { label: "Upcoming", color: "badge-info", isLive: false, timeText: startsAt ? `Starts in ${days}d` : "Opens soon" };
    }
    if (c.status === "SUBMISSIONS_CLOSED" || c.status === "JUDGING") {
      return { label: "Judging", color: "badge-warning", isLive: false, timeText: c.resultsDelayed ? "Results delayed" : "Judging in progress" };
    }
    if (c.status === "LIVE") {
      if (deadline) {
        const hours = Math.ceil((deadline - now) / (1000 * 60 * 60));
        const timeText = hours > 48 ? `${Math.ceil(hours / 24)} days left` : `${hours}h left`;
        return { label: "Live Now", color: "badge-success", isLive: true, timeText };
      }
      return { label: "Live Now", color: "badge-success", isLive: true, timeText: "Open submission" };
    }
    return { label: c.status === "ARCHIVED" ? "Archived" : "Draft", color: "badge-neutral", isLive: false, timeText: "Not available" };
  }

  if (loading) {
    return (
      <div className="live-challenges">
        <p role="status" style={{ padding: "40px 0", textAlign: "center", color: "#64748b" }}>
          Loading challenges and briefs…
        </p>
      </div>
    );
  }

  // ==========================================
  // B5 & B6: CHALLENGE DETAIL / SUBMISSION VIEW
  // ==========================================
  if (challengeId && selectedChallenge) {
    const statusInfo = getChallengeStatusInfo(selectedChallenge);
    const isLive = statusInfo.isLive;
    const pastDeadline = Boolean(selectedChallenge.deadline && new Date(selectedChallenge.deadline).getTime() <= Date.now());
    const isCompleted = ["RESULTS_ANNOUNCED", "COMPLETED"].includes(selectedChallenge.status);
    const isSaved = bookmarks.items.some(b => b.id === selectedChallenge.id);
    const isJoined = Boolean(selectedChallenge.joined);
    const isInterested = Boolean(selectedChallenge.interested);

    return (
      <div className="live-challenges">
        {/* Breadcrumb Navigation */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link href="/user/challenges" className="btn btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <ArrowLeft size={16} /> All challenges
          </Link>
          <button
            className="btn btn-secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}
            onClick={() => bookmarks.toggle(selectedChallenge.id, `/challenges/${selectedChallenge.id}`)}
          >
            <Bookmark size={16} fill={isSaved ? "currentColor" : "none"} />
            {isSaved ? "Saved to bookmarks" : "Save challenge"}
          </button>
        </div>

        {error && <p role="alert" className="notice notice-danger">{error}</p>}
        {success && <p role="status" className="notice notice-success">{success}</p>}

        {/* B6: Split-Pane Submission Mode */}
        {isSubmitting ? (
          <div className="challenge-split-layout">
            {/* Left Pane: Sticky Deliverables Checklist */}
            <div className="challenge-split-left">
              <div className="challenge-section-card">
                <div>
                  <span className="challenge-format-tag">{selectedChallenge.format === "SPRINT" ? "48h Sprint" : "Standard Challenge"}</span>
                  <h2 style={{ marginTop: 8 }}>{selectedChallenge.title}</h2>
                  <p className="subtle" style={{ margin: "4px 0 12px" }}>by {selectedChallenge.company.displayName}</p>
                </div>

                <div>
                  <h3 style={{ margin: "0 0 10px" }}>Deliverables Checklist</h3>
                  <p className="subtle" style={{ fontSize: 13, marginBottom: 14 }}>
                    Check off each requirement as you prepare your proof submission:
                  </p>
                  <div className="deliverables-checklist">
                    {deliverablesList.map((item, idx) => (
                      <label key={idx} className={`deliverable-checkbox-item ${checkedDeliverables[idx] ? "checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={!!checkedDeliverables[idx]}
                          onChange={e => setCheckedDeliverables(prev => ({ ...prev, [idx]: e.target.checked }))}
                        />
                        <span>{item}</span>
                      </label>
                    ))}
                    {!deliverablesList.length && (
                      <p className="subtle" style={{ fontSize: 13 }}>Please refer to the brief for deliverable requirements.</p>
                    )}
                  </div>
                </div>

                <div className="guidance-box" style={{ marginTop: 8 }}>
                  <strong>Reviewer Tip:</strong> Company hiring teams review your problem-solving narrative and evidence files directly. Make sure your proof highlights key technical decisions and measurable outcomes.
                </div>
              </div>
            </div>

            {/* Right Pane: Proof Picker & Submission Form */}
            <div className="challenge-split-right">
              <form className="challenge-section-card" onSubmit={handleSubmit}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h2>{submission ? "Update Your Submission" : "Submit Your Proof"}</h2>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsSubmitting(false)}>
                    Back to brief
                  </button>
                </div>

                {/* Step 1: Proof Selection */}
                <div>
                  <label className="field" style={{ marginBottom: 8 }}>
                    <span>Select a Proof from your Portfolio</span>
                  </label>
                  <div className="proof-selector-grid">
                    {userProofs.map(p => {
                      const issues = proofAttachIssues(p);
                      const blocked = issues.length > 0;
                      return (
                        <div
                          key={p.id}
                          className={`proof-selectable-card ${selectedProofId === p.id ? "selected" : ""}`}
                          style={{ cursor: blocked ? "not-allowed" : "pointer", opacity: blocked ? 0.65 : 1 }}
                          {...buttonLikeProps(() => setSelectedProofId(p.id), { pressed: selectedProofId === p.id, disabled: blocked })}
                        >
                          <div>
                            <strong>{p.title || "Untitled proof"}</strong>
                            <p className="subtle" style={{ fontSize: 12, margin: "2px 0 0" }}>
                              {blocked
                                ? `Finish this proof first: ${issues.join(", ")}.`
                                : `${p.skills.slice(0, 3).map(s => s.name).join(", ")} · ${p.files.length} evidence file(s)`}
                            </p>
                          </div>
                          {selectedProofId === p.id && <CheckCircle2 size={20} color="#2563eb" />}
                        </div>
                      );
                    })}
                  </div>

                  {!userProofs.length && (
                    <div style={{ padding: "16px", background: "#f8fafc", borderRadius: 8, marginTop: 8 }}>
                      <p style={{ margin: 0, fontSize: 13 }}>You don&apos;t have any proofs yet.</p>
                    </div>
                  )}

                  <div style={{ marginTop: 10, fontSize: 13 }}>
                    Want to start fresh?{" "}
                    <Link
                      href={`/user/proofs/new?challengeId=${selectedChallenge.id}&challengeTitle=${encodeURIComponent(selectedChallenge.title)}&challengeCompany=${encodeURIComponent(selectedChallenge.company.displayName)}`}
                      className="text-link"
                    >
                      Create a new proof for this challenge →
                    </Link>
                  </div>
                </div>

                {/* Step 2: Submission Note */}
                <label className="field">
                  <span>Submission Note / Executive Summary</span>
                  <textarea
                    className="textarea"
                    rows={4}
                    maxLength={2000}
                    placeholder="Briefly highlight your approach, any tools utilized, and the rationale behind your solution..."
                    value={submissionNote}
                    onChange={e => setSubmissionNote(e.target.value)}
                  />
                  <span className="subtle" style={{ fontSize: 12 }}>{submissionNote.length}/2000 characters</span>
                </label>

                {/* Step 3: Explicit Consent */}
                <label className="deliverable-checkbox-item" style={{ background: "#f1f5f9", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    required
                    checked={shareConsent}
                    onChange={e => setShareConsent(e.target.checked)}
                  />
                  <span style={{ fontSize: 13, lineHeight: 1.5 }}>
                    I agree to share a snapshot of this proof and its attached evidence with <strong>{selectedChallenge.company.displayName}</strong> for challenge evaluation, even if the proof is marked unlisted or private.
                  </span>
                </label>

                {/* Actions */}
                <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                  <button
                    className="btn btn-primary"
                    disabled={busy || !selectedProofId || !shareConsent || !allDelivered}
                    type="submit"
                  >
                    {busy ? "Saving submission…" : submission ? "Update submission" : "Submit to challenge"}
                  </button>
                  {!allDelivered && <small className="subtle" role="status">Tick every item in the deliverables checklist to submit.</small>}
                  {!submission && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void saveDraft()}>Save draft</button>}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsSubmitting(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          /* B5: Challenge Detail Normal Mode */
          <>
            {/* Hero Section with Live Countdown */}
            <div className="challenge-detail-hero">
              {selectedChallenge.coverUrl && <img className="challenge-card-cover" src={selectedChallenge.coverUrl} alt={selectedChallenge.title + " cover"} />}
              <div className="challenge-detail-main">
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className={`challenge-format-tag ${selectedChallenge.format === "SPRINT" ? "challenge-format-sprint" : ""}`}>
                    {selectedChallenge.format === "SPRINT" ? "48h Sprint" : "Standard Challenge"}
                  </span>
                  <span className={`badge ${statusInfo.color}`}>{statusInfo.label}</span>
                  {submission && <span className="badge badge-success">✓ You submitted</span>}
                </div>
                <h1>{selectedChallenge.title}</h1>
                <p style={{ margin: "4px 0 16px", color: "#64748b", fontSize: 16 }}>
                  Hosted by <strong>{selectedChallenge.company.displayName}</strong>
                </p>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
                  {isLive && pastDeadline && (
                    <span className="badge badge-warning" style={{ padding: "8px 16px", fontSize: 13 }}>Deadline passed · submissions are locked</span>
                  )}
                  {isLive && !pastDeadline && (
                    <button
                      className="btn btn-primary"
                      onClick={() => setIsSubmitting(true)}
                    >
                      <Zap size={18} /> {submission ? "Edit Your Submission" : "Submit to Challenge"}
                    </button>
                  )}
                  {!isLive && !isCompleted && statusInfo.label === "Upcoming" && (
                    <button className="btn btn-secondary" disabled={busy} aria-pressed={isInterested} onClick={() => void toggleInterest()}>
                      <Bookmark size={18} fill={isInterested ? "currentColor" : "none"} />
                      {isInterested ? "Notifications on" : "Notify me when open"}
                    </button>
                  )}
                  {["UPCOMING", "LIVE"].includes(selectedChallenge.status) && !isJoined && (
                    <button className="btn btn-secondary" disabled={busy} onClick={() => void joinChallenge()}>
                      <CheckCircle2 size={18} /> Join challenge
                    </button>
                  )}
                  {isJoined && <span className="badge badge-info">Joined</span>}
                  <ReportButton targetType="CHALLENGE" targetId={selectedChallenge.id} label="Report this challenge" />
                  {(() => {
                    const standing = mine.find(row => row.challengeId === selectedChallenge.id);
                    if (!standing || standing.participation === "JOINED") return null;
                    const label = standing.participation === "WINNER" && standing.winnerRank ? `Winner · #${standing.winnerRank}` : standing.participation.split("_").map(w => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
                    return <span className={"badge " + (standing.participation === "WINNER" ? "badge-success" : "badge-info")}>Your status: {label}</span>;
                  })()}
                  {!isLive && !isCompleted && statusInfo.label === "Judging" && (
                    <span className="badge badge-warning" style={{ padding: "8px 16px", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      Submissions closed · {selectedChallenge.resultsDelayed ? "Results delayed" : "Judging in progress"}
                    </span>
                  )}
                  {isCompleted && (
                    <button
                      className="btn btn-primary"
                      onClick={() => setDetailTab("WINNERS")}
                    >
                      <Trophy size={18} /> View Winners & Results
                    </button>
                  )}
                </div>
              </div>

              {/* Countdown Widget */}
              <div className="challenge-countdown-card">
                <div className="countdown-label">
                  {countdown.isExpired ? "Challenge Finished" : "Time Remaining to Submit"}
                </div>
                <div className="countdown-blocks">
                  <div className="countdown-unit">
                    <div className="countdown-number">{countdown.days}</div>
                    <div className="countdown-text">Days</div>
                  </div>
                  <div className="countdown-unit">
                    <div className="countdown-number">{countdown.hours}</div>
                    <div className="countdown-text">Hours</div>
                  </div>
                  <div className="countdown-unit">
                    <div className="countdown-number">{countdown.minutes}</div>
                    <div className="countdown-text">Mins</div>
                  </div>
                  <div className="countdown-unit">
                    <div className="countdown-number">{countdown.seconds}</div>
                    <div className="countdown-text">Secs</div>
                  </div>
                </div>
                {selectedChallenge.deadline && (
                  <p style={{ fontSize: 11, color: "#94a3b8", margin: "12px 0 0" }}>
                    Deadline: {new Date(selectedChallenge.deadline).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            {/* 4 Tabs Navigation */}
            <div className="challenge-nav-tabs">
              <button
                className={`challenge-nav-tab ${detailTab === "BRIEF" ? "active" : ""}`}
                onClick={() => setDetailTab("BRIEF")}
              >
                Challenge Brief
              </button>
              <button
                className={`challenge-nav-tab ${detailTab === "RESOURCES" ? "active" : ""}`}
                onClick={() => setDetailTab("RESOURCES")}
              >
                Resources ({selectedChallenge.resources?.length ?? 0})
              </button>
              <button
                className={`challenge-nav-tab ${detailTab === "EVALUATION" ? "active" : ""}`}
                onClick={() => setDetailTab("EVALUATION")}
              >
                Evaluation Criteria
              </button>
              {(isCompleted || (selectedChallenge.winners && selectedChallenge.winners.length > 0)) && (
                <button
                  className={`challenge-nav-tab ${detailTab === "WINNERS" ? "active" : ""}`}
                  onClick={() => setDetailTab("WINNERS")}
                >
                  Winners & Results
                </button>
              )}
            </div>

            {/* Tab 1: Brief */}
            {detailTab === "BRIEF" && (
              <div className="challenge-section-card">
                <div>
                  <h2>Challenge Objective</h2>
                  <p style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{selectedChallenge.brief.objective}</p>
                </div>

                <div>
                  <h3>Detailed Requirements</h3>
                  <p style={{ whiteSpace: "pre-wrap" }}>{selectedChallenge.brief.requirements}</p>
                </div>

                <div>
                  <h3>Deliverables Required</h3>
                  <div className="deliverables-checklist" style={{ marginTop: 8 }}>
                    {deliverablesList.map((item, idx) => (
                      <div key={idx} className="deliverable-checkbox-item">
                        <FileCheck size={18} color="#2563eb" style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedChallenge.brief.skills?.length > 0 && (
                  <div>
                    <h3>Relevant Skills & Tools</h3>
                    <div className="tag-row" style={{ marginTop: 8 }}>
                      {selectedChallenge.brief.skills.map((s, i) => (
                        <span key={i} className="tag">{s}</span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedChallenge.brief.rewards?.length > 0 && (
                  <div>
                    <h3>Rewards & Perks</h3>
                    <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                      {selectedChallenge.brief.rewards.map(r => (
                        <div key={r.rank} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "#f8fafc", borderRadius: 8 }}>
                          <Trophy size={18} color={r.rank === 1 ? "#f59e0b" : "#8b5cf6"} />
                          <div>
                            <strong>Rank {r.rank}: {r.label}</strong>
                            {r.amount ? ` · ${r.currency} ${r.amount.toLocaleString()}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Resources */}
            {detailTab === "RESOURCES" && (
              <div className="challenge-section-card">
                <h2>Challenge Resources & Datasets</h2>
                <p className="subtle">Files and reference material provided by {selectedChallenge.company.displayName}:</p>
                <div style={{ display: "grid", gap: 12 }}>
                  <MediaGallery files={selectedChallenge.resources ?? []} />
                  {!selectedChallenge.resources?.length && (
                    <p className="subtle">No additional external resources specified. All details are contained in the brief.</p>
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Evaluation Criteria Guidance */}
            {detailTab === "EVALUATION" && (
              <div className="challenge-section-card">
                <h2>Evaluation Criteria & Guidance</h2>
                <div className="guidance-box">
                  <strong>Holistic Qualitative Assessment:</strong> Submissions are evaluated by company engineering, product, or business leaders. Companies look for sound judgment, structured methodology, clarity of thinking, and tangible evidence. No automated scorecards or arbitrary point systems are used.
                </div>

                <h3>Key Evaluation Dimensions</h3>
                <ul style={{ paddingLeft: 20, lineHeight: 1.8 }}>
                  {selectedChallenge.brief.criteria?.map((crit, idx) => (
                    <li key={idx} style={{ marginBottom: 8 }}>
                      <strong>{crit}</strong>
                    </li>
                  ))}
                  {!selectedChallenge.brief.criteria?.length && (
                    <>
                      <li><strong>Problem Understanding & Framing:</strong> How accurately and thoughtfully the challenge was dissected.</li>
                      <li><strong>Technical / Functional Rigor:</strong> Execution quality, correct architecture, and tool mastery.</li>
                      <li><strong>Evidence & Documentation:</strong> Clear proof files, accessible repos, or working prototypes demonstrating real work.</li>
                      <li><strong>Business Impact & Feasibility:</strong> Practicality and innovation of the recommended solution.</li>
                    </>
                  )}
                </ul>
              </div>
            )}

            {/* Tab 4: Winners & Results */}
            {detailTab === "WINNERS" && (
              <div className="challenge-section-card">
                <h2>Challenge Results & Winners</h2>
                <p className="subtle">Finalists and winners announced by {selectedChallenge.company.displayName}:</p>
                <div className="winners-grid">
                  {selectedChallenge.winners?.map(w => (
                    <div key={w.rank} className={`winner-card ${w.rank === 1 ? "rank-1" : "rank-2"}`}>
                      <div className={`winner-badge-pill ${w.rank === 1 ? "gold" : "violet"}`}>
                        <Trophy size={14} /> {w.rank === 1 ? "Winner" : `Finalist (Rank ${w.rank})`}
                      </div>
                      <h3 style={{ margin: "0 0 6px" }}>{w.builderName}</h3>
                      <p style={{ margin: "0 0 10px", fontSize: 14, color: "#334155" }}>
                        Proof: <strong>{w.proofTitle}</strong>
                      </p>
                    </div>
                  ))}
                  {!selectedChallenge.winners?.length && (
                    <p className="subtle">Winners have not been announced yet. The company review team is currently evaluating submissions.</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // ==========================================
  // B4: CHALLENGES LIST VIEW
  // ==========================================
  return (
    <div className="live-challenges">
      <PageHeader
        eyebrow="Challenges & Sprints"
        title="Solve real briefs. Prove your skills."
        description="Work on authentic company problems, demonstrate how you think, and get shortlisted directly by hiring teams."
      />

      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {success && <p role="status" className="notice notice-success">{success}</p>}

      {invites.length > 0 && (
        <section className="card card-pad" style={{ marginBottom: 18 }}>
          <div className="section-heading">
            <div>
              <div className="eyebrow">Private invitations</div>
              <h2 style={{ margin: "4px 0" }}>You&apos;re invited to {invites.length} challenge{invites.length === 1 ? "" : "s"}</h2>
            </div>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {invites.map(invitation => (
              <div key={invitation.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "12px 0", borderTop: "1px solid #e2e8f0" }}>
                <div>
                  <strong>{invitation.challenge.title}</strong>
                  <p className="tiny" style={{ margin: "4px 0 0" }}>{invitation.challenge.company.displayName}{invitation.challenge.deadline ? ` · Deadline ${new Date(invitation.challenge.deadline).toLocaleDateString()}` : ""}</p>
                  {invitation.message && <p className="subtle" style={{ margin: "6px 0 0" }}>{invitation.message}</p>}
                </div>
                <div className="actions">
                  <Link className="btn btn-secondary btn-sm" href={`/user/challenges/${invitation.challenge.id}`}>View</Link>
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => respondToInvite(invitation, "DECLINED")}>Decline</button>
                  <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => respondToInvite(invitation, "ACCEPTED")}>Accept</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tabs and Filters Bar */}
      <div className="challenge-tabs-bar">
        <div className="challenge-status-tabs">
          {(["ALL", "LIVE", "UPCOMING", "RESULTS", "JOINED"] as const).map(tab => (
            <button
              key={tab}
              className={`challenge-tab-btn ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab === "ALL" ? "All Challenges" : tab === "LIVE" ? "Live Now" : tab === "UPCOMING" ? "Upcoming" : tab === "RESULTS" ? "Results" : "Saved / Joined"}
            </button>
          ))}
        </div>

        <div className="challenge-filters-row">
          <div className="challenge-search-box">
            <Search size={16} color="#94a3b8" />
            <input
              placeholder="Search challenges or companies…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="challenge-select"
            aria-label="Filter by domain"
            value={selectedDomain}
            onChange={e => setSelectedDomain(e.target.value)}
          >
            <option value="ALL">All Domains</option>
            <option value="Marketing">Marketing</option>
            <option value="Finance">Finance</option>
            <option value="Programming">Programming</option>
          </select>

          <select
            className="challenge-select"
            aria-label="Filter by format"
            value={selectedFormat}
            onChange={e => setSelectedFormat(e.target.value)}
          >
            <option value="ALL">All Formats</option>
            <option value="STANDARD">Standard Challenge</option>
            <option value="SPRINT">48h Sprint</option>
          </select>
        </div>
      </div>

      {activeTab === "ALL" && !searchQuery && selectedDomain === "ALL" && selectedFormat === "ALL" && (() => {
        const soon = challenges
          .filter(c => c.status === "LIVE" && c.deadline && new Date(c.deadline).getTime() > Date.now())
          .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())[0];
        if (!soon) return null;
        const left = Math.ceil((new Date(soon.deadline!).getTime() - Date.now()) / 86400000);
        return (
          <Link href={`/user/challenges/${soon.id}`} className="challenge-spotlight">
            <span className="badge badge-success">Closing soon</span>
            <strong>{soon.title}</strong>
            <span>{soon.company.displayName} · {left <= 1 ? "closes within a day" : `${left} days left`}</span>
            <span className="text-link">View brief →</span>
          </Link>
        );
      })()}

      {/* Challenges Grid */}
      <div className="challenges-grid">
        {filteredChallenges.map(c => {
          const statusInfo = getChallengeStatusInfo(c);
          const isSaved = bookmarks.items.some(b => b.id === c.id);

          return (
            <article className="challenge-card" key={c.id}>
              <div>
                <div className="challenge-card-header">
                  <div className="challenge-company-info">
                    <div className="challenge-company-avatar">
                      {c.company.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <strong style={{ fontSize: 13, color: "#475569" }}>{c.company.displayName}</strong>
                      <div className="challenge-meta-row" style={{ marginTop: 2 }}>
                        <span className={`challenge-format-tag ${c.format === "SPRINT" ? "challenge-format-sprint" : ""}`}>
                          {c.format === "SPRINT" ? "48h Sprint" : "Standard"}
                        </span>
                        <span className={`badge ${statusInfo.color}`} style={{ padding: "2px 8px", fontSize: 11 }}>
                          {statusInfo.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    className="live-icon"
                    aria-label={isSaved ? "Unsave challenge" : "Save challenge"}
                    disabled={!!bookmarks.busy}
                    onClick={() => bookmarks.toggle(c.id, `/challenges/${c.id}`)}
                  >
                    <Bookmark size={18} fill={isSaved ? "currentColor" : "none"} />
                  </button>
                </div>

                <h2 className="challenge-card-title">
                  <Link href={`/user/challenges/${c.id}`}>{c.title}</Link>
                </h2>

                <p className="challenge-objective">{c.brief?.objective}</p>

                {c.brief?.skills?.length > 0 && (
                  <div className="tag-row" style={{ marginBottom: 12 }}>
                    {c.brief.skills.slice(0, 3).map((s, i) => (
                      <span key={i} className="tag">{s}</span>
                    ))}
                  </div>
                )}
              </div>

              <div className="challenge-card-footer">
                <div className="challenge-timer-badge">
                  {statusInfo.isLive && <span className="challenge-timer-dot" />}
                  <Clock size={13} /> {statusInfo.timeText}
                  <span className="tiny" style={{ marginLeft: 8 }}>{(c as { _count?: { participants?: number } })._count?.participants ?? c.participantCount ?? 0} joined</span>
                </div>
                {c.status === "UPCOMING" && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={notifyIds.includes(c.id)}
                    onClick={async () => {
                      try {
                        await apiClient(`/challenges/${c.id}/interest`, { method: "PUT" });
                        setNotifyIds(old => [...old, c.id]);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not turn on notifications.");
                      }
                    }}
                  >
                    {notifyIds.includes(c.id) ? "Notifications on" : "Notify me"}
                  </button>
                )}

                <Link className="btn btn-secondary btn-sm" href={`/user/challenges/${c.id}`}>
                  View brief <ChevronRight size={14} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {!filteredChallenges.length && (
        <div style={{ textAlign: "center", padding: "60px 20px", background: "#f8fafc", borderRadius: 16 }}>
          <Trophy size={42} color="#94a3b8" style={{ margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: 18, color: "#1e293b", margin: "0 0 6px" }}>No challenges found</h3>
          <p className="subtle" style={{ margin: "0 0 16px" }}>
            {searchQuery || selectedDomain !== "ALL" || selectedFormat !== "ALL" || activeTab !== "ALL"
              ? "Try adjusting your filters or search terms."
              : "No active challenges are live right now. Check back soon for new briefs."}
          </p>
          {(searchQuery || selectedDomain !== "ALL" || selectedFormat !== "ALL" || activeTab !== "ALL") && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setActiveTab("ALL");
                setSelectedDomain("ALL");
                setSelectedFormat("ALL");
                setSearchQuery("");
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}
