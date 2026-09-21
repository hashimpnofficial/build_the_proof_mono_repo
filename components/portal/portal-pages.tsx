"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, Fragment } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Folder,
  Globe,
  Heart,
  Image as ImageIcon,
  Info,
  Link2,
  Lock,
  MapPin as MapPinIcon,
  MoreVertical,
  Play,
  Plus,
  Search,
  Send,
  Trophy,
  UploadCloud,
  User as UserIcon,
  Users,
  X,
  Zap,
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
  if (page === "challenges")
    return <UserChallenges profile={profile} data={data} />;
  if (page === "applications") return <MyApplications data={data} />;
  if (page === "bookmarks") return <UserBookmarks profile={profile} data={data} />;
  if (page === "settings") return <SettingsPage profile={profile} />;
  return <Unknown />;
}

function statusLabel(status: string) {
  return formatEnumLabel(status);
}

function EcommercePreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "linear-gradient(135deg, #090d16 0%, #0f172a 100%)" }}>
      <span className="pb-card-bookmark-btn" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      {/* Code / UI Mockup visual */}
      <div style={{ position: "absolute", inset: 12, borderRadius: 8, background: "#050811", border: "1px solid #1e293b", overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ height: 16, background: "#0f172a", display: "flex", alignItems: "center", padding: "0 8px", gap: 4 }}>
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#ef4444" }} />
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#f59e0b" }} />
          <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#10b981" }} />
        </div>
        <div style={{ padding: 8, display: "flex", gap: 8, flex: 1 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ width: "45%", height: 4, borderRadius: 2, background: "#38bdf8", opacity: 0.8 }} />
            <div style={{ width: "70%", height: 4, borderRadius: 2, background: "#818cf8", opacity: 0.7 }} />
            <div style={{ width: "60%", height: 4, borderRadius: 2, background: "#334155" }} />
            <div style={{ width: "85%", height: 4, borderRadius: 2, background: "#334155" }} />
            <div style={{ width: "40%", height: 4, borderRadius: 2, background: "#c084fc", opacity: 0.8 }} />
          </div>
          <div style={{ width: 44, borderRadius: 4, background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)", border: "1px solid #334155", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ width: 14, height: 14, borderRadius: 3, background: "#0ea5e9", opacity: 0.6 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function BrandIdentityPreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "linear-gradient(135deg, #faf4eb 0%, #f4eae0 100%)" }}>
      <span className="pb-card-bookmark-btn dark-icon" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
        {/* Ivory RIVAH Box */}
        <div style={{ width: 88, height: 58, background: "#ffffff", borderRadius: 8, boxShadow: "0 8px 16px -4px rgba(180, 83, 9, 0.15), 0 2px 4px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", border: "1px solid #fde68a" }}>
          <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: "0.14em", color: "#ea580c", fontFamily: "sans-serif" }}>RIVAH</span>
          <span style={{ fontSize: 7, fontWeight: 600, letterSpacing: "0.08em", color: "#9a3412", opacity: 0.75, marginTop: 1 }}>STUDIO</span>
        </div>
        {/* Dark Complementary Box */}
        <div style={{ width: 48, height: 48, background: "#1c1917", borderRadius: 6, transform: "rotate(-6deg)", boxShadow: "0 6px 12px rgba(0,0,0,0.18)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 12, height: 12, borderRadius: "50%", border: "2px solid #ea580c" }} />
        </div>
      </div>
    </div>
  );
}

function FitnessAppPreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)" }}>
      <span className="pb-card-bookmark-btn dark-icon" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center" }}>
        {/* Mobile Screen 1 */}
        <div style={{ width: 56, height: 76, background: "#ffffff", borderRadius: 8, border: "1px solid #cbd5e1", boxShadow: "0 4px 10px rgba(99, 102, 241, 0.12)", padding: 6, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ width: 14, height: 4, borderRadius: 2, background: "#3b82f6" }} />
          <div style={{ width: "100%", height: 16, borderRadius: 4, background: "#eff6ff", border: "1px solid #dbeafe" }} />
          <div style={{ display: "flex", gap: 3, marginTop: 2 }}>
            <div style={{ flex: 1, height: 22, borderRadius: 3, background: "#f8fafc", border: "1px solid #e2e8f0" }} />
            <div style={{ flex: 1, height: 22, borderRadius: 3, background: "#f8fafc", border: "1px solid #e2e8f0" }} />
          </div>
        </div>
        {/* Mobile Screen 2 */}
        <div style={{ width: 56, height: 76, background: "#ffffff", borderRadius: 8, border: "1px solid #cbd5e1", boxShadow: "0 4px 10px rgba(99, 102, 241, 0.12)", padding: 6, display: "flex", flexDirection: "column", gap: 4, transform: "translateY(-4px)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#60a5fa" }} />
            <div style={{ width: 16, height: 4, borderRadius: 2, background: "#94a3b8" }} />
          </div>
          <div style={{ width: "100%", height: 24, borderRadius: 4, background: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)", marginTop: 2 }} />
          <div style={{ width: "70%", height: 4, borderRadius: 2, background: "#cbd5e1", marginTop: "auto" }} />
        </div>
      </div>
    </div>
  );
}

function SocialMediaPreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "linear-gradient(135deg, #090d16 0%, #1e1b4b 100%)" }}>
      <span className="pb-card-bookmark-btn" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "0 18px", gap: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 110 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#f8fafc", lineHeight: 1.25 }}>Good Ideas</span>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#93c5fd", lineHeight: 1.25 }}>Create</span>
          <span style={{ fontSize: 10, fontWeight: 600, color: "#c7d2fe", lineHeight: 1.25 }}>Opportunities</span>
        </div>
        {/* Mobile mockup */}
        <div style={{ width: 50, height: 80, background: "#020617", borderRadius: 8, border: "2px solid #334155", boxShadow: "0 6px 14px rgba(0,0,0,0.4)", padding: 4, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ width: 12, height: 3, borderRadius: 2, background: "#475569", margin: "0 auto 2px" }} />
          <div style={{ width: "100%", height: 26, borderRadius: 4, background: "#1e293b", border: "1px solid #334155" }} />
          <div style={{ width: "80%", height: 3, borderRadius: 2, background: "#60a5fa" }} />
          <div style={{ width: "60%", height: 3, borderRadius: 2, background: "#475569" }} />
        </div>
      </div>
    </div>
  );
}

function ProductPrototypePreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "#f8fafc" }}>
      <span className="pb-card-bookmark-btn dark-icon" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      <div style={{ width: "88%", height: 86, background: "#ffffff", borderRadius: 8, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.04)", display: "flex", overflow: "hidden" }}>
        {/* Sidebar */}
        <div style={{ width: 34, background: "#f1f5f9", borderRight: "1px solid #e2e8f0", padding: "8px 4px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ width: 10, height: 10, borderRadius: 3, background: "#3b82f6", margin: "0 auto 4px" }} />
          <div style={{ width: "100%", height: 3, borderRadius: 1.5, background: "#cbd5e1" }} />
          <div style={{ width: "70%", height: 3, borderRadius: 1.5, background: "#cbd5e1" }} />
        </div>
        {/* Main Content Area with Bar Chart */}
        <div style={{ flex: 1, padding: 8, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ width: 40, height: 4, borderRadius: 2, background: "#94a3b8" }} />
            <div style={{ width: 16, height: 4, borderRadius: 2, background: "#cbd5e1" }} />
          </div>
          {/* Chart Bars */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 42, paddingBottom: 2 }}>
            <div style={{ flex: 1, height: "45%", background: "#bae6fd", borderRadius: "2px 2px 0 0" }} />
            <div style={{ flex: 1, height: "70%", background: "#38bdf8", borderRadius: "2px 2px 0 0" }} />
            <div style={{ flex: 1, height: "95%", background: "#0284c7", borderRadius: "2px 2px 0 0" }} />
            <div style={{ flex: 1, height: "60%", background: "#38bdf8", borderRadius: "2px 2px 0 0" }} />
            <div style={{ flex: 1, height: "80%", background: "#0369a1", borderRadius: "2px 2px 0 0" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function VideoEditingPreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "linear-gradient(135deg, #18181b 0%, #27272a 100%)" }}>
      <span className="pb-card-bookmark-btn" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      {/* City/studio background texture */}
      <div style={{ position: "absolute", inset: 0, opacity: 0.35, backgroundImage: "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
      {/* Central Play Button */}
      <div style={{ position: "relative", zIndex: 2, width: 44, height: 44, borderRadius: "50%", background: "rgba(0, 0, 0, 0.65)", border: "1.5px solid rgba(255, 255, 255, 0.4)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 6px 16px rgba(0,0,0,0.5)" }}>
        <Play size={16} fill="#ffffff" color="#ffffff" style={{ marginLeft: 2 }} />
      </div>
    </div>
  );
}

function MarketingCaseStudyPreview() {
  return (
    <div className="pb-proof-preview-container" style={{ background: "#f8fafc" }}>
      <span className="pb-card-bookmark-btn dark-icon" aria-label="Bookmark">
        <Bookmark size={15} />
      </span>
      {/* Clean Document Case Study Card */}
      <div style={{ width: "88%", height: 90, background: "#ffffff", borderRadius: 8, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", padding: "10px 14px", display: "flex", flexDirection: "column", gap: 5 }}>
        <span style={{ fontSize: 10, fontWeight: 750, color: "#2563eb", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Case Study
        </span>
        <span style={{ fontSize: 11.5, fontWeight: 750, color: "#0f172a", lineHeight: 1.35 }}>
          How We Increased User Engagement by 300%
        </span>
      </div>
    </div>
  );
}

function UserDashboard({ data, profile }: DataProfileProps) {
  const firstName = profile?.name ? profile.name.split(" ")[0] : "Hashim";

  return (
    <>
      {/* 1. Hero Banner: What will you create today ? */}
      <section className="pb-hero">
        <div className="pb-hero-backdrop">
          <div className="pb-hero-blob-1" />
          <div className="pb-hero-blob-2" />
          <div className="pb-hero-blob-3" />
        </div>

        <div className="pb-hero-content">
          <span className="pb-hero-greeting">
            Good Morning, {firstName} 👋
          </span>
          <h1 className="pb-hero-title">
            What will you
            <br />
            <span className="pb-hero-highlight">create</span> today ?
          </h1>
          <p className="pb-hero-desc">
            Turn your skills into real opportunities. Create, showcase and get discovered.
          </p>
        </div>

        <div className="pb-hero-visual">
          {/* Handwritten script note on left with curved arrow */}
          <div className="pb-hero-doodle-left">
            <span className="pb-hero-script-1">
              Build{"\n"}Showcase{"\n"}Get Discovered
            </span>
            <svg
              className="pb-hero-arrow"
              width="46"
              height="28"
              viewBox="0 0 46 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4 6C16 4 30 10 38 22M38 22L30 21M38 22L41 14"
                stroke="#1e293b"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Floating tilted card */}
          <Link href="/user/proofs/new" className="pb-hero-card">
            <div className="pb-hero-card-preview">
              <div className="pb-hero-card-preview-bg" />
              <div className="pb-hero-card-top">
                <span className="pb-hero-card-title">E-Commerce Landing Page</span>
                <span className="pb-badge-verified">
                  <Check size={9} strokeWidth={3} />
                  Verified
                </span>
              </div>
              <div className="pb-hero-card-code-lines">
                <div className="pb-hero-code-line" style={{ width: "45%", background: "#38bdf8" }} />
                <div className="pb-hero-code-line" style={{ width: "70%", background: "#818cf8" }} />
                <div className="pb-hero-code-line" style={{ width: "55%" }} />
              </div>
            </div>
            <div className="pb-hero-card-tags">
              <span className="pb-tag-pill">UI/UX</span>
              <span className="pb-tag-pill">Web Design</span>
              <span className="pb-tag-pill">Figma</span>
            </div>
            <div className="pb-hero-card-footer">
              <div className="pb-stat-group">
                <span className="pb-stat-item">
                  <Eye size={12} /> 1.2K
                </span>
                <span className="pb-stat-item">
                  <Heart size={12} /> 124
                </span>
              </div>
              <Bookmark size={13} />
            </div>
          </Link>

          {/* Handwritten script note on right */}
          <div className="pb-hero-doodle-right">
            Real Skills{"\n"}Real Projects{"\n"}Real Opportunities
            <div className="pb-hero-doodle-marks">
              <div className="pb-hero-doodle-mark" />
              <div className="pb-hero-doodle-mark" />
              <div className="pb-hero-doodle-mark" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Action Cards (5 Cards) */}
      <section className="pb-quick-actions">
        {/* Card 1: Purple - Create proof */}
        <Link href="/user/proofs/new" className="pb-action-card pb-action-card-purple">
          <div className="pb-action-icon-box">
            <FileText size={20} strokeWidth={2} />
          </div>
          <div className="pb-action-info">
            <h3 className="pb-action-title">Create proof</h3>
            <p className="pb-action-sub">Turn your work into a credible proof.</p>
          </div>
          <span className="pb-action-arrow-btn">
            <ArrowRight size={14} strokeWidth={2.2} />
          </span>
        </Link>

        {/* Card 2: Green - Opportunities */}
        <Link href="/user/opportunities" className="pb-action-card pb-action-card-green">
          <div className="pb-action-icon-box">
            <Folder size={20} strokeWidth={2} />
          </div>
          <div className="pb-action-info">
            <h3 className="pb-action-title">Opportunities</h3>
            <p className="pb-action-sub">Find internships, jobs and collaborations.</p>
          </div>
          <span className="pb-action-arrow-btn">
            <ArrowRight size={14} strokeWidth={2.2} />
          </span>
        </Link>

        {/* Card 3: Amber - Take a Challenge */}
        <Link href="/user/opportunities" className="pb-action-card pb-action-card-amber">
          <div className="pb-action-icon-box">
            <Zap size={20} strokeWidth={2} />
          </div>
          <div className="pb-action-info">
            <h3 className="pb-action-title">Take a Challenge</h3>
            <p className="pb-action-sub">Solve real-world problems and showcase your skills.</p>
          </div>
          <span className="pb-action-arrow-btn">
            <ArrowRight size={14} strokeWidth={2.2} />
          </span>
        </Link>

        {/* Card 4: Pink - Find Companies */}
        <Link href="/user/opportunities" className="pb-action-card pb-action-card-pink">
          <div className="pb-action-icon-box">
            <Users size={20} strokeWidth={2} />
          </div>
          <div className="pb-action-info">
            <h3 className="pb-action-title">Find Companies</h3>
            <p className="pb-action-sub">Get noticed by companies hiring on real work.</p>
          </div>
          <span className="pb-action-arrow-btn">
            <ArrowRight size={14} strokeWidth={2.2} />
          </span>
        </Link>

        {/* Card 5: Blue - Profile Creation */}
        <Link href="/user/settings" className="pb-action-card pb-action-card-blue">
          <div className="pb-action-icon-box">
            <UserIcon size={20} strokeWidth={2} />
          </div>
          <div className="pb-action-info">
            <h3 className="pb-action-title">Profile Creation</h3>
            <p className="pb-action-sub">Get help to set up a standout profile.</p>
          </div>
          <span className="pb-action-arrow-btn">
            <ArrowRight size={14} strokeWidth={2.2} />
          </span>
        </Link>
      </section>

      {/* 3. Your Recent Proofs Section */}
      <section className="pb-proofs-section">
        <div className="pb-section-header">
          <h2 className="pb-section-title">Your Recent Proofs</h2>
          <Link className="pb-view-all-link" href="/user/proofs">
            View all <ArrowRight size={14} strokeWidth={2.2} />
          </Link>
        </div>

        <div className="pb-proofs-grid">
          {/* Card 1: + Create Proof Dashed Action */}
          <Link href="/user/proofs/new" className="pb-create-proof-card">
            <span className="pb-create-plus-circle">
              <Plus size={26} strokeWidth={2.2} />
            </span>
            <span className="pb-create-title">Create Proof</span>
            <p className="pb-create-desc">
              Upload your work, add details and showcase it to the world.
            </p>
          </Link>

          {/* Card 2: E-commerce Landing Page */}
          <Link href="/user/proofs" className="pb-proof-card">
            <EcommercePreview />
            <div className="pb-proof-card-body">
              <h3 className="pb-proof-title">E-commerce Landing Page</h3>
              <div className="pb-proof-tags">
                <span className="pb-tag-pill">UI/UX</span>
                <span className="pb-tag-pill">Web Design</span>
                <span className="pb-tag-pill">Figma</span>
              </div>
              <div className="pb-proof-stats-row">
                <div className="pb-stat-group">
                  <span className="pb-stat-item">
                    <Eye size={13} /> 1.2K
                  </span>
                  <span className="pb-stat-item">
                    <Heart size={13} /> 124
                  </span>
                </div>
                <Bookmark size={14} />
              </div>
              <div className="pb-proof-footer-time">Updated 2 days ago</div>
            </div>
          </Link>

          {/* Card 3: Brand Identity System */}
          <Link href="/user/proofs" className="pb-proof-card">
            <BrandIdentityPreview />
            <div className="pb-proof-card-body">
              <h3 className="pb-proof-title">Brand Identity System</h3>
              <div className="pb-proof-tags">
                <span className="pb-tag-pill">Branding</span>
                <span className="pb-tag-pill">Design</span>
                <span className="pb-tag-pill">Creative</span>
              </div>
              <div className="pb-proof-stats-row">
                <div className="pb-stat-group">
                  <span className="pb-stat-item">
                    <Eye size={13} /> 2.4K
                  </span>
                  <span className="pb-stat-item">
                    <Heart size={13} /> 210
                  </span>
                </div>
                <Bookmark size={14} />
              </div>
              <div className="pb-proof-footer-time">Updated 5 days ago</div>
            </div>
          </Link>

          {/* Card 4: Fitness App UI Design */}
          <Link href="/user/proofs" className="pb-proof-card">
            <FitnessAppPreview />
            <div className="pb-proof-card-body">
              <h3 className="pb-proof-title">Fitness App UI Design</h3>
              <div className="pb-proof-tags">
                <span className="pb-tag-pill">UI/UX</span>
                <span className="pb-tag-pill">Product Design</span>
                <span className="pb-tag-pill">Figma</span>
              </div>
              <div className="pb-proof-stats-row">
                <div className="pb-stat-group">
                  <span className="pb-stat-item">
                    <Eye size={13} /> 3.6K
                  </span>
                  <span className="pb-stat-item">
                    <Heart size={13} /> 318
                  </span>
                </div>
                <Bookmark size={14} />
              </div>
              <div className="pb-proof-footer-time">Updated 1 week ago</div>
            </div>
          </Link>
        </div>
      </section>

      {/* 4. Bottom Opportunity Banner */}
      <section className="pb-opportunity-banner">
        <div className="pb-banner-left">
          <div className="pb-banner-icon-circle">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className="pb-banner-copy">
            <h3 className="pb-banner-title">
              Keep creating. Bigger opportunities are closer than you think.
            </h3>
            <p className="pb-banner-subtitle">
              Showcase your work, get verified and get discovered by top companies.
            </p>
          </div>
        </div>
        <Link href="/user/opportunities" className="pb-banner-btn">
          <span>View Opportunities</span>
          <ArrowRight size={15} strokeWidth={2.2} />
        </Link>
      </section>
    </>
  );
}

function UserProofs({ data }: DataProfileProps) {
  return (
    <>
      {/* 1. Hero Banner: Turn your work into proof. */}
      <section className="pb-hero">
        <div className="pb-hero-backdrop">
          <div className="pb-hero-blob-1" />
          <div className="pb-hero-blob-2" />
          <div className="pb-hero-blob-3" />
        </div>

        <div className="pb-hero-content">
          <span className="pb-hero-greeting" style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
            My Proofs
          </span>
          <h1 className="pb-hero-title">
            Turn your work
            <br />
            into <span className="pb-hero-highlight">proof.</span>
          </h1>
          <p className="pb-hero-desc">
            Upload your work, document your process and showcase your skills to the world.
          </p>
        </div>

        <div className="pb-hero-visual">
          {/* Fanned layered document sheets with foreground white card */}
          <div className="pb-fanned-cards-wrap">
            <div className="pb-fanned-sheet pb-fanned-sheet-1" />
            <div className="pb-fanned-sheet pb-fanned-sheet-2" />
            <div className="pb-fanned-sheet pb-fanned-sheet-3" />
            <div className="pb-fanned-sheet pb-fanned-sheet-4" />

            <div className="pb-white-doc-card">
              <div className="pb-doc-icon-box">
                <FileText size={18} strokeWidth={2.4} />
              </div>
              <div className="pb-doc-card-text">
                Create{"\n"}Showcase{"\n"}Get Discovered
              </div>
            </div>
          </div>

          {/* Handwritten script note on far right */}
          <div className="pb-hero-doodle-right">
            Real Skills{"\n"}Real Projects{"\n"}Real Opportunities
            <div className="pb-hero-doodle-marks">
              <div className="pb-hero-doodle-mark" />
              <div className="pb-hero-doodle-mark" />
              <div className="pb-hero-doodle-mark" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Toolbar with Search Icon and Sort Dropdown */}
      <div className="pb-proofs-toolbar">
        <button type="button" className="pb-toolbar-search-btn" aria-label="Search proofs">
          <Search size={16} strokeWidth={2.2} />
        </button>
        <button type="button" className="pb-toolbar-sort-btn">
          <span>Latest</span>
          <ChevronDown size={14} strokeWidth={2} />
        </button>
      </div>

      {/* 3. Proofs Grid (4 columns x 2 rows) */}
      <section className="pb-proofs-grid">
        {/* Row 1, Card 1: + Create Proof */}
        <Link href="/user/proofs/new" className="pb-create-proof-card">
          <span className="pb-create-plus-circle">
            <Plus size={26} strokeWidth={2.2} />
          </span>
          <span className="pb-create-title">Create Proof</span>
          <p className="pb-create-desc">
            Upload your work, add details and showcase it to the world.
          </p>
        </Link>

        {/* Row 1, Card 2: E-commerce Landing Page */}
        <Link href="/user/proofs/proof-1" className="pb-proof-card">
          <EcommercePreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">E-commerce Landing Page</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">UI/UX</span>
              <span className="pb-tag-pill">Web Design</span>
              <span className="pb-tag-pill">Figma</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 2 days ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 1, Card 3: Brand Identity System */}
        <Link href="/user/proofs/proof-2" className="pb-proof-card">
          <BrandIdentityPreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Brand Identity System</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">Branding</span>
              <span className="pb-tag-pill">Design</span>
              <span className="pb-tag-pill">Creative</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 5 days ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 1, Card 4: Fitness App UI Design */}
        <Link href="/user/proofs/proof-3" className="pb-proof-card">
          <FitnessAppPreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Fitness App UI Design</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">UI/UX</span>
              <span className="pb-tag-pill">Product Design</span>
              <span className="pb-tag-pill">Figma</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 1 week ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 2, Card 5: Social Media Campaign */}
        <Link href="/user/proofs/proof-4" className="pb-proof-card">
          <SocialMediaPreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Social Media Campaign</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">Marketing</span>
              <span className="pb-tag-pill">Content</span>
              <span className="pb-tag-pill">Social Media</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 1 week ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 2, Card 6: Product Prototype */}
        <Link href="/user/proofs/proof-5" className="pb-proof-card">
          <ProductPrototypePreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Product Prototype</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">Product</span>
              <span className="pb-tag-pill">No-Code</span>
              <span className="pb-tag-pill">Prototype</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 1 week ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 2, Card 7: Video Editing Project */}
        <Link href="/user/proofs/proof-6" className="pb-proof-card">
          <VideoEditingPreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Video Editing Project</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">Video</span>
              <span className="pb-tag-pill">Editing</span>
              <span className="pb-tag-pill">Creative</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 2 weeks ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>

        {/* Row 2, Card 8: Marketing Case Study */}
        <Link href="/user/proofs/proof-7" className="pb-proof-card">
          <MarketingCaseStudyPreview />
          <div className="pb-proof-card-body">
            <h3 className="pb-proof-title">Marketing Case Study</h3>
            <div className="pb-proof-tags">
              <span className="pb-tag-pill">Strategy</span>
              <span className="pb-tag-pill">Research</span>
              <span className="pb-tag-pill">Marketing</span>
            </div>
            <div className="pb-proof-footer-row">
              <span className="pb-proof-footer-time">Updated 2 weeks ago</span>
              <button className="pb-proof-more-dots" type="button" aria-label="More options">
                <MoreVertical size={15} />
              </button>
            </div>
          </div>
        </Link>
      </section>

      {/* 4. Bottom Opportunity Banner with Trophy Icon */}
      <section className="pb-opportunity-banner">
        <div className="pb-banner-left">
          <div className="pb-banner-trophy-circle">
            <Trophy size={28} strokeWidth={2} />
          </div>
          <div className="pb-banner-copy">
            <h3 className="pb-banner-title">
              Keep creating. Bigger opportunities are closer than you think.
            </h3>
            <p className="pb-banner-subtitle">
              Showcase your work, get verified and get discovered by top companies.
            </p>
          </div>
        </div>
        <Link href="/user/opportunities" className="pb-banner-btn">
          <span>Explore Opportunities</span>
          <ArrowRight size={15} strokeWidth={2.2} />
        </Link>
      </section>
    </>
  );
}

function ProofForm({ data }: DataProfileProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // Step 1: Basic Information
  const [title, setTitle] = useState("");
  const [proofType, setProofType] = useState("Project");
  const [shortDesc, setShortDesc] = useState("");
  const [role, setRole] = useState("");
  const [contribution, setContribution] = useState("");
  const [clientType, setClientType] = useState("");
  const [clientName, setClientName] = useState("");
  const [duration, setDuration] = useState("");

  // Step 2: Upload Your Work & Evidence
  const [evidenceTitle, setEvidenceTitle] = useState("");
  const [evidenceDesc, setEvidenceDesc] = useState("");
  const [hasEvidence, setHasEvidence] = useState(false);

  // Step 3: Tell Your Story
  const [problem, setProblem] = useState("");
  const [approach, setApproach] = useState("");
  const [solution, setSolution] = useState("");
  const [results, setResults] = useState("");
  const [outcomes, setOutcomes] = useState("");

  // Step 4: Skills & Tools
  const [skills, setSkills] = useState<string[]>(["UI/UX", "Product Design", "Research"]);
  const [skillInput, setSkillInput] = useState("");
  const [tools, setTools] = useState<string[]>(["Figma", "Notion", "Google Analytics"]);
  const [toolInput, setToolInput] = useState("");
  const [techMethods, setTechMethods] = useState("");
  const [skillsTouched, setSkillsTouched] = useState(false);

  // Step 5: Visibility
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [visibilityTouched, setVisibilityTouched] = useState(false);

  // Dynamic Checklist calculation matching reference
  const hasBasicInfo = Boolean(title.trim() && role.trim());
  const hasContribution = Boolean(contribution.trim());
  const hasUploadedWork = Boolean(hasEvidence || evidenceTitle.trim() || evidenceDesc.trim());
  const hasStory = Boolean(problem.trim() || approach.trim() || solution.trim());
  const hasOutcomes = Boolean(results.trim() || outcomes.trim());
  const hasSkillsTools = Boolean(skillsTouched);
  const hasVisibility = Boolean(visibilityTouched);
  const hasReviewed = Boolean(hasBasicInfo && hasContribution && hasStory && hasUploadedWork);

  const checklistItems = [
    { label: "Add basic information", done: hasBasicInfo },
    { label: "Add your contribution", done: hasContribution },
    { label: "Upload your work", done: hasUploadedWork },
    { label: "Tell your story", done: hasStory },
    { label: "Add results / outcomes", done: hasOutcomes },
    { label: "Add skills & tools", done: hasSkillsTools },
    { label: "Set visibility", done: hasVisibility },
    { label: "Review and publish", done: hasReviewed },
  ];

  const completedCount = checklistItems.filter((item) => item.done).length;

  function removeSkill(skillToRemove: string) {
    setSkillsTouched(true);
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  }

  function handleSkillKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && skillInput.trim()) {
      e.preventDefault();
      setSkillsTouched(true);
      if (!skills.includes(skillInput.trim())) {
        setSkills((prev) => [...prev, skillInput.trim()]);
      }
      setSkillInput("");
    }
  }

  function removeTool(toolToRemove: string) {
    setSkillsTouched(true);
    setTools((prev) => prev.filter((t) => t !== toolToRemove));
  }

  function handleToolKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && toolInput.trim()) {
      e.preventDefault();
      setSkillsTouched(true);
      if (!tools.includes(toolInput.trim())) {
        setTools((prev) => [...prev, toolInput.trim()]);
      }
      setToolInput("");
    }
  }

  async function handleSave(publish: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const defaultTitle = title.trim() || "E-commerce Landing Page";
      const payload: ProofFormInput = {
        title: defaultTitle,
        summary: shortDesc.trim() || "A visual showcase of my recent work and deliverables.",
        description: [
          problem ? `### Problem / Challenge\n${problem}` : "",
          approach ? `### Approach / Process\n${approach}` : "",
          solution ? `### Solution\n${solution}` : "",
          results ? `### Results / Impact\n${results}` : "",
          outcomes ? `### Key Outcomes\n${outcomes}` : "",
        ]
          .filter(Boolean)
          .join("\n\n") || "Detailed showcase demonstrating professional skills and project deliverables.",
        skillCategoryId: data.skillCategories[0]?.id || "cat-1",
        skillIds: data.skills.slice(0, 3).map((s) => s.id),
      };
      const proof = await createProof(payload);
      router.push(`/user/proofs/${proof.id}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save proof");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Hero Banner matching mockup */}
      <section className="pb-hero" aria-label="Create Proof Hero">
        <div className="pb-hero-backdrop">
          <div className="pb-hero-blob-1" />
          <div className="pb-hero-blob-2" />
          <div className="pb-hero-blob-3" />
        </div>

        <div className="pb-hero-content">
          <span style={{ fontSize: 13.5, fontWeight: 750, color: "#0f172a", display: "inline-block", marginBottom: 6 }}>
            Create Your Proof
          </span>
          <h1 className="pb-hero-title" style={{ fontSize: "clamp(30px, 3.2vw, 42px)", lineHeight: 1.15, margin: "0 0 12px" }}>
            Show what you can <span className="pb-hero-highlight">do.</span><br />
            Unlock what’s <span style={{ color: "#10b981" }}>next.</span>
          </h1>
          <p className="pb-hero-desc">
            Turn your work into credible evidence and get discovered<br />
            by companies, mentors and opportunities.
          </p>
        </div>

        <div className="pb-hero-visual">
          {/* Fanned layered sheets */}
          <div className="pb-fanned-cards-wrap">
            <div className="pb-fanned-sheet pb-fanned-sheet-1" style={{ background: "#7dd3fc" }} />
            <div className="pb-fanned-sheet pb-fanned-sheet-2" style={{ background: "#fca5a5" }} />
            <div className="pb-fanned-sheet pb-fanned-sheet-3" style={{ background: "#86efac" }} />
            <div className="pb-white-doc-card" style={{ width: 142, height: 168 }}>
              <div className="pb-doc-icon-box">
                <FileText size={18} strokeWidth={2.4} />
              </div>
              <div className="pb-doc-card-text">
                {"Create\nShowcase\nGet Discovered"}
              </div>
            </div>
          </div>

          {/* Handwritten script on the right */}
          <div className="pb-hero-doodle-right" style={{ fontSize: 22, lineHeight: 1.2 }}>
            {"Build\nYour Future\nwith Proof"}
            <div className="pb-hero-doodle-marks" style={{ marginTop: 8 }}>
              <span className="pb-hero-doodle-mark" />
              <span className="pb-hero-doodle-mark" />
              <span className="pb-hero-doodle-mark" />
            </div>
          </div>
        </div>
      </section>

      {/* Action Bar Header */}
      <div className="pb-create-action-bar">
        <Link href="/user/proofs" className="pb-back-btn">
          <ArrowLeft size={16} strokeWidth={2.4} />
          <span>Back to My Proofs</span>
        </Link>
        <div className="pb-action-btn-group">
          <button
            type="button"
            className="pb-btn-draft"
            onClick={() => handleSave(false)}
            disabled={busy}
          >
            Save as Draft
          </button>
          <button
            type="button"
            className="pb-btn-publish"
            onClick={() => handleSave(true)}
            disabled={busy}
          >
            {busy ? "Publishing…" : "Publish Proof"}
          </button>
        </div>
      </div>

      {message && (
        <div style={{ padding: "10px 16px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fee2e2", color: "#dc2626", fontSize: 13, fontWeight: 600 }}>
          {message}
        </div>
      )}

      {/* Two-Column Form and Widgets Layout */}
      <div className="pb-create-layout">
        {/* Left Column: 5 Form Steps */}
        <div className="pb-create-form-col">
          {/* Step 1: Basic Information */}
          <div className="pb-step-card">
            <div className="pb-step-header">
              <div className="pb-step-num">1</div>
              <div className="pb-step-header-text">
                <h2 className="pb-step-title">Basic Information</h2>
                <p className="pb-step-subtitle">Add the essential details about your proof.</p>
              </div>
            </div>

            <div className="pb-field-row">
              <div className="pb-field">
                <label className="pb-label">
                  Title <span className="pb-req">*</span>
                </label>
                <input
                  type="text"
                  className="pb-input"
                  placeholder="e.g. E-commerce Landing Page"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="pb-field">
                <label className="pb-label">
                  Proof Type <span className="pb-req">*</span>
                </label>
                <div className="pb-select-wrap">
                  <Folder size={16} className="pb-input-prefix-icon" />
                  <select
                    className="pb-select"
                    value={proofType}
                    onChange={(e) => setProofType(e.target.value)}
                  >
                    <option value="Project">Project</option>
                    <option value="Case Study">Case Study</option>
                    <option value="Design System">Design System</option>
                    <option value="Code Repository">Code Repository</option>
                    <option value="Campaign">Campaign</option>
                    <option value="Research">Research</option>
                  </select>
                  <ChevronDown size={14} className="pb-select-chevron" />
                </div>
              </div>
            </div>

            <div className="pb-field-full">
              <label className="pb-label">
                Short Description <span className="pb-req">*</span>
              </label>
              <div className="pb-textarea-wrap">
                <textarea
                  className="pb-textarea"
                  maxLength={200}
                  rows={3}
                  placeholder="Briefly describe what this proof is about..."
                  value={shortDesc}
                  onChange={(e) => setShortDesc(e.target.value)}
                />
                <span className="pb-char-counter">{shortDesc.length}/200</span>
              </div>
            </div>

            <div className="pb-field-row">
              <div className="pb-field">
                <label className="pb-label">
                  Your Role <span className="pb-req">*</span>
                </label>
                <input
                  type="text"
                  className="pb-input"
                  placeholder="e.g. UI/UX Designer"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                />
              </div>

              <div className="pb-field">
                <label className="pb-label">
                  My Contribution <span className="pb-req">*</span>
                  <Info size={14} className="pb-info-icon" />
                </label>
                <input
                  type="text"
                  className="pb-input"
                  placeholder="What exactly did you do in this work?"
                  value={contribution}
                  onChange={(e) => setContribution(e.target.value)}
                />
              </div>
            </div>

            <div className="pb-field-row">
              <div className="pb-field">
                <label className="pb-label">
                  Client / Organization
                  <Info size={14} className="pb-info-icon" />
                </label>
                <div className="pb-compound-input">
                  <div className="pb-compound-select-wrap">
                    <select
                      className="pb-compound-select"
                      value={clientType}
                      onChange={(e) => setClientType(e.target.value)}
                    >
                      <option value="">Select type</option>
                      <option value="Company">Company</option>
                      <option value="Client">Client</option>
                      <option value="Startup">Startup</option>
                      <option value="Personal">Personal</option>
                      <option value="Academic">Academic</option>
                    </select>
                    <ChevronDown size={12} className="pb-select-chevron" />
                  </div>
                  <input
                    type="text"
                    className="pb-input"
                    placeholder="e.g. Company / Client name"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                </div>
                <small className="pb-helper-text">
                  Select who this work was created for. You can keep it private if needed.
                </small>
              </div>

              <div className="pb-field">
                <label className="pb-label">Project Duration</label>
                <div className="pb-input-icon-wrap">
                  <Calendar size={16} className="pb-input-prefix-icon" />
                  <input
                    type="text"
                    className="pb-input"
                    placeholder="e.g. Jan 2024 – Mar 2024"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Step 2: Upload Your Work */}
          <div className="pb-step-card">
            <div className="pb-step-header">
              <div className="pb-step-num">2</div>
              <div className="pb-step-header-text">
                <h2 className="pb-step-title">Upload Your Work</h2>
                <p className="pb-step-subtitle">Add images, videos, files or links that showcase your proof.</p>
              </div>
            </div>

            {/* Dropzone */}
            <div
              className="pb-dropzone"
              onClick={() => setHasEvidence(true)}
            >
              <UploadCloud size={34} strokeWidth={1.8} className="pb-drop-icon" />
              <span className="pb-drop-title">
                Drag &amp; drop files here or <span className="pb-drop-highlight">click to upload</span>
              </span>
              <span className="pb-drop-subtitle">
                Supports images, videos, PDFs and more (Max 100MB per file)
              </span>
            </div>

            {/* 4 Action Buttons Row */}
            <div className="pb-upload-methods-grid">
              <button
                type="button"
                className="pb-upload-method-btn"
                onClick={() => setHasEvidence(true)}
              >
                <FileText size={17} color="#475569" strokeWidth={2} />
                <span>Upload File</span>
              </button>

              <button
                type="button"
                className="pb-upload-method-btn"
                onClick={() => setHasEvidence(true)}
              >
                <Link2 size={17} color="#475569" strokeWidth={2} />
                <span>Add Link</span>
              </button>

              <button
                type="button"
                className="pb-upload-method-btn"
                onClick={() => setHasEvidence(true)}
              >
                <span style={{ color: "#ef4444", display: "flex", alignItems: "center" }}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                  </svg>
                </span>
                <span>Embed Video</span>
              </button>

              <button
                type="button"
                className="pb-upload-method-btn"
                onClick={() => setHasEvidence(true)}
              >
                <svg width="17" height="17" viewBox="0 0 87.3 78" fill="none">
                  <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/>
                  <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44C.4 49.9 0 51.45 0 53h27.5z" fill="#00ac47"/>
                  <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 10.15z" fill="#ea4335"/>
                  <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.95 0H34.35c-1.55 0-3.1.4-4.45 1.2z" fill="#00832d"/>
                  <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.45 1.2h50.9c1.55 0 3.1-.4 4.45-1.2z" fill="#2684fc"/>
                  <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25l16.15 28h27.5c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/>
                </svg>
                <span>Add from Drive</span>
              </button>
            </div>

            {/* Evidence Details */}
            <div className="pb-evidence-details-box">
              <span className="pb-evidence-section-title">
                Evidence Details <span style={{ fontWeight: 400, color: "#64748b" }}>(for each file/link)</span>
              </span>
              <div className="pb-field-row">
                <div className="pb-field">
                  <label className="pb-label">Evidence Title</label>
                  <input
                    type="text"
                    className="pb-input"
                    placeholder="e.g. Homepage Design"
                    value={evidenceTitle}
                    onChange={(e) => setEvidenceTitle(e.target.value)}
                  />
                </div>
                <div className="pb-field">
                  <label className="pb-label">What this demonstrates</label>
                  <textarea
                    className="pb-textarea"
                    rows={2}
                    placeholder="Explain what this file shows..."
                    value={evidenceDesc}
                    onChange={(e) => setEvidenceDesc(e.target.value)}
                  />
                </div>
              </div>
              <button
                type="button"
                className="pb-add-evidence-btn"
                onClick={() => setHasEvidence(true)}
              >
                <Plus size={15} strokeWidth={2.4} />
                <span>Add Another Evidence</span>
              </button>
            </div>
          </div>

          {/* Step 3: Tell Your Story */}
          <div className="pb-step-card">
            <div className="pb-step-header">
              <div className="pb-step-num">3</div>
              <div className="pb-step-header-text">
                <h2 className="pb-step-title">Tell Your Story</h2>
                <p className="pb-step-subtitle">Showcase your process, thinking and outcomes.</p>
              </div>
            </div>

            <div className="pb-story-grid">
              <div className="pb-field">
                <label className="pb-label">Problem / Challenge</label>
                <textarea
                  className="pb-textarea"
                  rows={3}
                  placeholder="What problem were you trying to solve?"
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                />
              </div>

              <div className="pb-field">
                <label className="pb-label">Your Approach / Process</label>
                <textarea
                  className="pb-textarea"
                  rows={3}
                  placeholder="How did you approach the problem? What steps did you take?"
                  value={approach}
                  onChange={(e) => setApproach(e.target.value)}
                />
              </div>

              <div className="pb-field">
                <label className="pb-label">Solution</label>
                <textarea
                  className="pb-textarea"
                  rows={3}
                  placeholder="What did you create or deliver?"
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                />
              </div>

              <div className="pb-field">
                <label className="pb-label">Results / Impact</label>
                <textarea
                  className="pb-textarea"
                  rows={3}
                  placeholder="What was the outcome? (e.g. metrics, feedback, learnings)"
                  value={results}
                  onChange={(e) => setResults(e.target.value)}
                />
              </div>
            </div>

            <div className="pb-field-full">
              <label className="pb-label">
                Key Outcomes <span style={{ fontWeight: 400, color: "#64748b" }}>(optional)</span>
              </label>
              <input
                type="text"
                className="pb-input"
                placeholder="e.g. Increased conversion by 18%, Got 500+ users, Positive client feedback"
                value={outcomes}
                onChange={(e) => setOutcomes(e.target.value)}
              />
            </div>
          </div>

          {/* Step 4: Skills & Tools */}
          <div className="pb-step-card">
            <div className="pb-step-header">
              <div className="pb-step-num">4</div>
              <div className="pb-step-header-text">
                <h2 className="pb-step-title">Skills &amp; Tools</h2>
                <p className="pb-step-subtitle">Add the skills and tools used in this proof.</p>
              </div>
            </div>

            <div className="pb-field-row">
              <div className="pb-field">
                <label className="pb-label">
                  Skills <span className="pb-req">*</span>
                </label>
                <input
                  type="text"
                  className="pb-input"
                  placeholder="Search or add skills (e.g. UI/UX, Marketing)"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={handleSkillKeyDown}
                />
                <div className="pb-tags-container">
                  {skills.map((s) => (
                    <span key={s} className="pb-tag-pill-item">
                      {s}
                      <button
                        type="button"
                        onClick={() => removeSkill(s)}
                        className="pb-tag-remove"
                        aria-label={`Remove ${s}`}
                      >
                        <X size={13} strokeWidth={2.4} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="pb-field">
                <label className="pb-label">Tools Used</label>
                <input
                  type="text"
                  className="pb-input"
                  placeholder="Search or add tools (e.g. Figma, Notion)"
                  value={toolInput}
                  onChange={(e) => setToolInput(e.target.value)}
                  onKeyDown={handleToolKeyDown}
                />
                <div className="pb-tags-container">
                  {tools.map((t) => (
                    <span key={t} className="pb-tag-pill-item">
                      {t}
                      <button
                        type="button"
                        onClick={() => removeTool(t)}
                        className="pb-tag-remove"
                        aria-label={`Remove ${t}`}
                      >
                        <X size={13} strokeWidth={2.4} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pb-field-full">
              <label className="pb-label">
                Technologies / Methods <span style={{ fontWeight: 400, color: "#64748b" }}>(optional)</span>
              </label>
              <input
                type="text"
                className="pb-input"
                placeholder="e.g. HTML, React, Agile, User Research"
                value={techMethods}
                onChange={(e) => setTechMethods(e.target.value)}
              />
            </div>
          </div>

          {/* Step 5: Visibility & Settings */}
          <div className="pb-step-card">
            <div className="pb-step-header">
              <div className="pb-step-num">5</div>
              <div className="pb-step-header-text">
                <h2 className="pb-step-title">Visibility &amp; Settings</h2>
                <p className="pb-step-subtitle">Choose who can see your proof.</p>
              </div>
            </div>

            <div className="pb-field-full">
              <label className="pb-label">
                Visibility <span className="pb-req">*</span>
              </label>
              <div className="pb-visibility-grid">
                {/* Public Card */}
                <div
                  className={`pb-visibility-card ${visibility === "public" ? "selected" : ""}`}
                  onClick={() => {
                    setVisibility("public");
                    setVisibilityTouched(true);
                  }}
                >
                  <div className="pb-visibility-radio">
                    {visibility === "public" && <Check size={12} strokeWidth={3} />}
                  </div>
                  <div className="pb-visibility-body">
                    <div className="pb-visibility-title-row">
                      <Globe size={15} color="#0066FF" />
                      <span>Public</span>
                    </div>
                    <span className="pb-visibility-desc">
                      Visible to everyone. Can be discovered by companies and opportunities.
                    </span>
                  </div>
                </div>

                {/* Unlisted Card */}
                <div
                  className={`pb-visibility-card ${visibility === "unlisted" ? "selected" : ""}`}
                  onClick={() => {
                    setVisibility("unlisted");
                    setVisibilityTouched(true);
                  }}
                >
                  <div className="pb-visibility-radio">
                    {visibility === "unlisted" && <Check size={12} strokeWidth={3} />}
                  </div>
                  <div className="pb-visibility-body">
                    <div className="pb-visibility-title-row">
                      <Link2 size={15} color="#64748b" />
                      <span>Unlisted</span>
                    </div>
                    <span className="pb-visibility-desc">
                      Visible only to people with the link.
                    </span>
                  </div>
                </div>

                {/* Private Card */}
                <div
                  className={`pb-visibility-card ${visibility === "private" ? "selected" : ""}`}
                  onClick={() => {
                    setVisibility("private");
                    setVisibilityTouched(true);
                  }}
                >
                  <div className="pb-visibility-radio">
                    {visibility === "private" && <Check size={12} strokeWidth={3} />}
                  </div>
                  <div className="pb-visibility-body">
                    <div className="pb-visibility-title-row">
                      <Lock size={15} color="#64748b" />
                      <span>Private</span>
                    </div>
                    <span className="pb-visibility-desc">
                      Visible only to you.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="pb-form-bottom-bar">
            <Link href="/user/proofs" className="pb-btn-cancel">
              Cancel
            </Link>
            <div className="pb-action-btn-group">
              <button
                type="button"
                className="pb-btn-draft"
                onClick={() => handleSave(false)}
                disabled={busy}
              >
                Save as Draft
              </button>
              <button
                type="button"
                className="pb-btn-publish"
                onClick={() => handleSave(true)}
                disabled={busy}
              >
                {busy ? "Publishing…" : "Publish Proof"}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Sticky Widgets */}
        <aside className="pb-create-widgets-col" aria-label="Proof Form Summary">
          {/* Widget 1: Preview Card */}
          <div className="pb-widget-card">
            <h3 className="pb-widget-title">Preview</h3>
            <div className="pb-preview-thumb-box">
              <ImageIcon size={38} strokeWidth={1.4} />
            </div>
            <div className="pb-preview-meta">
              <h4 className="pb-preview-title">{title.trim() || "Your Proof Title"}</h4>
              <p className="pb-preview-desc">
                {shortDesc.trim() || "A short description will appear here..."}
              </p>
              <div className="pb-preview-tags">
                <span className="pb-preview-badge">
                  <Folder size={12} />
                  <span>{proofType}</span>
                </span>
                <span className="pb-preview-badge">
                  {role.trim() || "UI/UX Designer"}
                </span>
              </div>
              <div className="pb-preview-date">
                <Calendar size={13} />
                <span>{duration.trim() || "Jan 2024 – Mar 2024"}</span>
              </div>
            </div>
          </div>

          {/* Widget 2: Completion Checklist */}
          <div className="pb-widget-card">
            <div className="pb-checklist-header">
              <h3 className="pb-widget-title">Completion Checklist</h3>
              <span className="pb-checklist-count">{completedCount}/8</span>
            </div>
            <div className="pb-checklist-items">
              {checklistItems.map((item) => (
                <div key={item.label} className="pb-checklist-row">
                  <span className={`pb-check-circle ${item.done ? "completed" : ""}`}>
                    {item.done && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Widget 3: Tips for a Great Proof */}
          <div className="pb-widget-card">
            <h3 className="pb-tips-header">
              <span>💡</span> Tips for a Great Proof
            </h3>
            <div className="pb-tips-list">
              {[
                "Use a clear and specific title",
                "Show your process, not just the final result",
                "Add real visuals, links or files",
                "Highlight measurable outcomes",
                "Be honest and authentic",
                "Get verified for more credibility",
              ].map((tip) => (
                <div key={tip} className="pb-tip-row">
                  <Check size={14} strokeWidth={2.6} className="pb-tip-check" />
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Widget 4: Promotional Card */}
          <div className="pb-promo-card-gradient">
            <div className="pb-promo-circles">
              <svg width="40" height="20" viewBox="0 0 40 20" fill="none">
                <circle cx="10" cy="10" r="8" fill="#f43f5e" opacity="0.8" />
                <circle cx="20" cy="10" r="8" fill="#f59e0b" opacity="0.85" />
                <circle cx="30" cy="10" r="8" fill="#06b6d4" opacity="0.8" />
              </svg>
            </div>
            <h4 className="pb-promo-title">
              Great work<br />leads to great opportunities.
            </h4>
            <p className="pb-promo-desc">
              Showcase your skills, Get discovered. Build your future.
            </p>
            <div className="pb-promo-bottom-row">
              <div className="pb-promo-bar" />
              <div className="pb-promo-shapes">
                <svg width="60" height="34" viewBox="0 0 60 34" fill="none">
                  <polygon points="10,34 30,12 50,34" fill="#06b6d4" opacity="0.8" />
                  <polygon points="34,34 46,20 58,34" fill="#10b981" opacity="0.75" />
                  <polygon points="2,34 16,18 28,34" fill="#f59e0b" opacity="0.8" />
                </svg>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

function FeaturedEarthVisual() {
  return (
    <div className="pb-featured-art-wrap">
      <svg width="150" height="150" viewBox="0 0 150 150" fill="none">
        <defs>
          <radialGradient id="earth-ocean-glow" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="35%" stopColor="#0284c7" />
            <stop offset="75%" stopColor="#0369a1" />
            <stop offset="100%" stopColor="#082f49" />
          </radialGradient>
          <linearGradient id="featured-leaf-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#86efac" />
            <stop offset="40%" stopColor="#22c55e" />
            <stop offset="100%" stopColor="#15803d" />
          </linearGradient>
          <filter id="globe-glow-filter" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="8" stdDeviation="14" floodColor="#0284c7" floodOpacity="0.45" />
          </filter>
        </defs>
        {/* Atmospheric halo */}
        <circle cx="75" cy="75" r="54" fill="none" stroke="rgba(56, 189, 248, 0.4)" strokeWidth="3" />
        {/* Blue ocean globe */}
        <circle cx="75" cy="75" r="52" fill="url(#earth-ocean-glow)" filter="url(#globe-glow-filter)" />
        {/* Green Continents / Landmasses */}
        <path d="M52 46C58 40 68 38 72 42C75 46 80 44 84 47C90 51 94 61 90 67C86 73 78 71 76 75C74 79 68 83 64 79C60 75 52 81 48 75C44 69 49 52 52 46Z" fill="#15803d" opacity="0.95" />
        <path d="M84 64C90 60 98 62 102 68C104 72 100 78 96 80C92 82 86 78 84 74C82 70 82 66 84 64Z" fill="#16a34a" opacity="0.9" />
        <path d="M58 88C62 84 70 86 72 90C74 94 68 100 64 98C60 96 56 92 58 88Z" fill="#22c55e" opacity="0.9" />
        {/* Soft clouds */}
        <path d="M46 58C56 54 68 56 76 52C84 48 92 52 98 56" stroke="rgba(255,255,255,0.45)" strokeWidth="4" strokeLinecap="round" />
        <path d="M42 72C50 68 62 72 70 68" stroke="rgba(255,255,255,0.35)" strokeWidth="3" strokeLinecap="round" />
        {/* Lush green leaf wrapping globe */}
        <path d="M36 100C30 76 42 46 64 34C78 26 94 30 100 40C98 56 86 76 70 88C56 98 44 104 36 100Z" fill="url(#featured-leaf-grad)" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.35))" />
        {/* Leaf spine & veins */}
        <path d="M38 98C52 82 68 64 86 44" stroke="#dcfce7" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <path d="M54 78C62 74 68 76 72 74" stroke="#dcfce7" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        <path d="M66 66C74 62 80 64 84 62" stroke="#dcfce7" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      </svg>
    </div>
  );
}

function SustainablePackagingThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(135deg, #f7f3ec 0%, #ece4d6 100%)" }}>
      <div style={{ position: "relative", width: 140, height: 120, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {/* Monstera leaf on left */}
        <svg width="60" height="90" viewBox="0 0 60 90" fill="none" style={{ position: "absolute", left: -10, bottom: 0, opacity: 0.9 }}>
          <path d="M10 80C14 50 28 30 50 15C52 35 44 55 36 68C28 80 18 86 10 80Z" fill="#15803d" />
          <path d="M12 76C24 64 34 46 44 26" stroke="#86efac" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        {/* Kraft Paper Tote Bag */}
        <div style={{ width: 86, height: 96, background: "#d4b896", borderRadius: "4px 4px 10px 10px", boxShadow: "0 8px 18px -4px rgba(80, 50, 20, 0.25)", position: "relative", display: "flex", flexDirection: "column", alignItems: "center", border: "1px solid #c2a17a" }}>
          {/* Handles */}
          <div style={{ width: 40, height: 24, border: "3px solid #b89369", borderRadius: "16px 16px 0 0", marginTop: -20, borderBottom: "none" }} />
          {/* Label */}
          <div style={{ marginTop: 14, width: 44, height: 28, background: "#ffffff", borderRadius: 4, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,0.06)" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#16a34a", display: "block" }} />
            <span style={{ width: 24, height: 3, borderRadius: 2, background: "#64748b", marginTop: 4 }} />
          </div>
        </div>
        {/* Smartphone mockup */}
        <div style={{ position: "absolute", right: -6, bottom: 6, width: 48, height: 82, background: "#0f172a", borderRadius: 8, border: "2px solid #334155", boxShadow: "0 8px 16px rgba(0,0,0,0.3)", display: "flex", flexDirection: "column", alignItems: "center", padding: 4, overflow: "hidden" }}>
          <div style={{ width: 14, height: 2, borderRadius: 1, background: "#64748b", marginBottom: 4 }} />
          <div style={{ width: "100%", height: 32, borderRadius: 4, background: "linear-gradient(135deg, #15803d, #22c55e)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: 7, fontWeight: 800, color: "#ffffff" }}>ECO</span>
          </div>
          <div style={{ width: "80%", height: 3, borderRadius: 2, background: "#475569", marginTop: 6 }} />
          <div style={{ width: "60%", height: 3, borderRadius: 2, background: "#334155", marginTop: 3 }} />
        </div>
        {/* Green leaf on top right */}
        <svg width="45" height="60" viewBox="0 0 45 60" fill="none" style={{ position: "absolute", right: -18, top: 0, opacity: 0.85 }}>
          <path d="M40 10C30 25 25 40 15 55C10 40 16 25 24 16C30 8 36 6 40 10Z" fill="#22c55e" />
        </svg>
      </div>
    </div>
  );
}

function AIStudyAssistantThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(135deg, #090d16 0%, #0d1527 100%)" }}>
      <div style={{ position: "relative", width: 154, height: 112, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {/* Screen Bezel */}
        <div style={{ width: 138, height: 86, background: "#050811", borderRadius: "8px 8px 0 0", border: "2px solid #1e293b", position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: "0 0 20px rgba(56, 189, 248, 0.15)" }}>
          <div style={{ position: "absolute", inset: 0, opacity: 0.25, backgroundImage: "radial-gradient(#38bdf8 1px, transparent 1px)", backgroundSize: "8px 8px" }} />
          <span style={{ fontSize: 13.5, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.01em", textShadow: "0 2px 8px rgba(0, 102, 255, 0.6)" }}>
            Build with AI
          </span>
          <div style={{ display: "flex", gap: 3, marginTop: 6 }}>
            <span style={{ width: 12, height: 3, borderRadius: 2, background: "#38bdf8" }} />
            <span style={{ width: 20, height: 3, borderRadius: 2, background: "#818cf8" }} />
            <span style={{ width: 8, height: 3, borderRadius: 2, background: "#c084fc" }} />
          </div>
        </div>
        {/* Laptop Base */}
        <div style={{ width: 154, height: 8, background: "linear-gradient(180deg, #334155 0%, #1e293b 100%)", borderRadius: "0 0 8px 8px", boxShadow: "0 6px 14px rgba(0,0,0,0.5)" }}>
          <div style={{ width: 24, height: 2, background: "#64748b", margin: "1px auto 0", borderRadius: 1 }} />
        </div>
      </div>
    </div>
  );
}

function SocialImpactCampaignThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(135deg, #6b21a8 0%, #8b5cf6 50%, #c084fc 100%)" }}>
      <div style={{ position: "relative", width: 140, height: 120, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", width: 90, height: 90, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.2) 0%, transparent 70%)" }} />
        <div style={{ width: 72, height: 110, background: "#ffffff", borderRadius: 12, boxShadow: "0 12px 24px -4px rgba(76, 29, 149, 0.4)", display: "flex", flexDirection: "column", padding: 6, gap: 5, border: "2px solid #e9d5ff" }}>
          <div style={{ width: 20, height: 3, borderRadius: 2, background: "#9333ea", alignSelf: "center", marginBottom: 2 }} />
          <div style={{ width: "100%", height: 32, borderRadius: 6, background: "linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)", display: "flex", flexDirection: "column", padding: 4 }}>
            <span style={{ width: "50%", height: 3, borderRadius: 2, background: "#ffffff", opacity: 0.9 }} />
            <span style={{ width: "35%", height: 2.5, borderRadius: 2, background: "#ffffff", opacity: 0.6, marginTop: 3 }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <div style={{ height: 18, borderRadius: 4, background: "#f3e8ff" }} />
            <div style={{ height: 18, borderRadius: 4, background: "#f3e8ff" }} />
          </div>
          <div style={{ display: "flex", gap: 3, alignItems: "center", marginTop: 2 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#a855f7" }} />
            <div style={{ flex: 1, height: 3, borderRadius: 2, background: "#e9d5ff" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function TravelItineraryThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(180deg, #bae6fd 0%, #7dd3fc 40%, #0369a1 100%)" }}>
      <svg width="220" height="130" viewBox="0 0 220 130" fill="none" style={{ position: "absolute", bottom: 0 }}>
        <polygon points="0,110 50,45 100,110" fill="#0284c7" opacity="0.6" />
        <polygon points="70,110 130,30 190,110" fill="#0369a1" opacity="0.8" />
        <polygon points="140,110 185,55 220,110" fill="#0284c7" opacity="0.6" />
        <polygon points="50,45 42,60 58,60" fill="#ffffff" opacity="0.8" />
        <polygon points="130,30 118,50 142,50" fill="#ffffff" opacity="0.9" />
        <path d="M0 130C40 100 80 105 130 95C170 85 200 95 220 130Z" fill="#0c4a6e" />
        <circle cx="118" cy="74" r="5" fill="#f97316" />
        <path d="M112 85C112 80 115 78 118 78C121 78 124 80 124 85L122 100L114 100Z" fill="#ea580c" />
        <rect x="122" y="80" width="6" height="12" rx="2" fill="#78350f" />
      </svg>
    </div>
  );
}

function FinancialInclusionThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)" }}>
      <div style={{ width: 146, height: 96, background: "#ffffff", borderRadius: 10, border: "1px solid #cbd5e1", boxShadow: "0 8px 18px -4px rgba(15, 23, 42, 0.1)", padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#0ea5e9" }} />
            <span style={{ width: 34, height: 3, borderRadius: 2, background: "#64748b" }} />
          </div>
          <span style={{ width: 14, height: 4, borderRadius: 2, background: "#10b981" }} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 42, paddingTop: 6, borderBottom: "1px solid #f1f5f9" }}>
          <span style={{ width: 14, height: "45%", borderRadius: "3px 3px 0 0", background: "#bae6fd" }} />
          <span style={{ width: 14, height: "70%", borderRadius: "3px 3px 0 0", background: "#38bdf8" }} />
          <span style={{ width: 14, height: "100%", borderRadius: "3px 3px 0 0", background: "#0284c7" }} />
          <span style={{ width: 14, height: "60%", borderRadius: "3px 3px 0 0", background: "#0369a1" }} />
          <span style={{ width: 14, height: "85%", borderRadius: "3px 3px 0 0", background: "#0ea5e9" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ width: 24, height: 3, borderRadius: 2, background: "#94a3b8" }} />
          <span style={{ width: 16, height: 3, borderRadius: 2, background: "#94a3b8" }} />
        </div>
      </div>
    </div>
  );
}

function CreatorPortfolioThumb() {
  return (
    <div className="pb-challenge-thumb-container" style={{ background: "linear-gradient(180deg, #fdba74 0%, #fb923c 35%, #9a3412 70%, #1e1b4b 100%)" }}>
      <svg width="220" height="130" viewBox="0 0 220 130" fill="none" style={{ position: "absolute", bottom: 0 }}>
        <circle cx="160" cy="65" r="28" fill="#fef08a" opacity="0.45" filter="blur(6px)" />
        <rect x="0" y="112" width="220" height="18" fill="#09090b" />
        <line x1="85" y1="78" x2="72" y2="114" stroke="#09090b" strokeWidth="2.5" />
        <line x1="85" y1="78" x2="85" y2="114" stroke="#09090b" strokeWidth="2.5" />
        <line x1="85" y1="78" x2="98" y2="114" stroke="#09090b" strokeWidth="2.5" />
        <rect x="79" y="70" width="12" height="9" rx="2" fill="#09090b" />
        <rect x="91" y="72" width="6" height="5" rx="1" fill="#09090b" />
        <circle cx="118" cy="68" r="6" fill="#09090b" />
        <path d="M110 82C110 76 114 74 118 74C122 74 126 76 126 82L124 114L112 114Z" fill="#09090b" />
      </svg>
    </div>
  );
}

function UserChallenges({ profile, data }: { profile: User } & DataProfileProps) {
  const [activeTab, setActiveTab] = useState<"all" | "live" | "upcoming" | "completed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [notified, setNotified] = useState<Record<string, boolean>>({});

  function toggleNotify(id: string) {
    setNotified((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <>
      {/* Hero Banner */}
      <section className="pb-hero" aria-label="Challenges Hero">
        <div className="pb-hero-backdrop">
          <div className="pb-hero-blob-1" />
          <div className="pb-hero-blob-2" />
          <div className="pb-hero-blob-3" />
        </div>

        <div className="pb-hero-content">
          <span style={{ fontSize: 13.5, fontWeight: 750, color: "#0066FF", display: "inline-block", marginBottom: 6 }}>
            Challenges
          </span>
          <h1 className="pb-hero-title" style={{ fontSize: "clamp(30px, 3.2vw, 42px)", lineHeight: 1.15, margin: "0 0 12px" }}>
            Solve real problems.<br />
            <span className="pb-hero-highlight">Build real proof.</span>
          </h1>
          <p className="pb-hero-desc">
            Participate in challenges, create amazing work,<br />
            and get discovered by top companies.
          </p>
        </div>

        <div className="pb-hero-visual">
          {/* Fanned layered colorful cards */}
          <div className="pb-fanned-cards-wrap">
            <div className="pb-fanned-sheet pb-fanned-sheet-1" style={{ background: "#fef08a" }} />
            <div className="pb-fanned-sheet pb-fanned-sheet-2" style={{ background: "#7dd3fc" }} />
            <div className="pb-fanned-sheet pb-fanned-sheet-3" style={{ background: "#60a5fa" }} />
            <div className="pb-fanned-sheet pb-fanned-sheet-4" style={{ background: "#86efac" }} />
            <div className="pb-white-doc-card" style={{ width: 142, height: 168, justifyContent: "center", alignItems: "center", textAlign: "center", gap: 8 }}>
              <div style={{ color: "#0f172a" }}>
                <Zap size={32} fill="#0f172a" color="#0f172a" />
              </div>
              <div style={{ fontFamily: "var(--font-handwriting)", fontSize: 24, fontWeight: 700, color: "#0f172a", lineHeight: 1.15 }}>
                {"Ideas\nto Impact"}
              </div>
            </div>
          </div>

          {/* Handwritten script on right */}
          <div className="pb-hero-doodle-right" style={{ fontSize: 21, lineHeight: 1.2 }}>
            {"Real\nChallenges\nReal Skills\nReal Opportunities"}
            <div className="pb-hero-doodle-marks" style={{ marginTop: 8 }}>
              <span className="pb-hero-doodle-mark" />
              <span className="pb-hero-doodle-mark" />
              <span className="pb-hero-doodle-mark" />
            </div>
          </div>
        </div>
      </section>

      {/* Tabs & Search / Filter Bar */}
      <div className="pb-challenges-tabs-bar">
        <div className="pb-tabs-group">
          {(["All Challenges", "Live", "Upcoming", "Completed"] as const).map((tab) => {
            const key = tab.toLowerCase().split(" ")[0];
            const isActive = activeTab === key || (key === "all" && activeTab === "all");
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(key as any)}
                className={`pb-tab-btn ${isActive ? "active" : ""}`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="pb-search-filter-group">
          <div className="pb-challenges-search-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="pb-challenges-search-input"
              placeholder="Search challenges..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button type="button" className="pb-filter-btn">
            <Filter size={15} />
            <span>Filter</span>
          </button>
        </div>
      </div>

      {/* Featured Challenge Banner */}
      <div className="pb-featured-banner">
        <div className="pb-featured-backdrop">
          <div className="pb-featured-glow-1" />
          <div className="pb-featured-glow-2" />
        </div>

        <div className="pb-featured-left">
          <span className="pb-featured-badge">Featured Challenge</span>
          <h2 className="pb-featured-title">Design for a Better Tomorrow</h2>
          <p className="pb-featured-desc">
            Create innovative solutions for a more sustainable world.
          </p>
          <div className="pb-featured-meta-row">
            <span className="pb-featured-meta-item">
              <Building2 size={15} /> GreenTech
            </span>
            <span className="pb-featured-meta-item">
              <Calendar size={15} /> 4 weeks
            </span>
            <span className="pb-featured-meta-item">
              <Users size={15} /> Open for all
            </span>
          </div>
        </div>

        <div className="pb-featured-right">
          <FeaturedEarthVisual />
          <div className="pb-featured-doodle-text">
            {"Small ideas.\nBig impact."}
          </div>
          <Link href="/user/opportunities" className="pb-featured-join-btn">
            <span>Join Challenge</span>
            <ArrowRight size={15} strokeWidth={2.4} />
          </Link>
        </div>
      </div>

      {/* Active Challenges Section */}
      <section aria-labelledby="active-challenges-heading">
        <div className="pb-section-header-row">
          <div className="pb-section-title-wrap">
            <h2 id="active-challenges-heading" className="pb-section-title">Active Challenges</h2>
            <p className="pb-section-subtitle">Challenges you can join right now.</p>
          </div>
          <Link href="/user/challenges" className="pb-section-view-all">
            <span>View All</span>
            <ArrowRight size={15} strokeWidth={2.2} />
          </Link>
        </div>

        <div className="pb-challenges-grid-3">
          {/* Card 1: Sustainable Packaging Design */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-live">
                <span className="pb-card-dot-live" />
                Live
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <SustainablePackagingThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">Sustainable Packaging Design</h3>
              <p className="pb-challenge-desc">
                Design eco-friendly packaging for everyday products.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">Design</span>
                <span className="pb-challenge-tag-pill">Sustainability</span>
                <span className="pb-challenge-tag-pill">Branding</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> EcoKart
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 3 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Users size={14} /> 1.2K joined
                </span>
              </div>
              <Link href="/user/opportunities" className="pb-challenge-btn">
                <span>View Challenge</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </Link>
            </div>
          </div>

          {/* Card 2: AI Study Assistant */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-live">
                <span className="pb-card-dot-live" />
                Live
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <AIStudyAssistantThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">AI Study Assistant</h3>
              <p className="pb-challenge-desc">
                Build an AI-powered tool to help students learn better.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">AI/ML</span>
                <span className="pb-challenge-tag-pill">Web Development</span>
                <span className="pb-challenge-tag-pill">Education</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> LearnLoop
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 4 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Users size={14} /> 980 joined
                </span>
              </div>
              <Link href="/user/opportunities" className="pb-challenge-btn">
                <span>View Challenge</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </Link>
            </div>
          </div>

          {/* Card 3: Social Impact Campaign */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-live">
                <span className="pb-card-dot-live" />
                Live
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <SocialImpactCampaignThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">Social Impact Campaign</h3>
              <p className="pb-challenge-desc">
                Create a digital campaign to raise awareness for a social cause.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">Marketing</span>
                <span className="pb-challenge-tag-pill">Content Creation</span>
                <span className="pb-challenge-tag-pill">Social Media</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> NovaBrand
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 2 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Users size={14} /> 650 joined
                </span>
              </div>
              <Link href="/user/opportunities" className="pb-challenge-btn">
                <span>View Challenge</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Challenges Section */}
      <section aria-labelledby="upcoming-challenges-heading">
        <div className="pb-section-header-row">
          <div className="pb-section-title-wrap">
            <h2 id="upcoming-challenges-heading" className="pb-section-title">Upcoming Challenges</h2>
            <p className="pb-section-subtitle">Get ready for what's next.</p>
          </div>
          <Link href="/user/challenges" className="pb-section-view-all">
            <span>View All</span>
            <ArrowRight size={15} strokeWidth={2.2} />
          </Link>
        </div>

        <div className="pb-challenges-grid-3">
          {/* Card 4: Travel Itinerary Planner */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-upcoming">
                <Clock size={12} />
                Opens Oct 5
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <TravelItineraryThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">Travel Itinerary Planner</h3>
              <p className="pb-challenge-desc">
                Create a smart travel itinerary planner for budget travelers.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">Product</span>
                <span className="pb-challenge-tag-pill">Development</span>
                <span className="pb-challenge-tag-pill">Travel</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> Wanderly
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 2 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Clock size={14} /> Opens Oct 5
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleNotify("c4")}
                className="pb-notify-btn"
              >
                <Bell size={14} />
                <span>{notified["c4"] ? "Subscribed" : "Notify Me"}</span>
              </button>
            </div>
          </div>

          {/* Card 5: Financial Inclusion Tool */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-upcoming">
                <Clock size={12} />
                Opens Oct 12
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <FinancialInclusionThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">Financial Inclusion Tool</h3>
              <p className="pb-challenge-desc">
                Design a simple and accessible financial tool for first-time earners.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">Design</span>
                <span className="pb-challenge-tag-pill">Fintech</span>
                <span className="pb-challenge-tag-pill">Social Impact</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> PayMitra
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 4 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Clock size={14} /> Opens Oct 12
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleNotify("c5")}
                className="pb-notify-btn"
              >
                <Bell size={14} />
                <span>{notified["c5"] ? "Subscribed" : "Notify Me"}</span>
              </button>
            </div>
          </div>

          {/* Card 6: Creator Portfolio Website */}
          <div className="pb-challenge-card">
            <div style={{ position: "relative" }}>
              <span className="pb-card-badge-upcoming">
                <Clock size={12} />
                Opens Oct 20
              </span>
              <button type="button" className="pb-card-bookmark-action" aria-label="Bookmark">
                <Bookmark size={15} />
              </button>
              <CreatorPortfolioThumb />
            </div>
            <div className="pb-challenge-body">
              <h3 className="pb-challenge-title">Creator Portfolio Website</h3>
              <p className="pb-challenge-desc">
                Design a portfolio website template for creatives.
              </p>
              <div className="pb-challenge-tags">
                <span className="pb-challenge-tag-pill">UI/UX</span>
                <span className="pb-challenge-tag-pill">Web Design</span>
                <span className="pb-challenge-tag-pill">Personal Branding</span>
              </div>
              <div className="pb-challenge-meta-row">
                <span className="pb-challenge-meta-item">
                  <Building2 size={14} /> StudioHub
                </span>
                <span className="pb-challenge-meta-item">
                  <Calendar size={14} /> 3 weeks
                </span>
                <span className="pb-challenge-meta-item">
                  <Clock size={14} /> Opens Oct 20
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleNotify("c6")}
                className="pb-notify-btn"
              >
                <Bell size={14} />
                <span>{notified["c6"] ? "Subscribed" : "Notify Me"}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Opportunity Banner */}
      <div className="pb-opportunity-banner">
        <div className="pb-banner-left">
          <div className="pb-banner-trophy-circle">
            <Trophy size={26} strokeWidth={2.2} />
          </div>
          <div className="pb-banner-copy">
            <h3 className="pb-banner-title">Turn your skills into real opportunities.</h3>
            <p className="pb-banner-subtitle">
              Complete challenges, build verified proofs and get noticed by top companies.
            </p>
          </div>
        </div>
        <Link
          href="/user/opportunities"
          className="pb-btn-publish"
          style={{
            padding: "10px 24px",
            borderRadius: 9999,
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>Explore Opportunities</span>
          <ArrowRight size={15} strokeWidth={2.4} />
        </Link>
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

function GoogleBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 14, background: "#ffffff", border: "1px solid #f1f5f9", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", flexShrink: 0 }}>
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.26v3.15C3.25 21.36 7.33 24 12 24z" />
        <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.26C.46 8.16 0 9.94 0 12s.46 3.84 1.26 5.42l4.02-3.15z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.25 2.64 1.26 6.58l4.02 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
      </svg>
    </div>
  );
}

function NotionBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 14, background: "#ffffff", border: "1px solid #f1f5f9", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", flexShrink: 0 }}>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 100 100" fill="none">
        <rect x="8" y="8" width="84" height="84" rx="16" stroke="#000000" strokeWidth="7" fill="#ffffff" />
        <path d="M28 72V28L46 28L64 60V28H74V72H56L38 40V72H28Z" fill="#000000" />
      </svg>
    </div>
  );
}

function ZohoBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 14, background: "#ffffff", border: "1px solid #f1f5f9", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", flexShrink: 0, padding: 4 }}>
      <svg width={size * 0.85} height={size * 0.6} viewBox="0 0 80 40" fill="none">
        <rect x="4" y="6" width="17" height="17" rx="4" stroke="#E11D48" strokeWidth="3" fill="none" transform="rotate(-6 12 14)" />
        <rect x="22" y="6" width="17" height="17" rx="4" stroke="#10B981" strokeWidth="3" fill="none" transform="rotate(4 30 14)" />
        <rect x="40" y="6" width="17" height="17" rx="4" stroke="#3B82F6" strokeWidth="3" fill="none" transform="rotate(-4 48 14)" />
        <rect x="58" y="6" width="17" height="17" rx="4" stroke="#F59E0B" strokeWidth="3" fill="none" transform="rotate(6 66 14)" />
        <text x="40" y="34" textAnchor="middle" fill="#334155" fontSize="8.5" fontWeight="800" letterSpacing="2">ZOHO</text>
      </svg>
    </div>
  );
}

function UNDPBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 14, background: "#006699", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,102,153,0.25)", flexShrink: 0, padding: 4 }}>
      <svg width={size * 0.75} height={size * 0.75} viewBox="0 0 60 60" fill="none">
        <circle cx="30" cy="18" r="11" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="2 2" fill="none" />
        <ellipse cx="30" cy="18" rx="11" ry="4.5" stroke="#ffffff" strokeWidth="1.2" fill="none" />
        <ellipse cx="30" cy="18" rx="5" ry="11" stroke="#ffffff" strokeWidth="1.2" fill="none" />
        <text x="30" y="42" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800" letterSpacing="1">U N</text>
        <text x="30" y="54" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800" letterSpacing="1">D P</text>
      </svg>
    </div>
  );
}

function RazorpayBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 14, background: "#ffffff", border: "1px solid #f1f5f9", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.06)", flexShrink: 0 }}>
      <svg width={size * 0.65} height={size * 0.75} viewBox="0 0 50 60" fill="none">
        <path d="M35 5L15 32H28L10 55L38 24H23L35 5Z" fill="#0C2340" />
        <path d="M26 18L15 32H28L12 52L24 35H16L26 18Z" fill="#0284C7" />
      </svg>
    </div>
  );
}

function CanvaBrandLogo({ size = 48 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: "linear-gradient(135deg, #00c4cc 0%, #7d2ae8 100%)", display: "grid", placeItems: "center", boxShadow: "0 2px 6px rgba(0,196,204,0.3)", flexShrink: 0 }}>
      <span style={{ color: "#ffffff", fontFamily: "cursive, 'Brush Script MT', sans-serif", fontSize: size * 0.38, fontWeight: "bold", fontStyle: "italic", letterSpacing: "-0.5px" }}>
        Canva
      </span>
    </div>
  );
}

function CompanyBrandIcon({ brand, size = 48 }: { brand: string; size?: number }) {
  switch (brand) {
    case "google": return <GoogleBrandLogo size={size} />;
    case "notion": return <NotionBrandLogo size={size} />;
    case "zoho": return <ZohoBrandLogo size={size} />;
    case "undp": return <UNDPBrandLogo size={size} />;
    case "razorpay": return <RazorpayBrandLogo size={size} />;
    case "canva": return <CanvaBrandLogo size={size} />;
    default:
      return (
        <div style={{ width: size, height: size, borderRadius: 14, background: "#f1f5f9", display: "grid", placeItems: "center", color: "#64748b" }}>
          <Building2 size={size * 0.5} />
        </div>
      );
  }
}

function OpenDoorsPortalVisual() {
  return (
    <div className="pb-opp-portal-art">
      <div className="pb-opp-script-text">
        <div style={{ lineHeight: 1.15 }}>Real<br />Opportunities<br />for Real People.</div>
        <svg width="60" height="10" viewBox="0 0 60 10" fill="none" style={{ marginTop: 4, marginInline: "auto", display: "block" }}>
          <path d="M2 3C15 2 35 3 58 2" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 7C22 6.5 40 7 52 6.5" stroke="#1e293b" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>

      <div className="pb-opp-door-wrap">
        <div className="pb-opp-door-floor-glow" />
        <svg width="190" height="145" viewBox="0 0 190 145" fill="none">
          <polygon points="65,92 160,138 185,128 95,88" fill="url(#doorFloorBeam)" opacity="0.85" />
          <polygon points="40,82 75,132 120,135 75,88" fill="url(#cyanBeam)" opacity="0.75" />
          <path d="M60 12 L105 18 L105 105 L60 95 Z" fill="#1e3a8a" />
          <path d="M55 10 L60 12 L60 95 L55 92 Z" fill="#172554" />
          <path d="M55 10 L100 16 L105 18 L60 12 Z" fill="#2563eb" />
          <path d="M63 17 L102 22 L102 101 L63 92 Z" fill="url(#portalInside)" />
          <path d="M102 22 L102 101 L108 98 L108 19 Z" fill="#1d4ed8" />
          <path d="M63 17 L50 28 L50 105 L63 92 Z" fill="#2563eb" />
          <path d="M50 28 L48 29 L48 106 L50 105 Z" fill="#1d4ed8" />
          <defs>
            <linearGradient id="portalInside" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#f43f5e" />
            </linearGradient>
            <linearGradient id="doorFloorBeam" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.9" />
              <stop offset="60%" stopColor="#f97316" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="cyanBeam" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="pb-opp-script-grow">
        Build<br />Apply<br />Grow
      </div>
    </div>
  );
}

const STATIC_OPPORTUNITIES = [
  {
    id: "opp-1",
    title: "UI/UX Design Intern",
    company: "Google",
    brand: "google",
    badges: [
      { label: "Internship", type: "intern" },
      { label: "Featured", type: "featured" },
    ],
    postedTime: "2 days ago",
    description: "Work with a global team to design user-centric products that impact millions of users worldwide.",
    skills: ["UI/UX", "Figma", "User Research", "Product Design"],
    location: "Bengaluru, India",
    mode: "Remote",
    duration: "3 months",
    openings: "10 openings",
    category: "Internships",
  },
  {
    id: "opp-2",
    title: "Content Design Project",
    company: "Notion",
    brand: "notion",
    badges: [
      { label: "Freelance", type: "freelance" },
      { label: "Urgent", type: "urgent" },
    ],
    postedTime: "5 hours ago",
    description: "Create visual content and templates for our creator community.",
    skills: ["Graphic Design", "Content Creation", "Notion", "Branding"],
    mode: "Remote",
    duration: "1 month",
    openings: "5 openings",
    category: "Freelance Projects",
  },
  {
    id: "opp-3",
    title: "Product Marketing Associate",
    company: "Zoho",
    brand: "zoho",
    badges: [
      { label: "Job", type: "job" },
    ],
    postedTime: "1 day ago",
    description: "Help us build go-to-market strategies for our new product suite.",
    skills: ["Marketing", "Strategy", "Content", "Analytics"],
    location: "Chennai, India",
    mode: "On-site",
    duration: "Full-time",
    openings: "3 openings",
    category: "Jobs",
  },
  {
    id: "opp-4",
    title: "Design for Social Impact (Volunteer)",
    company: "UNDP",
    brand: "undp",
    badges: [
      { label: "Community", type: "community" },
      { label: "Featured", type: "featured" },
    ],
    postedTime: "3 days ago",
    description: "Contribute your design skills to real-world social impact projects.",
    skills: ["Design", "Social Impact", "Communication", "Research"],
    mode: "Remote",
    duration: "Flexible",
    openings: "50+ openings",
    category: "Community Roles",
  },
  {
    id: "opp-5",
    title: "Build for Bharat Hackathon",
    company: "Razorpay",
    brand: "razorpay",
    badges: [
      { label: "Hackathon", type: "hackathon" },
    ],
    postedTime: "5 days ago",
    description: "A 48-hour hackathon to build innovative solutions for India's financial future.",
    skills: ["Product", "Development", "Fintech", "Innovation"],
    location: "Bengaluru, India",
    duration: "48 hours",
    openings: "Teams of 1–4",
    category: "Hackathons",
  },
  {
    id: "opp-6",
    title: "Frontend Developer Intern",
    company: "Canva",
    brand: "canva",
    badges: [
      { label: "Internship", type: "intern" },
    ],
    postedTime: "6 days ago",
    description: "Work on our core product and help millions of people design.",
    skills: ["Frontend", "React", "TypeScript", "UI"],
    mode: "Remote",
    duration: "3 months",
    openings: "5 openings",
    category: "Internships",
  },
];

function OpportunityBrowse() {
  const [selectedCat, setSelectedCat] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("Latest");
  const [bookmarked, setBookmarked] = useState<Record<string, boolean>>({});

  function toggleBookmark(id: string) {
    setBookmarked((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const filteredOpportunities = STATIC_OPPORTUNITIES.filter((item) => {
    if (selectedCat !== "All" && item.category !== selectedCat) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = item.title.toLowerCase().includes(q);
      const matchCompany = item.company.toLowerCase().includes(q);
      const matchSkills = item.skills.some((s) => s.toLowerCase().includes(q));
      const matchDesc = item.description.toLowerCase().includes(q);
      if (!matchTitle && !matchCompany && !matchSkills && !matchDesc) {
        return false;
      }
    }
    return true;
  });

  return (
    <div style={{ maxWidth: 1160, marginInline: "auto" }}>
      {/* Hero Banner */}
      <div className="pb-opp-hero-banner">
        <div>
          <span className="pb-opp-eyebrow">OPPORTUNITIES</span>
          <h1 className="pb-opp-hero-title">
            Your skills can<br />
            open <span style={{ color: "#0066FF" }}>new doors.</span>
          </h1>
          <p className="pb-opp-hero-desc">
            Explore internships, jobs, freelance projects, hackathons<br />
            and more from top companies and communities.
          </p>
        </div>
        <OpenDoorsPortalVisual />
      </div>

      {/* Category Quick-Filter Cards (5 Cards) */}
      <div className="pb-opp-categories-grid">
        {/* Internships */}
        <div
          onClick={() => setSelectedCat(selectedCat === "Internships" ? "All" : "Internships")}
          className={`pb-opp-category-card ${selectedCat === "Internships" ? "active" : ""}`}
        >
          <div className="pb-opp-cat-icon" style={{ background: "#3b82f6" }}>
            <Briefcase size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="pb-opp-cat-title">Internships</div>
            <div className="pb-opp-cat-desc">Gain real experience</div>
          </div>
        </div>

        {/* Jobs */}
        <div
          onClick={() => setSelectedCat(selectedCat === "Jobs" ? "All" : "Jobs")}
          className={`pb-opp-category-card ${selectedCat === "Jobs" ? "active" : ""}`}
        >
          <div className="pb-opp-cat-icon" style={{ background: "#ef4444" }}>
            <Building2 size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="pb-opp-cat-title">Jobs</div>
            <div className="pb-opp-cat-desc">Start your career</div>
          </div>
        </div>

        {/* Freelance Projects */}
        <div
          onClick={() => setSelectedCat(selectedCat === "Freelance Projects" ? "All" : "Freelance Projects")}
          className={`pb-opp-category-card ${selectedCat === "Freelance Projects" ? "active" : ""}`}
        >
          <div className="pb-opp-cat-icon" style={{ background: "#f59e0b" }}>
            <FileText size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="pb-opp-cat-title">Freelance Projects</div>
            <div className="pb-opp-cat-desc">Work on real projects</div>
          </div>
        </div>

        {/* Hackathons */}
        <div
          onClick={() => setSelectedCat(selectedCat === "Hackathons" ? "All" : "Hackathons")}
          className={`pb-opp-category-card ${selectedCat === "Hackathons" ? "active" : ""}`}
        >
          <div className="pb-opp-cat-icon" style={{ background: "#10b981" }}>
            <Trophy size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="pb-opp-cat-title">Hackathons</div>
            <div className="pb-opp-cat-desc">Build. Compete. Learn</div>
          </div>
        </div>

        {/* Community Roles */}
        <div
          onClick={() => setSelectedCat(selectedCat === "Community Roles" ? "All" : "Community Roles")}
          className={`pb-opp-category-card ${selectedCat === "Community Roles" ? "active" : ""}`}
        >
          <div className="pb-opp-cat-icon" style={{ background: "#a855f7" }}>
            <Users size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="pb-opp-cat-title">Community Roles</div>
            <div className="pb-opp-cat-desc">Contribute & Collaborate</div>
          </div>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="pb-opp-filter-bar">
        <div className="pb-opp-search-row">
          <div className="pb-opp-search-input-wrap">
            <Search size={16} style={{ position: "absolute", left: 16, color: "#94a3b8" }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by role, company, skills or location..."
            />
          </div>
          <div className="pb-opp-sort-wrap">
            <span>Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="pb-opp-sort-select"
            >
              <option value="Latest">Latest</option>
              <option value="Popular">Most Popular</option>
              <option value="Closing">Closing Soon</option>
            </select>
          </div>
        </div>

        <div className="pb-opp-pills-row">
          <div className="pb-opp-pills-group">
            <button type="button" className="pb-opp-pill-btn">
              <span>Location</span>
              <ChevronDown size={14} />
            </button>
            <button type="button" className="pb-opp-pill-btn">
              <span>Type</span>
              <ChevronDown size={14} />
            </button>
            <button type="button" className="pb-opp-pill-btn">
              <span>Skills</span>
              <ChevronDown size={14} />
            </button>
            <button type="button" className="pb-opp-pill-btn">
              <span>Duration</span>
              <ChevronDown size={14} />
            </button>
          </div>
          <span className="pb-opp-count-text">
            Showing {filteredOpportunities.length === STATIC_OPPORTUNITIES.length ? "24" : filteredOpportunities.length} opportunities
          </span>
        </div>
      </div>

      {/* Opportunity Cards List */}
      <div className="pb-opp-card-list">
        {filteredOpportunities.map((item) => {
          const isSaved = bookmarked[item.id];
          return (
            <div key={item.id} className="pb-opp-item-card">
              {/* Brand Logo */}
              <CompanyBrandIcon brand={item.brand} size={54} />

              {/* Center Content */}
              <div className="pb-opp-item-center">
                <div className="pb-opp-item-header">
                  <div className="pb-opp-badges-wrap">
                    {item.badges.map((b, idx) => {
                      let badgeClass = "pb-badge-job";
                      if (b.type === "intern") badgeClass = "pb-badge-intern";
                      else if (b.type === "featured") badgeClass = "pb-badge-featured";
                      else if (b.type === "freelance") badgeClass = "pb-badge-freelance";
                      else if (b.type === "urgent") badgeClass = "pb-badge-urgent";
                      else if (b.type === "community") badgeClass = "pb-badge-community";
                      else if (b.type === "hackathon") badgeClass = "pb-badge-hackathon";

                      return (
                        <span key={idx} className={`pb-opp-badge ${badgeClass}`}>
                          {b.type === "featured" ? (
                            <Zap size={11} fill="currentColor" />
                          ) : (
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor", display: "inline-block" }} />
                          )}
                          {b.label}
                        </span>
                      );
                    })}
                  </div>

                  <div className="pb-opp-header-right">
                    <span>{item.postedTime}</span>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(item.id)}
                      className="pb-opp-bookmark-action"
                      aria-label="Bookmark"
                    >
                      <Bookmark size={16} fill={isSaved ? "#0f172a" : "none"} color={isSaved ? "#0f172a" : "currentColor"} />
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="pb-opp-role-title">{item.title}</h2>
                  <div className="pb-opp-company-name">{item.company}</div>
                </div>

                <p className="pb-opp-description">{item.description}</p>

                <div className="pb-opp-skills-row">
                  {item.skills.map((skill, sIdx) => (
                    <span key={sIdx} className="pb-opp-skill-tag">
                      {skill}
                    </span>
                  ))}
                </div>

                <div className="pb-opp-meta-row">
                  {item.location && (
                    <span className="pb-opp-meta-item">
                      <MapPinIcon size={14} /> {item.location}
                    </span>
                  )}
                  {item.mode && (
                    <span className="pb-opp-meta-item">
                      <Globe size={14} /> {item.mode}
                    </span>
                  )}
                  {item.duration && (
                    <span className="pb-opp-meta-item">
                      <Calendar size={14} /> {item.duration}
                    </span>
                  )}
                  {item.openings && (
                    <span className="pb-opp-meta-item">
                      <Users size={14} /> {item.openings}
                    </span>
                  )}
                </div>
              </div>

              {/* Right Action Button */}
              <Link href="/user/applications" className="pb-opp-apply-btn">
                <span>Apply Now</span>
                <ArrowRight size={14} strokeWidth={2.4} />
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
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

function MyApplicationsHeroVisual() {
  return (
    <div className="pb-app-hero-art">
      <div className="pb-app-fan-card pb-app-fan-yellow" />
      <div className="pb-app-fan-card pb-app-fan-green" />
      <div className="pb-app-fan-card pb-app-fan-blue" />
      
      <div className="pb-app-center-card">
        <div className="pb-app-paper-plane-box">
          <Send size={22} style={{ color: "#0f172a", transform: "rotate(-18deg)" }} />
        </div>
        <div className="pb-app-center-text">
          <span>Apply</span>
          <span>Learn</span>
          <span>Grow</span>
          <span>Succeed</span>
        </div>
      </div>

      <div className="pb-app-script-text">
        Every Application<br />Builds a<br />Bigger You.
        <svg width="60" height="9" viewBox="0 0 60 9" fill="none" style={{ marginTop: 4, display: "block" }}>
          <path d="M2 3C16 2 34 2.5 56 2" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 6.5C24 6 42 6.5 52 6" stroke="#1e293b" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

const STATIC_APPLICATIONS = [
  {
    id: "app-1",
    title: "UI/UX Design Intern",
    company: "Google",
    brand: "google",
    type: "Internship",
    location: "Remote",
    appliedDate: "Applied on 12 Sep 2026",
    status: "Shortlisted",
    statusType: "shortlisted",
    filterTab: "shortlisted",
    steps: [
      { label: "Applied", date: "12 Sep", state: "done-green" },
      { label: "Under Review", date: "14 Sep", state: "done-green" },
      { label: "Shortlisted", date: "18 Sep", state: "done-green" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
  {
    id: "app-2",
    title: "Content Design Project",
    company: "Notion",
    brand: "notion",
    type: "Freelance Project",
    location: "Remote",
    appliedDate: "Applied on 10 Sep 2026",
    status: "In Progress",
    statusType: "in-progress",
    filterTab: "in-progress",
    steps: [
      { label: "Applied", date: "10 Sep", state: "done-blue" },
      { label: "Under Review", date: "12 Sep", state: "active-blue" },
      { label: "Shortlisted", date: "–", state: "inactive" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
  {
    id: "app-3",
    title: "Product Marketing Associate",
    company: "Zoho",
    brand: "zoho",
    type: "Job",
    location: "Chennai, India",
    appliedDate: "Applied on 8 Sep 2026",
    status: "In Progress",
    statusType: "in-progress",
    filterTab: "in-progress",
    steps: [
      { label: "Applied", date: "8 Sep", state: "done-blue" },
      { label: "Under Review", date: "10 Sep", state: "active-blue" },
      { label: "Shortlisted", date: "–", state: "inactive" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
  {
    id: "app-4",
    title: "Design for Social Impact (Volunteer)",
    company: "UNDP",
    brand: "undp",
    type: "Community Role",
    location: "Remote",
    appliedDate: "Applied on 5 Sep 2026",
    status: "Under Review",
    statusType: "under-review",
    filterTab: "in-progress",
    steps: [
      { label: "Applied", date: "5 Sep", state: "done-blue" },
      { label: "Under Review", date: "–", state: "inactive" },
      { label: "Shortlisted", date: "–", state: "inactive" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
  {
    id: "app-5",
    title: "Build for Bharat Hackathon",
    company: "Razorpay",
    brand: "razorpay",
    type: "Hackathon",
    location: "Bengaluru, India",
    appliedDate: "Applied on 1 Sep 2026",
    status: "Not Selected",
    statusType: "not-selected",
    filterTab: "not-selected",
    steps: [
      { label: "Applied", date: "1 Sep", state: "done-blue" },
      { label: "Under Review", date: "3 Sep", state: "active-blue" },
      { label: "Shortlisted", date: "–", state: "inactive" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
  {
    id: "app-6",
    title: "Frontend Developer Intern",
    company: "Canva",
    brand: "canva",
    type: "Internship",
    location: "Remote",
    appliedDate: "Applied on 28 Aug 2026",
    status: "Withdrawn",
    statusType: "withdrawn",
    filterTab: "withdrawn",
    steps: [
      { label: "Applied", date: "28 Aug", state: "done-blue" },
      { label: "Under Review", date: "30 Aug", state: "active-blue" },
      { label: "Shortlisted", date: "–", state: "inactive" },
      { label: "Interview", date: "–", state: "inactive" },
      { label: "Result", date: "–", state: "inactive" },
    ],
  },
];

function MyApplications({ data }: { data: DataProfileProps["data"] }) {
  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredApplications = STATIC_APPLICATIONS.filter((app) => {
    if (activeTab !== "all" && app.filterTab !== activeTab) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = app.title.toLowerCase().includes(q);
      const matchCompany = app.company.toLowerCase().includes(q);
      const matchType = app.type.toLowerCase().includes(q);
      if (!matchTitle && !matchCompany && !matchType) return false;
    }
    return true;
  });

  return (
    <div style={{ maxWidth: 1160, marginInline: "auto" }}>
      {/* Hero Banner */}
      <div className="pb-app-hero-banner">
        <div>
          <span className="pb-opp-eyebrow">MY APPLICATIONS</span>
          <h1 className="pb-opp-hero-title">
            Track your journey.<br />
            <span style={{ color: "#0066FF" }}>Big opportunities ahead.</span>
          </h1>
          <p className="pb-opp-hero-desc">
            View and manage all the opportunities you've applied for.
          </p>
        </div>
        <MyApplicationsHeroVisual />
      </div>

      {/* Metrics Row (5 Cards) */}
      <div className="pb-app-metrics-grid">
        {/* Total Applications */}
        <div className="pb-app-metric-card">
          <div className="pb-app-metric-icon" style={{ background: "#eff6ff", color: "#2563eb" }}>
            <FileText size={18} strokeWidth={2.3} />
          </div>
          <div>
            <div className="pb-app-metric-val">12</div>
            <div className="pb-app-metric-lbl">Total Applications</div>
          </div>
        </div>

        {/* Shortlisted */}
        <div className="pb-app-metric-card">
          <div className="pb-app-metric-icon" style={{ background: "#ecfdf5", color: "#059669" }}>
            <Check size={18} strokeWidth={2.8} />
          </div>
          <div>
            <div className="pb-app-metric-val">3</div>
            <div className="pb-app-metric-lbl">Shortlisted</div>
          </div>
        </div>

        {/* In Progress */}
        <div className="pb-app-metric-card">
          <div className="pb-app-metric-icon" style={{ background: "#faf5ff", color: "#9333ea" }}>
            <Clock size={18} strokeWidth={2.3} />
          </div>
          <div>
            <div className="pb-app-metric-val">6</div>
            <div className="pb-app-metric-lbl">In Progress</div>
          </div>
        </div>

        {/* Not Selected */}
        <div className="pb-app-metric-card">
          <div className="pb-app-metric-icon" style={{ background: "#fef2f2", color: "#dc2626" }}>
            <X size={18} strokeWidth={2.6} />
          </div>
          <div>
            <div className="pb-app-metric-val">2</div>
            <div className="pb-app-metric-lbl">Not Selected</div>
          </div>
        </div>

        {/* Withdrawn */}
        <div className="pb-app-metric-card">
          <div className="pb-app-metric-icon" style={{ background: "#f1f5f9", color: "#64748b" }}>
            <FileCheck2 size={18} strokeWidth={2.3} />
          </div>
          <div>
            <div className="pb-app-metric-val">1</div>
            <div className="pb-app-metric-lbl">Withdrawn</div>
          </div>
        </div>
      </div>

      {/* Tabs & Search / Filter Controls Bar */}
      <div className="pb-app-tabs-bar">
        <div className="pb-app-tabs-group">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`pb-app-tab-btn ${activeTab === "all" ? "active" : ""}`}
          >
            All (12)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("in-progress")}
            className={`pb-app-tab-btn ${activeTab === "in-progress" ? "active" : ""}`}
          >
            In Progress (6)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("shortlisted")}
            className={`pb-app-tab-btn ${activeTab === "shortlisted" ? "active" : ""}`}
          >
            Shortlisted (3)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("not-selected")}
            className={`pb-app-tab-btn ${activeTab === "not-selected" ? "active" : ""}`}
          >
            Not Selected (2)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("withdrawn")}
            className={`pb-app-tab-btn ${activeTab === "withdrawn" ? "active" : ""}`}
          >
            Withdrawn (1)
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="pb-opp-search-input-wrap" style={{ width: 220 }}>
            <Search size={14} style={{ position: "absolute", left: 14, color: "#94a3b8" }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your applications..."
              style={{ height: 36, padding: "0 14px 0 36px", fontSize: 12.5 }}
            />
          </div>
          <button type="button" className="pb-filter-btn" style={{ height: 36, padding: "0 14px", fontSize: 12.5 }}>
            <Filter size={13} />
            <span>Filter</span>
          </button>
        </div>
      </div>

      {/* Applications List */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        {filteredApplications.map((app) => {
          let badgeBg = "#ecfdf5";
          let badgeColor = "#059669";
          let badgeBorder = "#d1fae5";

          if (app.statusType === "in-progress") {
            badgeBg = "#eff6ff";
            badgeColor = "#1d4ed8";
            badgeBorder = "#dbeafe";
          } else if (app.statusType === "under-review") {
            badgeBg = "#fffbeb";
            badgeColor = "#b45309";
            badgeBorder = "#fef3c7";
          } else if (app.statusType === "not-selected") {
            badgeBg = "#fef2f2";
            badgeColor = "#dc2626";
            badgeBorder = "#fee2e2";
          } else if (app.statusType === "withdrawn") {
            badgeBg = "#f1f5f9";
            badgeColor = "#475569";
            badgeBorder = "#e2e8f0";
          }

          return (
            <div key={app.id} className="pb-app-item-card">
              {/* Brand Logo */}
              <CompanyBrandIcon brand={app.brand} size={54} />

              {/* Center Details & Stepper */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <h2 className="pb-opp-role-title">{app.title}</h2>
                    <div className="pb-opp-company-name">{app.company}</div>
                    <div className="pb-opp-meta-row" style={{ marginTop: 4 }}>
                      <span className="pb-opp-meta-item">
                        <Briefcase size={13} /> {app.type}
                      </span>
                      <span className="pb-opp-meta-item">
                        <MapPinIcon size={13} /> {app.location}
                      </span>
                      <span className="pb-opp-meta-item">
                        <Calendar size={13} /> {app.appliedDate}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: "3px 10px",
                        borderRadius: 9999,
                        background: badgeBg,
                        color: badgeColor,
                        border: `1px solid ${badgeBorder}`,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor" }} />
                      {app.status}
                    </span>
                    <button
                      type="button"
                      style={{ border: "none", background: "transparent", color: "#94a3b8", cursor: "pointer", padding: 4 }}
                      aria-label="More options"
                    >
                      <MoreVertical size={16} />
                    </button>
                  </div>
                </div>

                {/* 5-Step Stepper Timeline */}
                <div className="pb-app-stepper-wrap">
                  <div className="pb-app-stepper-row">
                    {app.steps.map((step, idx) => (
                      <Fragment key={idx}>
                        <div className="pb-app-step-node">
                          <div className={`pb-app-step-circle ${step.state}`}>
                            {step.state.startsWith("done") ? (
                              <Check size={11} strokeWidth={3} />
                            ) : step.state.startsWith("active") ? (
                              <Play size={9} fill="currentColor" />
                            ) : (
                              <Play size={9} fill="none" strokeWidth={1.5} />
                            )}
                          </div>
                          <span className="pb-app-step-label">{step.label}</span>
                          <span className="pb-app-step-date">{step.date}</span>
                        </div>
                        {idx < app.steps.length - 1 && (
                          <div
                            className={`pb-app-step-line ${
                              app.steps[idx + 1].state.startsWith("done")
                                ? step.state.includes("green")
                                  ? "done-green"
                                  : "done-blue"
                                : ""
                            }`}
                          />
                        )}
                      </Fragment>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right View Details Button */}
              <Link href="/user/opportunities" className="pb-app-view-details-btn">
                <span>View Details</span>
                <ArrowRight size={14} strokeWidth={2.2} />
              </Link>
            </div>
          );
        })}
      </div>

      {/* Bottom Promotional Banner */}
      <div className="pb-app-bottom-banner">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg, #a5b4fc 0%, #38bdf8 50%, #fef08a 100%)", opacity: 0.85, flexShrink: 0 }} />
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: "0 0 2px 0" }}>
              Keep applying. Keep building.
            </h3>
            <p style={{ fontSize: 12.5, color: "#64748b", margin: 0 }}>
              Every opportunity is a step towards your bigger future.
            </p>
          </div>
        </div>

        <Link
          href="/user/opportunities"
          className="pb-banner-btn"
          style={{ height: 38, padding: "0 20px", borderRadius: 9999, fontSize: 13, background: "#0066FF", color: "#ffffff", display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none", fontWeight: 700 }}
        >
          <span>Explore Opportunities</span>
          <ArrowRight size={14} strokeWidth={2.4} />
        </Link>
      </div>
    </div>
  );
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

function TravelMateThumb() {
  return (
    <div style={{ width: "100%", height: "100%", background: "#0a0d14", position: "relative", display: "flex", flexDirection: "column", padding: "12px 14px", justifyContent: "space-between", overflow: "hidden" }}>
      <div style={{ zIndex: 2 }}>
        <span style={{ color: "#ffffff", fontSize: 13, fontWeight: 800, letterSpacing: "-0.3px", fontFamily: "inherit" }}>TravelMate</span>
      </div>
      
      {/* Mobile phones mockup */}
      <div style={{ position: "relative", display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "flex-end", height: 86, zIndex: 2, marginRight: -4, marginBottom: -6 }}>
        {/* Dark Phone */}
        <div style={{ width: 56, height: 86, borderRadius: "10px 10px 0 0", background: "linear-gradient(180deg, #0f172a 0%, #1e1b4b 60%, #1e3a8a 100%)", border: "1.5px solid #334155", borderBottom: "none", padding: "5px 4px", display: "flex", flexDirection: "column", gap: 4, boxShadow: "0 -2px 10px rgba(0,0,0,0.5)" }}>
          {/* Status bar */}
          <div style={{ width: 14, height: 2, borderRadius: 1, background: "#475569", margin: "0 auto" }} />
          {/* Glow Map Orb */}
          <div style={{ width: 22, height: 22, borderRadius: "50%", background: "radial-gradient(circle, #38bdf8 0%, #1d4ed8 70%, transparent 100%)", margin: "2px auto", boxShadow: "0 0 10px #38bdf8", display: "grid", placeItems: "center" }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#ffffff" }} />
          </div>
          {/* Card */}
          <div style={{ width: "100%", height: 18, borderRadius: 4, background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)", padding: 2, display: "flex", flexDirection: "column", gap: 2 }}>
            <div style={{ width: "70%", height: 3, borderRadius: 1.5, background: "#38bdf8" }} />
            <div style={{ width: "45%", height: 2.5, borderRadius: 1.5, background: "#94a3b8" }} />
          </div>
        </div>

        {/* Light Phone */}
        <div style={{ width: 56, height: 92, borderRadius: "10px 10px 0 0", background: "#ffffff", border: "1.5px solid #cbd5e1", borderBottom: "none", padding: "5px 4px", display: "flex", flexDirection: "column", gap: 4, boxShadow: "0 -4px 14px rgba(0,0,0,0.15)" }}>
          {/* Status notch */}
          <div style={{ width: 16, height: 2.5, borderRadius: 1.5, background: "#0f172a", margin: "0 auto" }} />
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, padding: "0 2px" }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#3b82f6" }} />
            <div style={{ width: "60%", height: 3, borderRadius: 1.5, background: "#0f172a" }} />
          </div>
          {/* Itinerary card */}
          <div style={{ width: "100%", height: 32, borderRadius: 4, background: "#f8fafc", border: "1px solid #e2e8f0", padding: 3, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ width: "85%", height: 3, borderRadius: 1.5, background: "#2563eb" }} />
            <div style={{ width: "55%", height: 2.5, borderRadius: 1.5, background: "#94a3b8" }} />
            <div style={{ width: "100%", height: 10, borderRadius: 3, background: "#eff6ff", border: "1px solid #dbeafe" }} />
          </div>
        </div>
      </div>
      
      {/* Background starlight / map nodes */}
      <div style={{ position: "absolute", top: 12, right: 20, width: 2, height: 2, borderRadius: "50%", background: "#ffffff", boxShadow: "14px 18px 0 #38bdf8, 32px 8px 0 rgba(255,255,255,0.8)" }} />
    </div>
  );
}

function GreenCartThumb() {
  return (
    <div style={{ width: "100%", height: "100%", background: "#f8fafc", position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", overflow: "hidden", padding: "10px 14px" }}>
      {/* Left Houseplant */}
      <div style={{ position: "relative", zIndex: 3, width: 44, height: 76, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", flexShrink: 0 }}>
        {/* Leaves */}
        <svg width="44" height="52" viewBox="0 0 44 52" fill="none" style={{ marginBottom: -4 }}>
          {/* Leaf Left */}
          <path d="M22 36C14 34 6 24 8 12C14 14 20 24 22 36Z" fill="#15803d" />
          <path d="M22 36C18 28 12 18 10 14" stroke="#86efac" strokeWidth="0.8" />
          {/* Leaf Center Top */}
          <path d="M22 36C20 22 20 8 22 2C24 8 24 22 22 36Z" fill="#22c55e" />
          <path d="M22 36V6" stroke="#bbf7d0" strokeWidth="0.8" />
          {/* Leaf Right */}
          <path d="M22 36C30 34 38 24 36 12C30 14 24 24 22 36Z" fill="#16a34a" />
          <path d="M22 36C26 28 32 18 34 14" stroke="#86efac" strokeWidth="0.8" />
        </svg>
        {/* Pot */}
        <div style={{ width: 26, height: 24, borderRadius: "2px 2px 8px 8px", background: "linear-gradient(180deg, #ffffff 0%, #e2e8f0 100%)", border: "1px solid #cbd5e1", boxShadow: "0 2px 6px rgba(0,0,0,0.06)", position: "relative" }}>
          <div style={{ width: "100%", height: 3, background: "#475569", borderRadius: "1px 1px 0 0" }} />
        </div>
      </div>

      {/* Right Web Mockup Cards */}
      <div style={{ position: "relative", zIndex: 2, display: "flex", gap: 8, alignItems: "flex-end", marginRight: -6 }}>
        {/* Main Store Mockup */}
        <div style={{ width: 96, height: 80, borderRadius: 8, background: "#ffffff", boxShadow: "0 6px 16px rgba(0,0,0,0.08)", border: "1px solid #e2e8f0", padding: "6px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
          {/* Navbar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9", paddingBottom: 4 }}>
            <span style={{ fontSize: 9, fontWeight: 800, color: "#16a34a", letterSpacing: "-0.2px" }}>GreenCart</span>
            <div style={{ width: 14, height: 4, borderRadius: 2, background: "#dcfce7" }} />
          </div>
          {/* Banner */}
          <div style={{ width: "100%", height: 20, borderRadius: 4, background: "linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)", display: "flex", alignItems: "center", padding: "0 4px" }}>
            <div style={{ width: "50%", height: 3, borderRadius: 1.5, background: "#15803d" }} />
          </div>
          {/* Product Cards Row */}
          <div style={{ display: "flex", gap: 4 }}>
            <div style={{ flex: 1, height: 26, borderRadius: 4, background: "#f8fafc", border: "1px solid #e2e8f0", padding: 2, display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ width: "100%", height: 12, borderRadius: 2, background: "#ecfdf5" }} />
              <div style={{ width: "70%", height: 2.5, borderRadius: 1, background: "#16a34a" }} />
            </div>
            <div style={{ flex: 1, height: 26, borderRadius: 4, background: "#f8fafc", border: "1px solid #e2e8f0", padding: 2, display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ width: "100%", height: 12, borderRadius: 2, background: "#f1f5f9" }} />
              <div style={{ width: "50%", height: 2.5, borderRadius: 1, background: "#94a3b8" }} />
            </div>
          </div>
        </div>

        {/* Fanned Secondary Card */}
        <div style={{ width: 34, height: 68, borderRadius: 6, background: "#ffffff", boxShadow: "0 4px 12px rgba(0,0,0,0.06)", border: "1px solid #e2e8f0", padding: 4, display: "flex", flexDirection: "column", gap: 3 }}>
          <div style={{ width: "100%", height: 16, borderRadius: 3, background: "#dcfce7" }} />
          <div style={{ width: "80%", height: 3, borderRadius: 1, background: "#22c55e" }} />
          <div style={{ width: "60%", height: 2, borderRadius: 1, background: "#cbd5e1" }} />
        </div>
      </div>
    </div>
  );
}

function SustainableLivingThumb() {
  return (
    <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg, #064e3b 0%, #022c22 100%)", position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "12px 14px", overflow: "hidden" }}>
      {/* Botanical Foliage Background Illustration */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} viewBox="0 0 200 125" preserveAspectRatio="xMidYMid slice" fill="none">
        <path d="M-10 130C30 90 60 40 40 -10C80 20 90 70 80 130Z" fill="#047857" opacity="0.6" />
        <path d="M120 140C90 90 110 30 170 -10C180 50 160 100 210 130Z" fill="#065f46" opacity="0.7" />
        <path d="M70 130C100 80 140 50 200 60C170 100 130 120 70 130Z" fill="#10b981" opacity="0.35" />
        {/* Leaf Veins */}
        <path d="M-10 130C40 70 50 10 40 -10" stroke="#34d399" strokeWidth="1" opacity="0.4" />
        <path d="M120 140C130 80 150 20 170 -10" stroke="#34d399" strokeWidth="1" opacity="0.4" />
      </svg>

      {/* Top Title */}
      <div style={{ position: "relative", zIndex: 2 }}>
        <div style={{ color: "#ffffff", fontSize: 13, fontWeight: 800, lineHeight: 1.15, textShadow: "0 2px 4px rgba(0,0,0,0.5)" }}>
          Sustainable<br />Living
        </div>
      </div>

      {/* Center Translucent Glass Play Button */}
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", zIndex: 3 }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: "rgba(255,255,255,0.22)", backdropFilter: "blur(6px)", border: "2px solid rgba(255,255,255,0.9)", display: "grid", placeItems: "center", boxShadow: "0 6px 16px rgba(0,0,0,0.4)" }}>
          <Play size={15} fill="#ffffff" color="#ffffff" style={{ marginLeft: 2 }} />
        </div>
      </div>

      {/* Bottom Tag / Accent */}
      <div style={{ position: "relative", zIndex: 2, display: "flex", gap: 4 }}>
        <div style={{ width: 14, height: 4, borderRadius: 2, background: "#10b981" }} />
        <div style={{ width: 22, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.4)" }} />
      </div>
    </div>
  );
}

function EduTrackThumb() {
  return (
    <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg, #e8f0fe 0%, #f0f6ff 100%)", position: "relative", display: "flex", alignItems: "center", justifyContent: "center", padding: "10px 12px", overflow: "hidden" }}>
      <div style={{ position: "relative", zIndex: 2, display: "flex", gap: 8, alignItems: "center" }}>
        {/* EduTrack Dashboard Window */}
        <div style={{ width: 104, height: 82, borderRadius: 8, background: "#ffffff", border: "1px solid #bfdbfe", boxShadow: "0 6px 16px rgba(37,99,235,0.12)", padding: "7px 8px", display: "flex", flexDirection: "column", gap: 5 }}>
          {/* Top Bar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 9, fontWeight: 800, color: "#1d4ed8", letterSpacing: "-0.2px" }}>EduTrack</span>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#f59e0b" }} />
          </div>
          {/* Course Progress Card */}
          <div style={{ width: "100%", height: 30, borderRadius: 5, background: "#f0f7ff", border: "1px solid #dbeafe", padding: 4, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ width: "65%", height: 3.5, background: "#2563eb", borderRadius: 2 }} />
            <div style={{ width: "40%", height: 2.5, background: "#93c5fd", borderRadius: 1.5 }} />
            {/* Progress bar */}
            <div style={{ width: "100%", height: 4, background: "#e2e8f0", borderRadius: 2, marginTop: 2, overflow: "hidden" }}>
              <div style={{ width: "68%", height: "100%", background: "#2563eb", borderRadius: 2 }} />
            </div>
          </div>
          {/* Stat Badges */}
          <div style={{ display: "flex", gap: 4 }}>
            <div style={{ flex: 1, height: 14, background: "#f8fafc", borderRadius: 3, border: "1px solid #e2e8f0" }} />
            <div style={{ flex: 1, height: 14, background: "#f8fafc", borderRadius: 3, border: "1px solid #e2e8f0" }} />
            <div style={{ width: 24, height: 14, background: "#2563eb", borderRadius: 3 }} />
          </div>
        </div>

        {/* Mobile Screen Mockup */}
        <div style={{ width: 44, height: 72, borderRadius: 7, background: "#ffffff", border: "1px solid #bfdbfe", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", padding: 4, display: "flex", flexDirection: "column", gap: 3 }}>
          <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#38bdf8", margin: "0 auto" }} />
          <div style={{ width: "85%", height: 2.5, background: "#cbd5e1", borderRadius: 1, margin: "0 auto" }} />
          <div style={{ width: "100%", height: 20, background: "#eff6ff", borderRadius: 4, border: "1px solid #dbeafe", marginTop: "auto" }} />
        </div>
      </div>
    </div>
  );
}

function ContentCreatorThumb() {
  return (
    <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg, #240046 0%, #3c096c 50%, #5a189a 100%)", position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "12px 14px", overflow: "hidden" }}>
      {/* Title */}
      <div style={{ zIndex: 2 }}>
        <div style={{ color: "#ffffff", fontSize: 13, fontWeight: 800, lineHeight: 1.15 }}>
          Content<br />Creator
        </div>
      </div>

      {/* 3D Glossy Clay Shapes */}
      <div style={{ position: "absolute", right: 6, bottom: 4, zIndex: 1, width: 84, height: 84 }}>
        <svg width="84" height="84" viewBox="0 0 84 84" fill="none">
          <defs>
            <radialGradient id="sphereGrad1" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="60%" stopColor="#c026d3" />
              <stop offset="100%" stopColor="#701a75" />
            </radialGradient>
            <radialGradient id="sphereGrad2" cx="30%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#e879f9" />
              <stop offset="50%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#3b0764" />
            </radialGradient>
          </defs>
          {/* Main 3D Glossy Blob */}
          <path d="M48 20 C65 15 78 30 75 48 C72 65 52 75 36 68 C22 62 25 45 34 32 C40 24 38 23 48 20 Z" fill="url(#sphereGrad1)" opacity="0.9" />
          {/* Foreground Sphere */}
          <circle cx="56" cy="54" r="16" fill="url(#sphereGrad2)" />
          {/* Specular Highlight */}
          <circle cx="52" cy="50" r="4" fill="#ffffff" opacity="0.4" />
          <circle cx="28" cy="42" r="8" fill="#ec4899" opacity="0.75" />
        </svg>
      </div>

      {/* Bottom Pills */}
      <div style={{ zIndex: 2, display: "flex", gap: 5 }}>
        <span style={{ fontSize: 9, fontWeight: 700, padding: "2.5px 6px", borderRadius: 4, background: "rgba(255,255,255,0.18)", color: "#ffffff", backdropFilter: "blur(4px)" }}>Templates</span>
        <span style={{ fontSize: 9, fontWeight: 700, padding: "2.5px 6px", borderRadius: 4, background: "rgba(255,255,255,0.18)", color: "#ffffff", backdropFilter: "blur(4px)" }}>Media</span>
      </div>
    </div>
  );
}

function BookmarksHeroVisual() {
  return (
    <div className="pb-bookmark-hero-art">
      {/* Tilted colorful background cards */}
      <div className="pb-app-fan-card pb-app-fan-yellow" />
      <div className="pb-app-fan-card pb-app-fan-green" />
      <div className="pb-app-fan-card pb-app-fan-blue" />

      {/* Center White Card with Blue Ribbon */}
      <div className="pb-bookmark-center-card">
        {/* Ribbon Bookmark with authentic notched tail */}
        <svg width="38" height="48" viewBox="0 0 38 48" fill="none" style={{ filter: "drop-shadow(0 4px 10px rgba(0, 102, 255, 0.4))" }}>
          <path d="M4 2C4 0.9 4.9 0 6 0H32C33.1 0 34 0.9 34 2V46L19 36L4 46V2Z" fill="#0066FF" />
        </svg>
      </div>

      {/* Script text with underline */}
      <div className="pb-app-script-text">
        Save today.<br />Build tomorrow.
        <svg width="60" height="9" viewBox="0 0 60 9" fill="none" style={{ marginTop: 4, display: "block" }}>
          <path d="M2 3C16 2 34 2.5 56 2" stroke="#1e293b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 6.5C24 6 42 6.5 52 6" stroke="#1e293b" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

const STATIC_BOOKMARKS = [
  {
    id: "bm-1",
    title: "TravelMate – Travel Planning App",
    author: "My Proof",
    type: "proof",
    category: "Saved Proofs",
    savedDate: "Saved on 12 Sep 2026",
    description: "A mobile app to plan and share travel itineraries with friends.",
    tags: ["UI/UX", "Product Design", "Mobile App"],
    meta: [
      { type: "views", label: "245 views" },
      { type: "likes", label: "32 likes" },
      { type: "date", label: "Created on 12 Aug 2026" },
    ],
    actionText: "View Proof",
    actionHref: "/user/proofs",
    thumb: "travelmate",
  },
  {
    id: "bm-2",
    title: "Brand Identity Design for GreenCart",
    author: "My Proof",
    type: "proof",
    category: "Saved Proofs",
    savedDate: "Saved on 10 Sep 2026",
    description: "Complete brand identity and visual design for an eco-friendly eCommerce brand.",
    tags: ["Graphic Design", "Branding", "Visual Identity"],
    meta: [
      { type: "views", label: "180 views" },
      { type: "likes", label: "25 likes" },
      { type: "date", label: "Created on 5 Aug 2026" },
    ],
    actionText: "View Proof",
    actionHref: "/user/proofs",
    thumb: "greencart",
  },
  {
    id: "bm-3",
    title: "Sustainable Living – Awareness Video",
    author: "My Proof",
    type: "proof",
    category: "Saved Proofs",
    savedDate: "Saved on 8 Sep 2026",
    description: "A short video to spread awareness about sustainable living practices.",
    tags: ["Video Editing", "Content Creation", "Social Impact"],
    meta: [
      { type: "views", label: "310 views" },
      { type: "likes", label: "48 likes" },
      { type: "date", label: "Created on 28 Jul 2026" },
    ],
    actionText: "View Proof",
    actionHref: "/user/proofs",
    thumb: "sustainable",
  },
  {
    id: "bm-4",
    title: "Product Designer (Intern)",
    author: "Google",
    type: "opportunity",
    category: "Opportunities",
    savedDate: "Saved on 5 Sep 2026",
    description: "Work on user-centric products that impact millions of users worldwide.",
    tags: ["UI/UX", "Figma", "User Research", "Product Design"],
    meta: [
      { type: "location", label: "Bengaluru, India" },
      { type: "duration", label: "3 months" },
      { type: "openings", label: "10 openings" },
    ],
    actionText: "View Details",
    actionHref: "/user/opportunities",
    thumb: "edutrack",
  },
  {
    id: "bm-5",
    title: "Content Creator (Part-time)",
    author: "Notion",
    type: "opportunity",
    category: "Opportunities",
    savedDate: "Saved on 1 Sep 2026",
    description: "Create visual content and templates for our creator community.",
    tags: ["Graphic Design", "Content Creation", "Branding"],
    meta: [
      { type: "mode", label: "Remote" },
      { type: "duration", label: "1 month" },
      { type: "openings", label: "5 openings" },
    ],
    actionText: "View Details",
    actionHref: "/user/opportunities",
    thumb: "contentcreator",
  },
];

function UserBookmarks({ profile, data }: { profile: User } & DataProfileProps) {
  const [activeTab, setActiveTab] = useState<string>("Saved Proofs");
  const [searchQuery, setSearchQuery] = useState("");
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({
    "bm-1": true,
    "bm-2": true,
    "bm-3": true,
    "bm-4": true,
    "bm-5": true,
  });

  function toggleSave(id: string) {
    setSavedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const filteredItems = STATIC_BOOKMARKS.filter((item) => {
    if (activeTab === "Opportunities" && item.category !== "Opportunities") return false;
    if (activeTab === "Challenges") return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = item.title.toLowerCase().includes(q);
      const matchAuthor = item.author.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchTags = item.tags.some((t) => t.toLowerCase().includes(q));
      if (!matchTitle && !matchAuthor && !matchDesc && !matchTags) return false;
    }
    return true;
  });

  return (
    <div style={{ maxWidth: 1160, marginInline: "auto" }}>
      {/* Hero Banner */}
      <div className="pb-bookmark-hero-banner">
        <div>
          <span style={{ fontSize: 13.5, fontWeight: 750, color: "#0f172a", marginBottom: 6, display: "block" }}>Bookmarks</span>
          <h1 className="pb-opp-hero-title">
            Your <span style={{ color: "#0066FF" }}>saved opportunities.</span>
          </h1>
          <p className="pb-opp-hero-desc">
            Keep track of the opportunities, proofs and challenges you're interested in.
          </p>
        </div>
        <BookmarksHeroVisual />
      </div>

      {/* Tabs & Search Controls */}
      <div className="pb-app-tabs-bar">
        <div className="pb-app-tabs-group">
          <button
            type="button"
            onClick={() => setActiveTab("All")}
            className={`pb-app-tab-btn ${activeTab === "All" ? "active" : ""}`}
          >
            All (12)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("Opportunities")}
            className={`pb-app-tab-btn ${activeTab === "Opportunities" ? "active" : ""}`}
          >
            Opportunities (8)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("Saved Proofs")}
            className={`pb-app-tab-btn ${activeTab === "Saved Proofs" ? "active" : ""}`}
          >
            Saved Proofs (3)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("Challenges")}
            className={`pb-app-tab-btn ${activeTab === "Challenges" ? "active" : ""}`}
          >
            Challenges (1)
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div className="pb-opp-search-input-wrap" style={{ width: 220 }}>
            <Search size={14} style={{ position: "absolute", left: 14, color: "#94a3b8" }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your bookmarks..."
              style={{ height: 36, padding: "0 14px 0 36px", fontSize: 12.5 }}
            />
          </div>
          <div className="pb-opp-sort-wrap">
            <span>Sort by</span>
            <select className="pb-opp-sort-select" style={{ height: 36, fontSize: 12.5 }}>
              <option value="Latest">Latest</option>
              <option value="Oldest">Oldest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bookmarks Cards Feed */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        {filteredItems.map((item) => {
          const isSaved = savedMap[item.id] !== false;
          return (
            <div key={item.id} className="pb-bookmark-item-card">
              {/* Left Thumbnail Graphic */}
              <div className="pb-bookmark-thumb-wrap">
                {item.thumb === "travelmate" && <TravelMateThumb />}
                {item.thumb === "greencart" && <GreenCartThumb />}
                {item.thumb === "sustainable" && <SustainableLivingThumb />}
                {item.thumb === "edutrack" && <EduTrackThumb />}
                {item.thumb === "contentcreator" && <ContentCreatorThumb />}
              </div>

              {/* Center Content */}
              <div className="pb-bookmark-col-center">
                <span className={item.type === "proof" ? "pb-bookmark-badge-proof" : "pb-bookmark-badge-opp"}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor", display: "inline-block" }} />
                  {item.type === "proof" ? "Proof" : "Opportunity"}
                </span>
                <h2 className="pb-opp-role-title" style={{ marginTop: 5 }}>
                  {item.title}
                </h2>
                <div className="pb-opp-company-name" style={{ marginTop: 2 }}>{item.author}</div>
                <p className="pb-opp-description" style={{ marginTop: 6 }}>{item.description}</p>

                <div className="pb-opp-skills-row" style={{ marginTop: 8 }}>
                  {item.tags.map((t, idx) => (
                    <span key={idx} className="pb-bookmark-skill-tag">
                      {t}
                    </span>
                  ))}
                </div>

                <div className="pb-opp-meta-row" style={{ marginTop: 10 }}>
                  {item.meta.map((m, idx) => {
                    let IconComponent = Eye;
                    if (m.type === "likes") IconComponent = Heart;
                    else if (m.type === "date" || m.type === "duration") IconComponent = Calendar;
                    else if (m.type === "location") IconComponent = MapPinIcon;
                    else if (m.type === "mode") IconComponent = Globe;
                    else if (m.type === "openings") IconComponent = Users;

                    return (
                      <span key={idx} className="pb-opp-meta-item">
                        <IconComponent size={13} /> {m.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Top info & Bottom action */}
              <div className="pb-bookmark-col-right">
                <div className="pb-bookmark-top-right-meta">
                  <span className="pb-bookmark-saved-date">{item.savedDate}</span>
                  <button
                    type="button"
                    onClick={() => toggleSave(item.id)}
                    className="pb-bookmark-ribbon-btn"
                    aria-label="Bookmark"
                  >
                    <Bookmark size={18} fill={isSaved ? "#0066FF" : "none"} color={isSaved ? "#0066FF" : "#94a3b8"} />
                  </button>
                  <button
                    type="button"
                    className="pb-bookmark-dots-btn"
                    aria-label="Options"
                  >
                    <MoreVertical size={16} />
                  </button>
                </div>

                <Link href={item.actionHref} className="pb-bookmark-btn">
                  <span>{item.actionText}</span>
                  <ArrowRight size={14} strokeWidth={2.2} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Promotional Banner */}
      <div className="pb-app-bottom-banner">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ffffff", border: "1px solid #dbeafe", boxShadow: "0 2px 8px rgba(0, 102, 255, 0.08)", display: "grid", placeItems: "center", flexShrink: 0 }}>
            <svg width="20" height="26" viewBox="0 0 20 26" fill="none">
              <path d="M2 2C2 0.9 2.9 0 4 0H16C17.1 0 18 0.9 18 2V25L10 19L2 25V2Z" fill="#0066FF" />
            </svg>
          </div>
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: "#0f172a", margin: "0 0 2px 0" }}>
              Keep exploring. Save what matters.
            </h3>
            <p style={{ fontSize: 12.5, color: "#64748b", margin: 0 }}>
              Build your future by keeping track of the best opportunities, proofs and challenges.
            </p>
          </div>
        </div>

        <Link
          href="/user/opportunities"
          className="pb-banner-btn"
          style={{ height: 38, padding: "0 20px", borderRadius: 9999, fontSize: 13, background: "#0066FF", color: "#ffffff", display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none", fontWeight: 700 }}
        >
          <span>Explore Opportunities</span>
          <ArrowRight size={14} strokeWidth={2.4} />
        </Link>
      </div>
    </div>
  );
}

