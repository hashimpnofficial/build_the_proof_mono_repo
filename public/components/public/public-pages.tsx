/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Code,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Heart,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Palette,
  Phone,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Target,
  UploadCloud,
  User,
  Users,
  Video,
  Wrench,
  Zap,
  Laptop,
} from "lucide-react";
import { LoadingSkeleton, VerificationBadge } from "@/components/common";
import { getPublicBuilderProfile, getPublicBuilderProofs, getPublicProofBySlug, listPublicProofs, recordProofView } from "@/lib/api/public-data";
import { roleAppHref } from "@/lib/role-apps";
import type { ProofContentBlock, PublicBuilderProfileDto, PublicProofDto } from "@/types";

const CATEGORIES = [
  { name: "AI", icon: Code, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Design", icon: Palette, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Marketing", icon: Megaphone, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Content", icon: Video, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Technology", icon: Laptop, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Business", icon: BarChart3, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Automation", icon: Settings, bg: "#ebf4fe", color: "#0066FF" },
  { name: "Other", icon: MoreHorizontal, bg: "#ebf4fe", color: "#0066FF" },
];

const PROCESS_STEPS = [
  {
    num: "01",
    title: "BUILD",
    desc: "Work on a real project. Solve a problem.",
    icon: Wrench,
    bg: "#f3e8ff",
    color: "#9333ea",
  },
  {
    num: "02",
    title: "DOCUMENT",
    desc: "Show your process, decisions and outcomes.",
    icon: FileText,
    bg: "#e0f2fe",
    color: "#0284c7",
  },
  {
    num: "03",
    title: "VERIFY",
    desc: "Make your work more credible with verification.",
    icon: ShieldCheck,
    bg: "#dcfce7",
    color: "#16a34a",
  },
  {
    num: "04",
    title: "SHOWCASE",
    desc: "Publish your proof for the world to see.",
    icon: Share2,
    bg: "#ffedd5",
    color: "#ea580c",
  },
  {
    num: "05",
    title: "GET DISCOVERED",
    desc: "Companies find you based on your actual work.",
    icon: Users,
    bg: "#ffe4e6",
    color: "#e11d48",
  },
];

export interface ExploreProofItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  description: string;
  image: string;
  creator: {
    name: string;
    role: string;
    avatar: string;
    username: string;
  };
  skills: string[];
  metrics: {
    views: number;
    likes: number;
  };
  verified: boolean;
}

export const CURATED_EXPLORE_PROOFS: ExploreProofItem[] = [
  {
    id: "p1",
    title: "Fitness App UI Design & Design System",
    slug: "fitness-app-ui-design",
    category: "Design",
    description: "Complete UX architecture, clickable interactive prototypes, and atomic component library for an active community workout mobile app.",
    image: "/images/fitness_app_thumb.jpg",
    creator: {
      name: "Sneha K",
      role: "Lead UI/UX Designer",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&h=80&fit=crop&crop=face",
      username: "snehak",
    },
    skills: ["Figma", "UI Design", "Mobile UX", "Design Systems"],
    metrics: { views: 4620, likes: 320 },
    verified: true,
  },
  {
    id: "p2",
    title: "E-commerce Headless Storefront & Checkout",
    slug: "e-commerce-landing-page",
    category: "Web & Full-Stack",
    description: "Production-ready headless storefront built on Next.js 15, Tailwind CSS, and Stripe with 99+ Lighthouse performance scores.",
    image: "/images/saas_landing_thumb.jpg",
    creator: {
      name: "Aisha Rahman",
      role: "Full-Stack Engineer",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face",
      username: "aishar",
    },
    skills: ["Next.js", "TypeScript", "Tailwind CSS", "Stripe API"],
    metrics: { views: 3210, likes: 248 },
    verified: true,
  },
  {
    id: "p3",
    title: "Brand Identity System – Riyah Studio",
    slug: "brand-identity-system-riyah",
    category: "Design",
    description: "Complete visual identity, typographic guidelines, sustainable packaging, and digital collateral for an artisanal design studio.",
    image: "/images/riyah_brand.jpg",
    creator: {
      name: "Nikhil S",
      role: "Brand Strategist",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face",
      username: "nikhils",
    },
    skills: ["Branding", "Art Direction", "Typography", "Packaging"],
    metrics: { views: 2450, likes: 210 },
    verified: true,
  },
  {
    id: "p4",
    title: "Omnichannel Growth & Acquisition for D2C Brand",
    slug: "marketing-campaign-d2c",
    category: "Marketing",
    description: "Full-funnel organic and performance acquisition strategy delivering 3.4x ROAS and +140% monthly subscriber growth.",
    image: "/images/marketing_campaign.jpg",
    creator: {
      name: "Riyaz M",
      role: "Growth & Performance Lead",
      avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face",
      username: "riyazm",
    },
    skills: ["Growth Marketing", "Google Analytics 4", "Meta Ads", "SEO Strategy"],
    metrics: { views: 1890, likes: 154 },
    verified: true,
  },
  {
    id: "p5",
    title: "The Shift – Narrative Visual Direction & Short Film",
    slug: "short-film-the-shift",
    category: "Media",
    description: "Cinematic narrative exploring modern creative burnout, edited and color-graded in DaVinci Resolve with an original soundtrack.",
    image: "/images/film_shift.jpg",
    creator: {
      name: "Vishnu PK",
      role: "Visual Storyteller & Director",
      avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=80&h=80&fit=crop&crop=face",
      username: "vishnupk",
    },
    skills: ["DaVinci Resolve", "Cinematography", "Sound Design", "Directing"],
    metrics: { views: 4910, likes: 372 },
    verified: true,
  },
  {
    id: "p6",
    title: "MediTrack – Hospital Patient & EHR Management System",
    slug: "meditrack-healthcare-dashboard",
    category: "Web & Full-Stack",
    description: "HIPAA-conscious triage scheduling, real-time vital telemetry, and patient charting dashboard with granular role-based permissions.",
    image: "/images/project_meditrack.jpg",
    creator: {
      name: "Dr. Farhan A",
      role: "HealthTech Engineer",
      avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=80&h=80&fit=crop&crop=face",
      username: "farhana",
    },
    skills: ["React", "Node.js", "PostgreSQL", "HIPAA Compliance"],
    metrics: { views: 2980, likes: 195 },
    verified: true,
  },
  {
    id: "p7",
    title: "MindMate – AI-Powered Cognitive Wellness Journal",
    slug: "mindmate-ai-wellness",
    category: "AI & ML",
    description: "Conversational mental health companion applying CBT techniques, mood analysis vectors, and privacy-first local storage.",
    image: "/images/project_mindmate.jpg",
    creator: {
      name: "Ananya Sen",
      role: "Applied AI Researcher",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face",
      username: "ananyas",
    },
    skills: ["Python", "PyTorch", "LLM Fine-Tuning", "FastAPI"],
    metrics: { views: 5120, likes: 430 },
    verified: true,
  },
  {
    id: "p8",
    title: "GreenSteps – Community Eco-Impact & Carbon Tracker",
    slug: "greensteps-carbon-tracker",
    category: "Design",
    description: "Behavioral-economics powered mobile interface gamifying daily carbon reduction through peer challenges and micro-rewards.",
    image: "/images/project_greensteps.jpg",
    creator: {
      name: "Kavya N",
      role: "Product Designer",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&h=80&fit=crop&crop=face",
      username: "kavyan",
    },
    skills: ["Product Design", "Figma", "Behavioral Design", "Prototyping"],
    metrics: { views: 2130, likes: 168 },
    verified: true,
  },
  {
    id: "p9",
    title: "Autonomous Lead Enrichment & CRM Sync Engine",
    slug: "autonomous-workflow-bot",
    category: "Automation",
    description: "Event-driven workflow routing prospective company leads, enriching firmographic data, and scheduling calendar invites autonomously.",
    image: "/images/hero_student.jpg",
    creator: {
      name: "Afnan K",
      role: "Automation Specialist",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face",
      username: "afnank",
    },
    skills: ["Python", "Webhooks", "Zapier", "HubSpot API"],
    metrics: { views: 3410, likes: 280 },
    verified: true,
  },
];

export const FEATURED_PROOFS_MOCKUP = CURATED_EXPLORE_PROOFS.map((p) => ({
  id: p.id,
  title: p.title,
  author: p.creator.name,
  avatar: p.creator.avatar,
  image: p.image,
  tags: p.skills.slice(0, 3),
  views: p.metrics.views >= 1000 ? `${(p.metrics.views / 1000).toFixed(1)}K` : `${p.metrics.views}`,
  likes: `${p.metrics.likes}`,
  slug: p.slug,
}));

export function ExploreProofCard({ proof }: { proof: ExploreProofItem }) {
  const [bookmarked, setBookmarked] = useState(false);
  const [likes, setLikes] = useState(proof.metrics.likes);
  const [liked, setLiked] = useState(false);

  const toggleLike = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (liked) {
      setLikes((prev) => prev - 1);
      setLiked(false);
    } else {
      setLikes((prev) => prev + 1);
      setLiked(true);
    }
  };

  const toggleBookmark = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBookmarked((prev) => !prev);
  };

  return (
    <article className="proof-card-premium">
      <Link href={`/proofs/${proof.slug}`} style={{ textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column", height: "100%" }}>
        {/* Cover Thumbnail */}
        <div className="proof-card-thumb-wrap">
          <img src={proof.image} alt={proof.title} className="proof-card-thumb-img" />
          <span className="proof-card-category-tag">{proof.category}</span>
          {proof.verified && (
            <span className="proof-card-verified-badge" title="Verified Proof">
              <Check size={14} strokeWidth={3} />
            </span>
          )}
        </div>

        {/* Card Body */}
        <div className="proof-card-body">
          <h3 className="proof-card-title">{proof.title}</h3>
          <p className="proof-card-desc">{proof.description}</p>

          {/* Creator Info */}
          <div className="proof-card-creator">
            <img
              src={proof.creator.avatar}
              alt={proof.creator.name}
              className="proof-card-creator-avatar"
            />
            <div>
              <div className="proof-card-creator-name">{proof.creator.name}</div>
              <div className="proof-card-creator-role">{proof.creator.role}</div>
            </div>
          </div>

          {/* Skills Tags */}
          <div className="proof-card-tags">
            {proof.skills.slice(0, 3).map((tag) => (
              <span key={tag} className="proof-card-tag">
                {tag}
              </span>
            ))}
          </div>

          {/* Footer Metrics */}
          <div className="proof-card-footer">
            <div className="proof-card-stats">
              <span className="proof-card-stat-item" title={`${proof.metrics.views.toLocaleString()} views`}>
                <Eye size={13} />
                <span>{proof.metrics.views >= 1000 ? `${(proof.metrics.views / 1000).toFixed(1)}k` : proof.metrics.views}</span>
              </span>
              <button
                type="button"
                onClick={toggleLike}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  color: liked ? "#ef4444" : "#94a3b8",
                  padding: 0,
                }}
                title="Like this proof"
              >
                <Heart size={13} fill={liked ? "#ef4444" : "none"} />
                <span>{likes}</span>
              </button>
              <button
                type="button"
                onClick={toggleBookmark}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  color: bookmarked ? "#0066FF" : "#94a3b8",
                  padding: 0,
                }}
                title="Bookmark proof"
              >
                <Bookmark size={13} fill={bookmarked ? "#0066FF" : "none"} />
              </button>
            </div>

            <span className="proof-card-btn">
              View Proof <ArrowRight size={13} />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

const CANDIDATES = [
  {
    name: "Aisha Rahman",
    role: "UI/UX Designer",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face",
    tags: ["Figma", "UI Design", "UX Research"],
    proofs: "6 Proofs · 4 Verified",
    profileSlug: "aisha-rahman",
  },
  {
    name: "Nikhil S",
    role: "Growth Marketer",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face",
    tags: ["Marketing", "Analytics", "Content"],
    proofs: "8 Proofs · 5 Verified",
    profileSlug: "nikhil-s",
  },
  {
    name: "Vishnu PK",
    role: "Product Builder",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face",
    tags: ["No-Code", "Product", "Automation"],
    proofs: "5 Proofs · 3 Verified",
    profileSlug: "vishnu-pk",
  },
];

export function HomePage() {
  const [talentSearch, setTalentSearch] = useState("");
  const [homeProofCategory, setHomeProofCategory] = useState("all");

  return (
    <main id="main-content">
      {/* 1. HERO SECTION */}
      <section className="hero" style={{ padding: "32px 0 20px", overflow: "visible" }}>
        <div className="container">
          <div className="hero-canvas">
            <div className="hero-grid" style={{ alignItems: "center", gap: 48 }}>
              {/* Hero Left Content */}
              <div className="hero-content">
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#4b5563",
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    marginBottom: 8,
                  }}
                >
                  THE PROOF-OF-SKILLS PLATFORM
                </div>

                <h1
                  style={{
                    fontSize: "clamp(44px, 5.5vw, 76px)",
                    fontWeight: 900,
                    lineHeight: 1.05,
                    letterSpacing: "-0.04em",
                    margin: "12px 0 20px",
                    color: "#0f172a",
                  }}
                >
                  What will you <br />
                  <span style={{ color: "#0066FF" }}>build</span> today?
                </h1>

                <p
                  style={{
                    fontSize: 18,
                    color: "#475569",
                    lineHeight: 1.6,
                    maxWidth: 460,
                    margin: "0 0 28px",
                  }}
                >
                  Turn your skills into real work. Create proof.
                  <br />
                  Get discovered by companies.
                </p>

                {/* Dual Action Buttons */}
                <div className="hero-cta-group">
                  <Link href="/login" className="btn-blue-pill">
                    Create Your Proof <ArrowRight size={15} />
                  </Link>
                  <Link href="/proofs" className="btn-white-pill">
                    Explore Proofs <ArrowRight size={15} />
                  </Link>
                </div>

                {/* Social Proof Avatar Row */}
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div className="avatar-stack">
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1517841905240-472988babdf9?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=80&h=80&fit=crop&crop=face"
                      alt="Builder"
                      className="avatar-stack-item"
                    />
                  </div>
                  <span style={{ fontSize: 13, color: "#475569", fontWeight: 500 }}>
                    <strong>100+</strong> builders are showcasing their work
                  </span>
                </div>
              </div>

              {/* Hero Right Visual: Layered Card Mockup */}
              <div className="hero-mockup-wrap">
                {/* Tilted Blue Accent Backdrop Card */}
                <div className="hero-card-accent-backdrop" />

                {/* Top Floating Badge: Verified Proof */}
                <div className="hero-verified-pill">
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: "#10b981",
                      display: "grid",
                      placeItems: "center",
                      color: "#ffffff",
                      fontSize: 11,
                      fontWeight: 900,
                    }}
                  >
                    ✓
                  </span>
                  Verified Proof
                </div>

                {/* Main White Card */}
                <div className="hero-main-white-card">
                  {/* Inner Dark Card */}
                  <div className="hero-inner-dark-card">
                    <div className="hero-inner-card-grid">
                      <div>
                        <h3
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            margin: "0 0 8px",
                            color: "#ffffff",
                            letterSpacing: "-0.02em",
                          }}
                        >
                          Launch a SaaS Landing Page
                        </h3>
                        <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 14px", lineHeight: 1.5 }}>
                          A complete no-code SaaS landing page with marketing system.
                        </p>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {["No-Code", "Product", "Marketing"].map((t) => (
                            <span
                              key={t}
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "3px 9px",
                                borderRadius: 9999,
                                background: "#1e293b",
                                color: "#cbd5e1",
                              }}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div
                        style={{
                          borderRadius: 14,
                          overflow: "hidden",
                          border: "1px solid rgba(255, 255, 255, 0.12)",
                          height: 116,
                          boxShadow: "0 8px 20px rgba(0, 0, 0, 0.25)",
                        }}
                      >
                        <img
                          src="/images/saas_landing_thumb.jpg"
                          alt="SaaS Landing Page preview"
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Author & Stats Row on White Surface */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingTop: 16,
                      paddingInline: 6,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <img
                        src="/images/afnan_k.jpg"
                        alt="Afnan K"
                        style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover" }}
                      />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>Afnan K</div>
                        <div style={{ fontSize: 11, color: "#64748b" }}>Product Builder</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 12, color: "#475569", fontWeight: 500 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Eye size={14} /> 12.4K
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Heart size={14} /> 320
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Bookmark size={14} /> Save
                      </span>
                    </div>
                  </div>
                </div>

                {/* Handwritten Cursive Note with Arrow */}
                <div className="handwritten hero-handwritten-note">
                  <div>Real Skills</div>
                  <div>Real Projects</div>
                  <div>Real Opportunites</div>
                  <svg width="45" height="34" viewBox="0 0 45 34" fill="none" style={{ marginTop: 2 }}>
                    <path
                      d="M5 4 C 18 28, 32 28, 40 8"
                      stroke="#1e293b"
                      strokeWidth="2"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M34 16 L 40 8 L 32 6"
                      stroke="#1e293b"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CATEGORY FILTER STRIP */}
      <section className="container">
        <div className="category-strip">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link key={cat.name} href={`/proofs?category=${cat.name}`} className="category-item">
                <div className="category-icon-box" style={{ background: cat.bg, color: cat.color }}>
                  <Icon size={24} strokeWidth={2.2} />
                </div>
                <span className="category-label">{cat.name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. WHY BUILD THE PROOF */}
      <section className="page-section" style={{ padding: "64px 0" }}>
        <div className="container">
          <div className="hero-grid" style={{ alignItems: "center", gap: 56 }}>
            {/* Left Column */}
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#6b7280",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                WHY BUILD THE PROOF
              </div>

              <h2
                style={{
                  fontSize: "clamp(32px, 4vw, 52px)",
                  fontWeight: 900,
                  lineHeight: 1.1,
                  letterSpacing: "-0.035em",
                  margin: "10px 0 18px",
                  color: "#111827",
                }}
              >
                Skills open doors.
                <br />
                <span style={{ color: "#16a34a" }}>Proof</span> gets you inside.
              </h2>

              <p style={{ fontSize: 16, color: "#4b5563", lineHeight: 1.65, margin: "0 0 14px" }}>
                The world doesn&apos;t just need more certificates. It needs people who can do the work.
              </p>
              <p style={{ fontSize: 15, color: "#6b7280", lineHeight: 1.65, margin: "0 0 28px" }}>
                Build The Proof helps you turn your skills into real projects, document your process, and
                showcase your work to companies that value what you can do.
              </p>

              <div style={{ marginBottom: 40 }}>
                <Link href="/login" className="btn-black-pill">
                  Start Building Your Proof <ArrowRight size={15} />
                </Link>
              </div>

              {/* 4 Stats */}
              <div className="why-stats-grid">
                <div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>100+</div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Proofs Created</div>
                </div>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>50+</div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Proof Builders</div>
                </div>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>25+</div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Skills Categories</div>
                </div>
                <div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>10+</div>
                  <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>Companies Exploring</div>
                </div>
              </div>
            </div>

            {/* Right Column: Hoodie Visual + Floating Badges */}
            <div style={{ position: "relative", width: "100%", maxWidth: 500, marginInline: "auto" }}>
              <div
                style={{
                  borderRadius: 24,
                  overflow: "hidden",
                  boxShadow: "0 20px 44px rgba(0, 0, 0, 0.12)",
                  aspectRatio: "4 / 4.5",
                  background: "#f3f4f6",
                }}
              >
                <img
                  src="/images/hoodie_builder.jpg"
                  alt="Creator wearing Build Showcase Get Discovered hoodie"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>

              {/* Floating Pill 1: Ideas become projects */}
              <div className="why-floating-pill why-pill-1">
                <span>💡</span>
                <span>Ideas become projects</span>
              </div>

              {/* Floating Pill 2: Projects become proof */}
              <div className="why-floating-pill why-pill-2">
                <span>💼</span>
                <span>Projects become proof</span>
              </div>

              {/* Floating Pill 3: Proof creates opportunities */}
              <div className="why-floating-pill why-pill-3">
                <span>🚀</span>
                <span>Proof creates opportunities</span>
              </div>

              {/* Floating Green Card on Right */}
              <div className="why-floating-green-card">
                <div>Real Skills</div>
                <div>Real Projects</div>
                <div>Real People</div>
                <div>Real Opportunities</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. PROCESS: FROM SKILLS TO OPPORTUNITIES IN 5 SIMPLE STEPS */}
      <section className="page-section surface-section" style={{ padding: "64px 0" }}>
        <div className="container">
          <div style={{ textAlign: "center", maxWidth: 640, margin: "0 auto 36px" }}>
            <h2
              style={{
                fontSize: "clamp(28px, 3.5vw, 44px)",
                fontWeight: 900,
                letterSpacing: "-0.03em",
                margin: "0 0 10px",
                color: "#111827",
              }}
            >
              From Skills to Opportunities in{" "}
              <span style={{ color: "#16a34a" }}>5 Simple Steps.</span>
            </h2>
            <p style={{ fontSize: 16, color: "#6b7280", margin: 0 }}>
              A simple process to turn your work into real opportunities.
            </p>
          </div>

          <div className="steps-5-grid">
            {PROCESS_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div key={step.num} style={{ display: "flex", alignItems: "center", flex: 1, gap: 10 }}>
                  <div className="step-5-card">
                    <div className="step-5-icon-box" style={{ background: step.bg, color: step.color }}>
                      <Icon size={20} strokeWidth={2.4} />
                    </div>
                    <div className="step-5-num-title">
                      <span className="step-5-num">{step.num}</span>
                      <span className="step-5-title">{step.title}</span>
                    </div>
                    <div className="step-5-desc">{step.desc}</div>
                  </div>
                  {idx < PROCESS_STEPS.length - 1 && (
                    <div className="step-connector-arrow">
                      <ArrowRight size={20} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. FEATURED PROOFS / EXPLORE SECTION */}
      <section className="page-section" style={{ padding: "72px 0" }}>
        <div className="container">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 20, gap: 16, flexWrap: "wrap" }}>
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#0066FF",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#0066FF" }} />
                EXPLORE VERIFIED PROOFS
              </div>
              <h2
                style={{
                  fontSize: "clamp(26px, 3vw, 38px)",
                  fontWeight: 900,
                  letterSpacing: "-0.03em",
                  margin: 0,
                  color: "#0f172a",
                }}
              >
                Real work. Real people. Real possibilities.
              </h2>
            </div>
            <Link
              href="/proofs"
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "#0066FF",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              View All Proofs <ArrowRight size={15} />
            </Link>
          </div>

          {/* Category Filter Pills */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 28 }}>
            {[
              { label: "All Proofs", value: "all" },
              { label: "UI/UX Design", value: "Design" },
              { label: "Web & Full-Stack", value: "Web & Full-Stack" },
              { label: "AI & ML", value: "AI & ML" },
              { label: "Growth & Marketing", value: "Marketing" },
            ].map((cat) => {
              const active = homeProofCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setHomeProofCategory(cat.value)}
                  className={`explore-pill-btn ${active ? "active" : ""}`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="proofs-explore-grid">
            {CURATED_EXPLORE_PROOFS.filter((p) => {
              if (homeProofCategory === "all") return true;
              return p.category.toLowerCase().includes(homeProofCategory.toLowerCase());
            })
              .slice(0, 6)
              .map((p) => (
                <ExploreProofCard key={p.id} proof={p} />
              ))}
          </div>
        </div>
      </section>

      {/* 6. FOR COMPANIES */}
      <section className="page-section surface-section" id="companies" style={{ padding: "64px 0" }}>
        <div className="container">
          <div className="hero-grid" style={{ alignItems: "flex-start", gap: 56 }}>
            {/* Left Column */}
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#6b7280",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                FOR COMPANIES
              </div>

              <h2
                style={{
                  fontSize: "clamp(32px, 3.8vw, 48px)",
                  fontWeight: 900,
                  lineHeight: 1.1,
                  letterSpacing: "-0.035em",
                  margin: "10px 0 16px",
                  color: "#111827",
                }}
              >
                Hire people who can
                <br />
                actually do the work.
              </h2>

              <p style={{ fontSize: 16, color: "#4b5563", lineHeight: 1.6, margin: "0 0 24px" }}>
                Discover talent through real projects and verified proof.
                <br />
                Go beyond resumes and find people who create results.
              </p>

              <div style={{ display: "grid", gap: 12, marginBottom: 32 }}>
                {[
                  "Search by skills, roles and projects",
                  "Review verified proof",
                  "Evaluate real work and outcomes",
                  "Shortlist and connect with talent",
                  "Build high-performance teams",
                ].map((pt) => (
                  <div key={pt} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "#374151", fontWeight: 600 }}>
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        background: "#4f46e5",
                        color: "#ffffff",
                        display: "grid",
                        placeItems: "center",
                        fontSize: 11,
                        fontWeight: 900,
                        flexShrink: 0,
                      }}
                    >
                      ✓
                    </span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>

              <div>
                <Link href="/companies" className="btn-black-pill">
                  Explore Talent <ArrowRight size={15} />
                </Link>
              </div>
            </div>

            {/* Right Column: Find Talent Through Proof Card */}
            <div className="talent-search-card">
              <h3 style={{ fontSize: 18, fontWeight: 800, margin: "0 0 14px", color: "#111827" }}>
                Find Talent Through Proof
              </h3>

              {/* Search input */}
              <div style={{ position: "relative", marginBottom: 12 }}>
                <Search size={15} style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
                <input
                  type="text"
                  placeholder="Search skills, roles, or keywords..."
                  className="input"
                  style={{ borderRadius: 9999, paddingLeft: 38, fontSize: 13 }}
                  value={talentSearch}
                  onChange={(e) => setTalentSearch(e.target.value)}
                />
              </div>

              {/* Filter Pills */}
              <div className="talent-filter-row">
                {["Role", "Skills", "Experience", "Proof Type", "Verified"].map((filter) => (
                  <span key={filter} className="talent-filter-pill">
                    {filter} <ChevronDown size={13} />
                  </span>
                ))}
              </div>

              {/* Candidate Rows */}
              <div>
                {CANDIDATES.map((c) => (
                  <div key={c.name} className="candidate-item-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <img
                        src={c.avatar}
                        alt={c.name}
                        style={{ width: 42, height: 42, borderRadius: "50%", objectFit: "cover" }}
                      />
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: "#111827" }}>{c.name}</div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>{c.role}</div>
                        <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>{c.proofs}</div>
                      </div>
                    </div>

                    <div className="candidate-tags-actions">
                      <div className="candidate-tags-wrap">
                        {c.tags.map((t) => (
                          <span
                            key={t}
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "3px 7px",
                              borderRadius: 6,
                              background: "#f1f5f9",
                              color: "#475569",
                            }}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <Link
                        href={`/builder/${c.profileSlug}`}
                        className="btn-white-pill candidate-view-btn"
                        style={{ padding: "6px 14px", fontSize: 12 }}
                      >
                        View Profile
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. DARK CTA BANNER */}
      <section className="page-section" style={{ padding: "48px 0 64px" }}>
        <div className="container">
          <div className="dark-cta-banner-container">
            <img src="/images/dark_cta_3d.jpg" alt="Glowing 3D ribbon rings" className="dark-cta-banner-bg" />

            <div className="dark-cta-banner-content">
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#94a3b8",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                READY TO BUILD WHAT&apos;S NEXT?
              </div>

              <h2
                style={{
                  fontSize: "clamp(30px, 3.8vw, 48px)",
                  fontWeight: 900,
                  lineHeight: 1.1,
                  letterSpacing: "-0.03em",
                  margin: "8px 0 14px",
                  color: "#ffffff",
                }}
              >
                Your next opportunity
                <br />
                starts with what you build.
              </h2>

              <p style={{ fontSize: 16, color: "#cbd5e1", lineHeight: 1.5, margin: "0 0 28px" }}>
                Create your proof today and open doors to real opportunities.
              </p>

              <div className="cta-banner-btn-group">
                <Link
                  href="/login"
                  className="btn-white-pill"
                  style={{ background: "#ffffff", color: "#111827", fontWeight: 700 }}
                >
                  Create Your Proof <ArrowRight size={15} />
                </Link>
                <Link
                  href="/proofs"
                  className="btn-white-pill"
                  style={{
                    background: "transparent",
                    color: "#ffffff",
                    borderColor: "rgba(255, 255, 255, 0.4)",
                    fontWeight: 600,
                  }}
                >
                  Explore Proofs <ArrowRight size={15} />
                </Link>
              </div>
            </div>

            {/* Handwritten note on banner */}
            <div
              className="handwritten"
              style={{
                position: "absolute",
                right: 56,
                top: "35%",
                transform: "rotate(-4deg)",
                color: "#ffffff",
                fontSize: 22,
                textAlign: "left",
                pointerEvents: "none",
                display: "none",
              }}
            >
              <div>Build</div>
              <div>Showcase</div>
              <div>Get Discovered</div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export function HowItWorksPage() {
  return (
    <main id="main-content" style={{ background: "#ffffff", minHeight: "100vh" }}>
      {/* 1. HERO SECTION */}
      <section style={{ padding: "64px 0 32px" }}>
        <div className="container">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              alignItems: "center",
              gap: 48,
            }}
          >
            {/* Left Column: Headline, subtext, CTAs */}
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  color: "#6b7280",
                  textTransform: "uppercase",
                  marginBottom: 16,
                }}
              >
                ABOUT BUILD THE PROOF
              </div>

              <h1
                style={{
                  fontSize: "clamp(38px, 4.8vw, 62px)",
                  fontWeight: 900,
                  lineHeight: 1.08,
                  letterSpacing: "-0.035em",
                  color: "#111827",
                  margin: "0 0 20px",
                }}
              >
                We believe
                <br />
                <span style={{ color: "#0066FF" }}>skills</span> create
                <br />
                real opportunities.
              </h1>

              <p
                style={{
                  fontSize: 16,
                  lineHeight: 1.65,
                  color: "#4b5563",
                  maxWidth: 480,
                  margin: "0 0 32px",
                }}
              >
                Build The Proof is a proof-of-skills platform that helps people turn their skills into real work, credible proof, and career opportunities.
              </p>

              <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                <Link
                  href="/proofs"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    background: "#0066FF",
                    color: "#ffffff",
                    padding: "13px 26px",
                    borderRadius: 9999,
                    fontWeight: 600,
                    fontSize: 15,
                    textDecoration: "none",
                    boxShadow: "0 4px 14px rgba(0, 102, 255, 0.28)",
                    transition: "all 0.18s ease",
                  }}
                >
                  Explore Our Programs <ArrowRight size={16} />
                </Link>
                <Link
                  href="/companies"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#ffffff",
                    color: "#111827",
                    padding: "13px 26px",
                    borderRadius: 9999,
                    fontWeight: 600,
                    fontSize: 15,
                    textDecoration: "none",
                    border: "1px solid #d1d5db",
                    transition: "all 0.18s ease",
                  }}
                >
                  Partner With Us
                </Link>
              </div>
            </div>

            {/* Right Column: Hero photo with floating pill and note */}
            <div style={{ position: "relative", maxWidth: 540, width: "100%", paddingRight: 48, margin: "0 auto" }}>
              {/* Main Photo Card */}
              <div
                style={{
                  borderRadius: 24,
                  overflow: "hidden",
                  boxShadow: "0 20px 40px rgba(0, 0, 0, 0.08)",
                  border: "1px solid #f1f5f9",
                  position: "relative",
                  width: "100%",
                  aspectRatio: "4 / 3.3",
                }}
              >
                <img
                  src="/images/about_hero_builder.jpg"
                  alt="Real Skills Real Opportunities"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>

              {/* Floating Top-Right Badge: 100+ Builders */}
              <div
                style={{
                  position: "absolute",
                  top: 14,
                  right: 0,
                  background: "#ffffff",
                  borderRadius: 16,
                  padding: "10px 16px",
                  boxShadow: "0 14px 32px rgba(0, 0, 0, 0.12)",
                  border: "1px solid #f1f5f9",
                  zIndex: 3,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", alignItems: "center" }}>
                  <img
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=face"
                    alt="Builder"
                    style={{ width: 28, height: 28, borderRadius: "50%", border: "2px solid #ffffff", objectFit: "cover" }}
                  />
                  <img
                    src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=face"
                    alt="Builder"
                    style={{ width: 28, height: 28, borderRadius: "50%", border: "2px solid #ffffff", objectFit: "cover", marginLeft: -8 }}
                  />
                  <img
                    src="https://images.unsplash.com/photo-1517841905240-472988babdf9?w=64&h=64&fit=crop&crop=face"
                    alt="Builder"
                    style={{ width: 28, height: 28, borderRadius: "50%", border: "2px solid #ffffff", objectFit: "cover", marginLeft: -8 }}
                  />
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#111827", lineHeight: 1.2 }}>
                  100+ <span style={{ fontWeight: 700 }}>Builders</span>
                </div>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500 }}>
                  and growing
                </div>
              </div>

              {/* Right Side Cursive Annotation */}
              <div
                style={{
                  position: "absolute",
                  bottom: 30,
                  right: -14,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  transform: "rotate(4deg)",
                  pointerEvents: "none",
                  zIndex: 3,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-caveat), 'Caveat', cursive, sans-serif",
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#1e293b",
                    lineHeight: 1.15,
                    whiteSpace: "nowrap",
                    textAlign: "right",
                  }}
                >
                  A more
                  <br />
                  capable future
                </span>
                <svg width="56" height="46" viewBox="0 0 56 46" fill="none" style={{ marginTop: 4 }}>
                  <path
                    d="M48 4 C 48 24, 28 36, 10 32 M 10 32 L 18 24 M 10 32 L 18 40"
                    stroke="#1e293b"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. STATS ROW */}
      <section style={{ padding: "20px 0" }}>
        <div className="container">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              borderTop: "1px solid #e5e7eb",
              borderBottom: "1px solid #e5e7eb",
              padding: "44px 0",
              margin: "32px 0 48px",
            }}
          >
            {[
              { num: "100K+", label: "Proofs Created" },
              { num: "50K+", label: "Learners" },
              { num: "500+", label: "Projects Showcased" },
              { num: "200+", label: "Company Partners" },
            ].map((stat, i) => (
              <div
                key={stat.label}
                style={{
                  textAlign: "center",
                  borderRight: i < 3 ? "1px solid #e5e7eb" : "none",
                  padding: "0 16px",
                }}
              >
                <div
                  style={{
                    fontSize: "clamp(28px, 3.2vw, 40px)",
                    fontWeight: 900,
                    color: "#111827",
                    letterSpacing: "-0.03em",
                  }}
                >
                  {stat.num}
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#6b7280", marginTop: 4 }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. MISSION & VISION */}
      <section style={{ padding: "0 0 56px" }}>
        <div className="container">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 24,
            }}
          >
            {/* Our Mission */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #eef2f6",
                borderRadius: 20,
                padding: "36px 36px",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: "#e0f2fe",
                  color: "#0066FF",
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 18,
                }}
              >
                <Target size={24} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 22, fontWeight: 900, color: "#111827", margin: "0 0 10px" }}>
                Our Mission
              </h3>
              <p style={{ fontSize: 15, color: "#4b5563", lineHeight: 1.6, margin: 0 }}>
                To help people prove what they can do — not just what they know.
              </p>
            </div>

            {/* Our Vision */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #eef2f6",
                borderRadius: 20,
                padding: "36px 36px",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: "#dcfce7",
                  color: "#16a34a",
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 18,
                }}
              >
                <Eye size={24} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 22, fontWeight: 900, color: "#111827", margin: "0 0 10px" }}>
                Our Vision
              </h3>
              <p style={{ fontSize: 15, color: "#4b5563", lineHeight: 1.6, margin: 0 }}>
                To build India&apos;s largest proof-of-skills ecosystem where every learner owns a verified professional identity and gains real opportunities.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. OUR VALUES */}
      <section style={{ padding: "32px 0 64px" }}>
        <div className="container">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              flexWrap: "wrap",
              gap: 16,
              marginBottom: 36,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#6b7280",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                OUR VALUES
              </div>
              <h2
                style={{
                  fontSize: "clamp(30px, 3.5vw, 44px)",
                  fontWeight: 900,
                  letterSpacing: "-0.03em",
                  color: "#111827",
                  margin: 0,
                }}
              >
                What We Stand For
              </h2>
            </div>
            <p style={{ fontSize: 15, color: "#4b5563", maxWidth: 360, lineHeight: 1.55, margin: 0 }}>
              These values guide everything we build, from our platform to our community.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 24,
            }}
          >
            {/* People First */}
            <div>
              <div
                style={{
                  background: "#eff6ff",
                  color: "#2563eb",
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 16,
                }}
              >
                <User size={22} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: "#111827", margin: "0 0 8px" }}>
                People First
              </h3>
              <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.55, margin: 0 }}>
                We believe in real people, real stories, and real growth.
              </p>
            </div>

            {/* Action Over Theory */}
            <div>
              <div
                style={{
                  background: "#ecfdf5",
                  color: "#10b981",
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 16,
                }}
              >
                <ArrowUpRight size={22} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: "#111827", margin: "0 0 8px" }}>
                Action Over Theory
              </h3>
              <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.55, margin: 0 }}>
                We focus on real skills, real projects, and real outcomes.
              </p>
            </div>

            {/* Open Opportunities */}
            <div>
              <div
                style={{
                  background: "#fef3c7",
                  color: "#d97706",
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 16,
                }}
              >
                <Users size={22} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: "#111827", margin: "0 0 8px" }}>
                Open Opportunities
              </h3>
              <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.55, margin: 0 }}>
                We make opportunities accessible to everyone, not just a privileged few.
              </p>
            </div>

            {/* Trust & Transparency */}
            <div>
              <div
                style={{
                  background: "#ffe4e6",
                  color: "#e11d48",
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  marginBottom: 16,
                }}
              >
                <Heart size={22} strokeWidth={2.4} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: "#111827", margin: "0 0 8px" }}>
                Trust & Transparency
              </h3>
              <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.55, margin: 0 }}>
                We value honest work, credible proof, and fair opportunities.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. JOIN OUR MISSION CTA BANNER */}
      <section style={{ padding: "0 0 80px" }}>
        <div className="container">
          <div
            style={{
              background: "linear-gradient(135deg, #eff6ff 0%, #e0f2fe 100%)",
              borderRadius: 24,
              padding: "52px 56px",
              position: "relative",
              overflow: "hidden",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 32,
            }}
          >
            {/* Decorative ambient bubbles */}
            <div
              style={{
                position: "absolute",
                bottom: -60,
                right: -40,
                width: 220,
                height: 220,
                borderRadius: "50%",
                background: "rgba(186, 230, 253, 0.4)",
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                bottom: -80,
                left: 240,
                width: 260,
                height: 260,
                borderRadius: "50%",
                background: "rgba(186, 230, 253, 0.3)",
                pointerEvents: "none",
              }}
            />

            {/* Left side */}
            <div style={{ position: "relative", zIndex: 1, maxWidth: 460 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#475569",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 10,
                }}
              >
                JOIN OUR MISSION
              </div>
              <h2
                style={{
                  fontSize: "clamp(26px, 3.2vw, 38px)",
                  fontWeight: 900,
                  color: "#0f172a",
                  lineHeight: 1.15,
                  margin: 0,
                }}
              >
                Let&apos;s build a more opportunity-driven future.
              </h2>
            </div>

            {/* Right side */}
            <div style={{ position: "relative", zIndex: 1, maxWidth: 420 }}>
              <p style={{ fontSize: 15, color: "#334155", lineHeight: 1.6, margin: "0 0 20px" }}>
                Whether you&apos;re a learner, a company, or a community — there&apos;s a place for you at Build The Proof.
              </p>
              <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                <Link
                  href="/login"
                  style={{
                    background: "#0066FF",
                    color: "#ffffff",
                    padding: "12px 24px",
                    borderRadius: 9999,
                    fontWeight: 600,
                    fontSize: 14,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    textDecoration: "none",
                    boxShadow: "0 4px 14px rgba(0, 102, 255, 0.28)",
                  }}
                >
                  Get Started <ArrowRight size={15} />
                </Link>
                <Link
                  href="/contact"
                  style={{
                    background: "rgba(255, 255, 255, 0.8)",
                    border: "1px solid rgba(15, 23, 42, 0.12)",
                    color: "#0f172a",
                    padding: "12px 24px",
                    borderRadius: 9999,
                    fontWeight: 600,
                    fontSize: 14,
                    textDecoration: "none",
                  }}
                >
                  Contact Us
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function ProofsPageContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams?.get("q") || "";
  const [query, setQuery] = useState(initialQ);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [apiProofs, setApiProofs] = useState<PublicProofDto[]>([]);
  const [, setLoading] = useState(true);

  useEffect(() => {
    if (initialQ) {
      setQuery(initialQ);
    }
  }, [initialQ]);

  useEffect(() => {
    let cancelled = false;
    listPublicProofs(query.trim().length >= 2 ? { q: query.trim() } : {})
      .then((page) => {
        if (!cancelled) setApiProofs(page.items);
      })
      .catch(() => {
        if (!cancelled) setApiProofs([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  // Combine API proofs with curated proofs
  const getCoverForProof = (skills: string[], index: number) => {
    const skillNames = skills.map((s) => s.toLowerCase()).join(" ");
    if (skillNames.includes("fitness") || skillNames.includes("mobile") || skillNames.includes("app")) {
      return "/images/fitness_app_thumb.jpg";
    }
    if (skillNames.includes("brand") || skillNames.includes("identity") || skillNames.includes("graphic")) {
      return "/images/riyah_brand.jpg";
    }
    if (skillNames.includes("market") || skillNames.includes("growth") || skillNames.includes("seo")) {
      return "/images/marketing_campaign.jpg";
    }
    if (skillNames.includes("film") || skillNames.includes("video") || skillNames.includes("photo")) {
      return "/images/film_shift.jpg";
    }
    if (skillNames.includes("health") || skillNames.includes("hospital") || skillNames.includes("doctor")) {
      return "/images/project_meditrack.jpg";
    }
    if (skillNames.includes("ai") || skillNames.includes("mental") || skillNames.includes("chat")) {
      return "/images/project_mindmate.jpg";
    }
    if (skillNames.includes("eco") || skillNames.includes("green") || skillNames.includes("climate")) {
      return "/images/project_greensteps.jpg";
    }
    const fallbacks = [
      "/images/saas_landing_thumb.jpg",
      "/images/workshop_fullstack.jpg",
      "/images/workshop_product_design.jpg",
      "/images/workshop_ai_product.jpg",
      "/images/hero_student.jpg",
    ];
    return fallbacks[index % fallbacks.length];
  };

  const avatarPool = [
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face",
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face",
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&h=80&fit=crop&crop=face",
    "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face",
    "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=80&h=80&fit=crop&crop=face",
    "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=80&h=80&fit=crop&crop=face",
  ];

  const mappedApiProofs: ExploreProofItem[] = apiProofs.map((p, idx) => {
    const skillsList = p.skills.map((s) => s.name);
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      category: p.skills[0]?.name || "Web & Tech",
      description: p.summary || p.description || "Verified proof of work showcasing practical technical execution.",
      image: getCoverForProof(skillsList, idx),
      creator: {
        name: p.owner.username || "Anonymous Builder",
        role: "Proof Builder",
        avatar: avatarPool[idx % avatarPool.length],
        username: p.owner.username || "builder",
      },
      skills: skillsList,
      metrics: { views: p.metrics?.views || 120, likes: p.metrics?.bookmarks || 15 },
      verified: p.status === "VERIFIED",
    };
  });

  const allProofs: ExploreProofItem[] = [
    ...mappedApiProofs,
    ...CURATED_EXPLORE_PROOFS.filter((cp) => !mappedApiProofs.some((ap) => ap.slug === cp.slug)),
  ];

  // Filtering
  const filteredProofs = allProofs.filter((item) => {
    const matchesCategory =
      selectedCategory === "all" ||
      item.category.toLowerCase().includes(selectedCategory.toLowerCase()) ||
      item.skills.some((s) => s.toLowerCase().includes(selectedCategory.toLowerCase()));

    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.creator.name.toLowerCase().includes(q) ||
      item.skills.some((s) => s.toLowerCase().includes(q));

    return matchesCategory && matchesQuery;
  });

  const categories = [
    { label: "All Proofs", value: "all" },
    { label: "UI/UX & Design", value: "Design" },
    { label: "Web & Full-Stack", value: "Web & Full-Stack" },
    { label: "AI & Machine Learning", value: "AI & ML" },
    { label: "Growth & Marketing", value: "Marketing" },
    { label: "Media & Video", value: "Media" },
    { label: "Automation", value: "Automation" },
  ];

  return (
    <main id="main-content">
      {/* 1. HERO DIRECTORY HEADER */}
      <section className="explore-hero-wrap">
        <div className="container" style={{ maxWidth: 840 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 9999,
              background: "#ebf4fe",
              color: "#0066FF",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginBottom: 16,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#0066FF" }} />
            VERIFIED PROOF DIRECTORY
          </div>

          <h1
            style={{
              fontSize: "clamp(32px, 4.2vw, 54px)",
              fontWeight: 900,
              lineHeight: 1.15,
              letterSpacing: "-0.03em",
              color: "#0f172a",
              margin: "0 0 16px",
            }}
          >
            Explore proof of what builders can{" "}
            <span style={{ color: "#0066FF" }}>actually do</span>.
          </h1>

          <p
            style={{
              fontSize: 17,
              color: "#64748b",
              lineHeight: 1.6,
              maxWidth: 600,
              margin: "0 auto 28px",
            }}
          >
            Discover pre-verified projects, real code, designs, and case studies from top builders — backed by evidence, not claims.
          </p>

          {/* Interactive Search Bar */}
          <div
            style={{
              position: "relative",
              maxWidth: 620,
              margin: "0 auto",
            }}
          >
            <Search
              size={18}
              style={{
                position: "absolute",
                left: 18,
                top: "50%",
                transform: "translateY(-50%)",
                color: "#94a3b8",
              }}
            />
            <input
              type="text"
              placeholder="Search by project title, skill, or creator..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "14px 44px 14px 48px",
                borderRadius: 9999,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: 15,
                color: "#0f172a",
                boxShadow: "0 4px 16px rgba(0, 0, 0, 0.04)",
                outline: "none",
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                style={{
                  position: "absolute",
                  right: 16,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="explore-category-pills">
            {categories.map((cat) => {
              const active = selectedCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`explore-pill-btn ${active ? "active" : ""}`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. PROOFS GRID SECTION */}
      <section className="page-section" style={{ padding: "48px 0 64px" }}>
        <div className="container">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "#64748b" }}>
              Showing <strong style={{ color: "#0f172a" }}>{filteredProofs.length}</strong> verified proof{filteredProofs.length === 1 ? "" : "s"}
              {selectedCategory !== "all" && <span> in <strong>{selectedCategory}</strong></span>}
              {query && <span> for &ldquo;{query}&rdquo;</span>}
            </div>
            {(query || selectedCategory !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedCategory("all");
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#0066FF",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Proofs Grid */}
          {filteredProofs.length > 0 ? (
            <div className="proofs-explore-grid">
              {filteredProofs.map((proof) => (
                <ExploreProofCard key={proof.id} proof={proof} />
              ))}
            </div>
          ) : (
            <div
              style={{
                textAlign: "center",
                padding: "64px 20px",
                background: "#ffffff",
                borderRadius: 20,
                border: "1px solid #e5e7eb",
                margin: "32px 0",
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  background: "#f1f5f9",
                  display: "grid",
                  placeItems: "center",
                  margin: "0 auto 16px",
                  color: "#94a3b8",
                }}
              >
                <Search size={24} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: "#0f172a", margin: "0 0 8px" }}>
                No verified proofs found
              </h3>
              <p style={{ fontSize: 14, color: "#64748b", maxWidth: 420, margin: "0 auto 20px" }}>
                We couldn&apos;t find any proofs matching your search criteria. Try adjusting keywords or clearing category filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedCategory("all");
                }}
                className="btn-blue-pill"
                style={{ fontSize: 13, padding: "8px 20px" }}
              >
                Clear All Filters
              </button>
            </div>
          )}

          {/* 3. INVITATION CTA STRIP */}
          <div className="explore-cta-strip">
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#60a5fa",
                  marginBottom: 6,
                }}
              >
                SHOWCASE YOUR SKILLS
              </div>
              <h3 style={{ fontSize: 24, fontWeight: 900, color: "#ffffff", margin: "0 0 6px" }}>
                Ready to prove what you can build?
              </h3>
              <p style={{ fontSize: 14, color: "#cbd5e1", margin: 0, maxWidth: 540 }}>
                Join thousands of builders turning their skills into verifiable proof. Get discovered by companies that hire based on what you do.
              </p>
            </div>
            <Link href="/login" className="btn-blue-pill" style={{ whiteSpace: "nowrap", padding: "12px 28px", fontSize: 14 }}>
              Create Your Proof <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export function ProofsPage() {
  return (
    <Suspense fallback={<main id="main-content" className="container page-section"><LoadingSkeleton /></main>}>
      <ProofsPageContent />
    </Suspense>
  );
}

export function ProofDetailPage({ slug }: { slug: string }) {
  const [proof, setProof] = useState<PublicProofDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getPublicProofBySlug(slug)
      .then((result) => {
        if (cancelled) return;
        setProof(result);
        recordProofView(slug);
      })
      .catch(() => { if (!cancelled) setProof(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) return <main id="main-content" className="container page-section"><LoadingSkeleton/></main>;
  if (!proof) return <NotFoundCard/>;
  return <main id="main-content"><section className="page-section compact"><div className="container detail-grid"><article><div className="eyebrow">{proof.skills[0]?.name ?? "Proof"}</div><h1 className="page-title">{proof.title}</h1><p className="lede">{proof.summary}</p><div className="actions"><VerificationBadge value={proof.status}/>{proof.verifiedAt && <span className="tiny">Verified {new Date(proof.verifiedAt).toLocaleDateString()}</span>}</div><Panel title="About this work">
    {proof.contentBlocks && proof.contentBlocks.length > 0 ? (
      <div className="proof-blocks stack" style={{ marginBottom: 24 }}>
        {proof.contentBlocks.map((block: ProofContentBlock) => (
          <div key={block.id} className="proof-block">
            {block.type === "heading" && <h3 style={{ marginTop: 24 }}>{block.value}</h3>}
            {block.type === "text" && <p style={{ whiteSpace: "pre-wrap" }} className="subtle">{block.value}</p>}
            {block.type === "image" && (
              <figure style={{ margin: 0, marginTop: 16, marginBottom: 16 }}>
                <img src={block.url} alt={block.caption || "Image"} style={{ maxWidth: "100%", borderRadius: "var(--radius)" }} />
                {block.caption && <figcaption className="tiny subtle" style={{ marginTop: 8, textAlign: "center" }}>{block.caption}</figcaption>}
              </figure>
            )}
          </div>
        ))}
      </div>
    ) : (
      <p className="subtle">{proof.description}</p>
    )}
  <div className="tag-row">{proof.skills.map((skill) => <span className="tag" key={skill.id}>{skill.name}</span>)}</div><div className="actions" style={{ marginTop: 18 }}><button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(location.href)}><Copy size={15}/> Copy link</button></div></Panel><Panel title="Files and links"><div className="stack">{proof.files.map((file) => <FileRow key={file.id} name={file.label || (file.kind === "LINK" ? "Link" : "File")} meta={file.kind} href={file.objectId ? undefined : undefined}/>)}</div><EmptyWhen items={proof.files} title="No files attached"/></Panel></article><aside className="stack"><div className="card card-pad"><div className="person"><span className="avatar avatar-lg">{(proof.owner.username || "?").slice(0, 2).toUpperCase()}</span><div><strong>{proof.owner.username || "Anonymous builder"}</strong><div className="tiny">Proof Builder</div></div></div><Link className="btn btn-secondary" style={{ width: "100%", marginTop: 16 }} href={`/builders/${proof.owner.username || ""}`}>View profile</Link></div><div className="card card-pad"><VerificationBadge value={proof.status}/><h3 style={{ marginTop: 14 }}>Review summary</h3><p className="subtle" style={{ fontSize: 13 }}>This proof was approved through a structured review and linked to the builder profile.</p></div><div className="card card-pad"><div className="metric-top"><span>Public activity</span><Eye size={16}/></div><div className="list"><InfoRow icon={Eye} label={`${proof.metrics.views.toLocaleString()} views`}/><InfoRow icon={Heart} label={`${proof.metrics.bookmarks} bookmarks`}/></div></div></aside></div></section></main>;
}

export function BuilderPage({ username }: { username: string }) {
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null);
  const [work, setWork] = useState<PublicProofDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPublicBuilderProfile(username), getPublicBuilderProofs(username)])
      .then(([profileResult, proofsResult]) => {
        if (cancelled) return;
        setProfile(profileResult);
        setWork(proofsResult);
      })
      .catch(() => { if (!cancelled) setProfile(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [username]);

  if (loading) return <main id="main-content" className="container page-section"><LoadingSkeleton/></main>;
  if (!profile) return <NotFoundCard/>;
  return <main id="main-content"><section className="hero"><div className="container"><div className="card card-pad" style={{ padding: 34 }}><div className="person" style={{ alignItems: "start" }}><span className="avatar avatar-lg">{profile.username.slice(0, 2).toUpperCase()}</span><div style={{ flex: 1 }}><div className="eyebrow">Public Proof Builder profile</div><h1 className="page-title" style={{ marginTop: 7 }}>@{profile.username}</h1><p className="lede">{profile.headline}</p><div className="actions"><span className="badge"><MapPin size={12}/>{profile.location}</span><button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(window.location.href)}><Copy size={14}/> Share profile</button></div></div></div><div className="tag-row" style={{ marginTop: 24 }}>{profile.skills.map((skill) => <span className="tag" key={skill.slug}>{skill.name} ({skill.verifiedProofCount})</span>)}</div></div><StatsStrip items={[["Verified proofs", work.length], ["Core skills", profile.skills.length], ["Experience", profile.experience.length]]}/></div></section><section className="page-section compact"><div className="container detail-grid"><div><div className="section-head"><div><div className="eyebrow">Portfolio</div><h2>Selected work</h2></div><span className="tiny">{work.length} public projects</span></div><div className="stack">{work.map((proof) => <RealProofCard proof={proof} key={proof.id}/>)}</div><EmptyWhen items={work} title="No verified proofs yet"/></div><aside className="stack"><div className="card card-pad"><h3>About</h3><p className="subtle">{profile.bio}</p><div className="list" style={{ marginTop: 18 }}>{profile.email && <InfoRow icon={Mail} label={profile.email}/>} {profile.phone && <InfoRow icon={Phone} label={profile.phone}/>}</div>{profile.socialLinks.length > 0 && <div className="actions" style={{ marginTop: 18 }}>{profile.socialLinks.map((link) => <a className="btn btn-secondary btn-sm" href={link.url} target="_blank" rel="noreferrer" key={link.id}><ExternalLink size={13}/>{link.label}</a>)}</div>}</div><ProfileList title="Experience" items={profile.experience.map((item) => ({ title: item.role, meta: `${item.company} - ${new Date(item.startDate).getFullYear()}${item.isCurrent ? " - present" : item.endDate ? ` - ${new Date(item.endDate).getFullYear()}` : ""}`, detail: item.description ?? undefined }))}/><ProfileList title="Education" items={profile.education.map((item) => ({ title: item.degree ?? item.institution, meta: item.institution, detail: item.description ?? undefined }))}/></aside></div></section></main>;
}

function RealProofCard({ proof }: { proof: PublicProofDto }) {
  return (
    <article className="card card-pad" style={{ borderRadius: 16, border: "1px solid #e5e7eb", transition: "transform 0.2s, box-shadow 0.2s" }}>
      <div className="program-card-top" style={{ marginBottom: 12 }}>
        <div>
          <div className="eyebrow" style={{ color: "#0066FF", fontWeight: 700 }}>{proof.skills[0]?.name ?? "Proof"}</div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: "#0f172a", margin: "4px 0 0" }}>{proof.title}</h2>
        </div>
        <VerificationBadge value={proof.status} />
      </div>
      <p className="subtle" style={{ fontSize: 14, lineHeight: 1.5, color: "#64748b", margin: "0 0 16px" }}>{proof.summary}</p>
      <div className="tag-row" style={{ marginBottom: 16 }}>
        {proof.skills.slice(0, 4).map((skill) => (
          <span className="proof-card-tag" key={skill.id}>{skill.name}</span>
        ))}
      </div>
      <div className="proof-meta" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
        <span className="tiny" style={{ color: "#94a3b8", display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Eye size={13} /> {proof.metrics.views.toLocaleString()} views
        </span>
        <Link className="btn btn-secondary btn-sm" href={`/proofs/${proof.slug}`} style={{ fontSize: 12, fontWeight: 600 }}>
          Open full proof →
        </Link>
      </div>
    </article>
  );
}

export function AudienceLandingPage({ audience = "companies" }: { audience?: "companies" }) {
  // Suppress unused parameter warning while maintaining interface compatibility
  void audience;

  return (
    <main id="main-content">
      {/* 1. HERO SECTION */}
      <section className="hero" style={{ padding: "32px 0 20px", overflow: "visible" }}>
        <div className="container">
          <div className="hero-canvas">
            <div className="hero-grid" style={{ alignItems: "center", gap: 48 }}>
              {/* Left Column */}
              <div className="hero-content" style={{ maxWidth: 540 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#4b5563",
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    marginBottom: 8,
                  }}
                >
                  FOR COMPANIES
                </div>

                <h1
                  style={{
                    fontSize: "clamp(36px, 4.4vw, 54px)",
                    fontWeight: 900,
                    lineHeight: 1.1,
                    letterSpacing: "-0.035em",
                    margin: "12px 0 20px",
                    color: "#0f172a",
                  }}
                >
                  Hire people who can <br />
                  <span style={{ color: "#0066FF" }}>prove</span> what they can do.
                </h1>

                <p
                  style={{
                    fontSize: 18,
                    color: "#475569",
                    lineHeight: 1.6,
                    maxWidth: 480,
                    margin: "0 0 28px",
                  }}
                >
                  Discover job-ready talent through real projects, verified proof and measurable outcomes — not just resumes.
                </p>

                {/* Dual Action Buttons */}
                <div className="hero-cta-group">
                  <a href={roleAppHref("company", "/dashboard")} className="btn-black-pill">
                    Hire Talent <ArrowRight size={15} />
                  </a>
                  <a href={roleAppHref("company", "/dashboard")} className="btn-white-pill">
                    Post a Challenge
                  </a>
                </div>

                {/* Social Proof Avatar Row */}
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div className="avatar-stack">
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1517841905240-472988babdf9?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                    <img
                      src="https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=80&h=80&fit=crop&crop=face"
                      alt="Company Partner"
                      className="avatar-stack-item"
                    />
                  </div>
                  <span style={{ fontSize: 13, color: "#475569", fontWeight: 500, maxWidth: 300 }}>
                    <strong>500+</strong> forward thinking companies are finding talent on Build The Proof.
                  </span>
                </div>
              </div>

              {/* Right Column: Layered Candidate Stack */}
              <div className="company-hero-wrap">
                {/* Main Candidate Card */}
                <div className="company-candidate-card">
                  <div className="company-candidate-photo-wrap">
                    <img
                      src="/images/nihal_k.jpg"
                      alt="Nihal K"
                      className="company-candidate-photo"
                    />
                    <div className="company-verified-badge" title="Verified Proof">
                      ✓
                    </div>
                  </div>

                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: "#0f172a" }}>Nihal K</div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>UI/UX Designer</div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                      {["Figma", "UI Design", "Product Design"].map((tag) => (
                        <span
                          key={tag}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 8px",
                            borderRadius: 6,
                            background: "#eff6ff",
                            color: "#2563eb",
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Stats Bar */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderTop: "1px solid #f1f5f9",
                        marginTop: 16,
                        paddingTop: 12,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>12</div>
                        <div style={{ fontSize: 10, color: "#64748b" }}>Projects</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>4.8</div>
                        <div style={{ fontSize: 10, color: "#64748b" }}>Rating</div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <span style={{ color: "#10b981", fontSize: 14, fontWeight: 900 }}>✓</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: "#0f172a" }}>Verified</span>
                      </div>
                      <Link
                        href="/proofs"
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          border: "1px solid #e2e8f0",
                          display: "grid",
                          placeItems: "center",
                          color: "#334155",
                          textDecoration: "none",
                        }}
                      >
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Top Floating Proof Card: Fitness App UI */}
                <div className="company-proof-floating-card top-card">
                  <img
                    src="/images/fitness_app_thumb.jpg"
                    alt="Fitness App UI"
                    className="company-proof-thumb"
                  />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#0f172a" }}>Fitness App UI</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Product Design</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "#64748b", marginTop: 4 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Heart size={11} /> 320
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Eye size={11} /> 4.6K
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Floating Proof Card: Brand Identity */}
                <div className="company-proof-floating-card bottom-card">
                  <img
                    src="/images/riyah_brand.jpg"
                    alt="Brand Identity"
                    className="company-proof-thumb"
                  />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#0f172a" }}>Brand Identity</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Branding</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "#64748b", marginTop: 4 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Heart size={11} /> 210
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Eye size={11} /> 3.2K
                      </span>
                    </div>
                  </div>
                </div>

                {/* Handwritten Cursive Note */}
                <div
                  className="handwritten company-handwritten-note"
                  style={{
                    position: "absolute",
                    right: -16,
                    bottom: -50,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    transform: "rotate(6deg)",
                    color: "#1e293b",
                    pointerEvents: "none",
                  }}
                >
                  <svg width="44" height="38" viewBox="0 0 44 38" fill="none" style={{ flexShrink: 0 }}>
                    <path
                      d="M 40 32 C 20 34, 10 24, 6 8"
                      stroke="#1e293b"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 2 16 L 6 8 L 14 11"
                      stroke="#1e293b"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div style={{ fontSize: 20, lineHeight: 1.22, textAlign: "left" }}>
                    <div>Real Skills</div>
                    <div>Real Projects</div>
                    <div>Real Impact</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TRUSTED BY BAR */}
      <section className="container" style={{ margin: "24px auto 60px" }}>
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: 16,
            padding: "20px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 24,
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.1em",
              color: "#64748b",
              textTransform: "uppercase",
              maxWidth: 160,
              lineHeight: 1.3,
            }}
          >
            TRUSTED BY <br />INNOVATIVE COMPANIES
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 36, flexWrap: "wrap" }}>
            {/* Google */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 18, color: "#475569" }}>
              <svg width="24" height="24" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span style={{ color: "#1e293b", letterSpacing: "-0.02em" }}>Google</span>
            </div>

            {/* Microsoft */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 17, color: "#1e293b" }}>
              <svg width="20" height="20" viewBox="0 0 20 20">
                <rect x="1" y="1" width="8.5" height="8.5" fill="#F25022"/>
                <rect x="10.5" y="1" width="8.5" height="8.5" fill="#7FBA00"/>
                <rect x="1" y="10.5" width="8.5" height="8.5" fill="#00A4EF"/>
                <rect x="10.5" y="10.5" width="8.5" height="8.5" fill="#FFB900"/>
              </svg>
              <span>Microsoft</span>
            </div>

            {/* Adobe */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 800, fontSize: 17, color: "#FA0F00" }}>
              <svg width="22" height="20" viewBox="0 0 22 20" fill="#FA0F00">
                <polygon points="0,0 8.5,20 13.5,20 5,0"/>
                <polygon points="22,0 13.5,20 8.5,20 17,0"/>
                <polygon points="11,10 14,17 19.5,17 11,0"/>
              </svg>
              <span style={{ color: "#1e293b", fontWeight: 700 }}>Adobe</span>
            </div>

            {/* Spotify */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 17, color: "#1DB954" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#1DB954">
                <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.494 17.306a.75.75 0 01-1.032.247c-2.827-1.728-6.386-2.119-10.578-1.162a.75.75 0 01-.334-1.462c4.588-1.048 8.528-.605 11.7 1.345a.75.75 0 01.244 1.032zm1.466-3.26a.938.938 0 01-1.291.309c-3.235-1.988-8.167-2.564-11.993-1.402a.938.938 0 01-.548-1.794c4.372-1.328 9.81-.688 13.523 1.596a.938.938 0 01.309 1.291zm.126-3.413c-3.88-2.304-10.274-2.516-13.987-1.389a1.125 1.125 0 11-.655-2.153c4.269-1.296 11.332-1.047 15.803 1.608a1.125 1.125 0 01-1.161 1.934z"/>
              </svg>
              <span style={{ color: "#1e293b" }}>Spotify</span>
            </div>

            {/* Notion */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 17, color: "#1e293b" }}>
              <div style={{ width: 22, height: 22, background: "#111827", color: "#ffffff", borderRadius: 4, display: "grid", placeItems: "center", fontSize: 14, fontWeight: 900 }}>
                N
              </div>
              <span>Notion</span>
            </div>

            {/* Stripe */}
            <div style={{ fontWeight: 800, fontSize: 20, color: "#635BFF", letterSpacing: "-0.04em" }}>
              stripe
            </div>
          </div>
        </div>
      </section>

      {/* 3. WHY HIRE THROUGH BUILD THE PROOF */}
      <section className="container" style={{ margin: "64px auto" }}>
        <div className="hero-grid" style={{ alignItems: "center", gap: 48 }}>
          {/* Left Column */}
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#6b7280",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                marginBottom: 8,
              }}
            >
              WHY HIRE THROUGH BUILD THE PROOF
            </div>

            <h2
              style={{
                fontSize: "clamp(36px, 4.5vw, 56px)",
                fontWeight: 900,
                lineHeight: 1.1,
                letterSpacing: "-0.03em",
                margin: "12px 0 20px",
                color: "#111827",
              }}
            >
              Better Talent. <br />
              <span style={{ color: "#0066FF" }}>Stronger</span> Teams.
            </h2>

            <p style={{ fontSize: 17, color: "#4b5563", lineHeight: 1.6, maxWidth: 440, margin: "0 0 28px" }}>
              Go beyond resumes. Evaluate real work, skills, process and outcomes before you hire.
            </p>

            <a href="#how-it-works" className="btn-black-pill">
              See How It Works <ArrowRight size={15} />
            </a>
          </div>

          {/* Right Column: 2x2 Feature Grid */}
          <div className="company-why-grid">
            {/* Card 1: See What They've Built */}
            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#eff6ff", color: "#2563eb", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <FileCheck2 size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>See What They&apos;ve Built</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.55 }}>Explore actual projects, case studies, and work samples—not just resumes.</p>
              </div>
            </div>

            {/* Card 2: Find the Right Skills */}
            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ffe4e6", color: "#e11d48", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Users size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Find the Right Skills</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.55 }}>Discover talent based on the skills, tools, and capabilities your role requires.</p>
              </div>
            </div>

            {/* Card 3: Test Before You Hire */}
            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ecfdf5", color: "#10b981", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Target size={22} strokeWidth={2.4} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Test Before You Hire</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.55 }}>Give candidates real-world problems and see how they approach and solve them.</p>
              </div>
            </div>

            {/* Card 4: Discover Emerging Talent */}
            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Users size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Discover Emerging Talent</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.55 }}>Find capable students and professionals beyond traditional hiring channels.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. HOW IT WORKS FOR COMPANIES */}
      <section id="how-it-works" className="container" style={{ margin: "80px auto" }}>
        <div style={{ textAlign: "center", maxWidth: 640, margin: "0 auto 40px" }}>
          <h2 style={{ fontSize: "clamp(32px, 4vw, 44px)", fontWeight: 900, color: "#111827", margin: "0 0 12px", letterSpacing: "-0.03em" }}>
            How It Works for Companies
          </h2>
          <p style={{ fontSize: 16, color: "#6b7280", margin: 0 }}>
            A simple process to find, evaluate and hire the right talent.
          </p>
        </div>

        <div className="company-how-it-works-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          {/* 01 */}
          <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: 14, background: "#eff6ff", color: "#2563eb", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <FileText size={22} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#2563eb", marginBottom: 3 }}>01</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Post a Challenge</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.45 }}>Share your problem, requirements and timeline.</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", color: "#94a3b8", flexShrink: 0, padding: "0 6px" }}>
            <ArrowRight size={18} />
          </div>

          {/* 02 */}
          <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: 14, background: "#ffe4e6", color: "#e11d48", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <Users size={22} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#e11d48", marginBottom: 3 }}>02</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Review Proofs</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.45 }}>Get submissions from verified talent.</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", color: "#94a3b8", flexShrink: 0, padding: "0 6px" }}>
            <ArrowRight size={18} />
          </div>

          {/* 03 */}
          <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: 14, background: "#ecfdf5", color: "#10b981", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#10b981", marginBottom: 3 }}>03</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Evaluate & Shortlist</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.45 }}>See real work, skills and outcomes.</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", color: "#94a3b8", flexShrink: 0, padding: "0 6px" }}>
            <ArrowRight size={18} />
          </div>

          {/* 04 */}
          <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 14 }}>
            <div style={{ width: 46, height: 46, borderRadius: 14, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <Send size={22} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#d97706", marginBottom: 3 }}>04</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>Hire & Collaborate</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.45 }}>Turn top talent into long-term team members.</div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. TESTIMONIALS: Companies are building with verified talent */}
      <section className="container" style={{ margin: "80px auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28, flexWrap: "wrap", gap: 12 }}>
          <h2 style={{ fontSize: "clamp(26px, 3.2vw, 36px)", fontWeight: 900, color: "#111827", margin: 0, letterSpacing: "-0.02em" }}>
            Companies are building with verified talent.
          </h2>
          <a href={roleAppHref("company", "/dashboard")} style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
            View All Stories <ArrowRight size={14} />
          </a>
        </div>

        <div className="company-testimonials-grid">
          {/* Google */}
          <div className="company-testimonial-card">
            <div>
              <div style={{ marginBottom: 16 }}>
                <svg width="26" height="26" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
              </div>
              <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.6, fontStyle: "normal", margin: 0 }}>
                &ldquo;We found exceptional design talent with real project experience. The hiring process was fast and transparent.&rdquo;
              </p>
            </div>
            <div style={{ marginTop: 22 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Riya Sharma</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 3 }}>Hiring Manager, Google</div>
            </div>
          </div>

          {/* Microsoft */}
          <div className="company-testimonial-card">
            <div>
              <div style={{ marginBottom: 16 }}>
                <svg width="22" height="22" viewBox="0 0 20 20">
                  <rect x="1" y="1" width="8.5" height="8.5" fill="#F25022"/>
                  <rect x="10.5" y="1" width="8.5" height="8.5" fill="#7FBA00"/>
                  <rect x="1" y="10.5" width="8.5" height="8.5" fill="#00A4EF"/>
                  <rect x="10.5" y="10.5" width="8.5" height="8.5" fill="#FFB900"/>
                </svg>
              </div>
              <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.6, fontStyle: "normal", margin: 0 }}>
                &ldquo;Build The Proof helped us find pre-vetted developers who could contribute from day one.&rdquo;
              </p>
            </div>
            <div style={{ marginTop: 22 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Arjun Menon</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 3 }}>Talent Lead, Microsoft</div>
            </div>
          </div>

          {/* Spotify */}
          <div className="company-testimonial-card">
            <div>
              <div style={{ marginBottom: 16 }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="#1DB954">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.494 17.306a.75.75 0 01-1.032.247c-2.827-1.728-6.386-2.119-10.578-1.162a.75.75 0 01-.334-1.462c4.588-1.048 8.528-.605 11.7 1.345a.75.75 0 01.244 1.032zm1.466-3.26a.938.938 0 01-1.291.309c-3.235-1.988-8.167-2.564-11.993-1.402a.938.938 0 01-.548-1.794c4.372-1.328 9.81-.688 13.523 1.596a.938.938 0 01.309 1.291zm.126-3.413c-3.88-2.304-10.274-2.516-13.987-1.389a1.125 1.125 0 11-.655-2.153c4.269-1.296 11.332-1.047 15.803 1.608a1.125 1.125 0 01-1.161 1.934z"/>
                </svg>
              </div>
              <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.6, fontStyle: "normal", margin: 0 }}>
                &ldquo;The proof-based profiles give us confidence in a candidate&apos;s actual skills. It&apos;s a game changer.&rdquo;
              </p>
            </div>
            <div style={{ marginTop: 22 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Elena Rodriguez</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 3 }}>Product Lead, Spotify</div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. DARK 3D CTA BANNER */}
      <section className="container" style={{ margin: "80px auto 90px" }}>
        <div
          style={{
            position: "relative",
            borderRadius: 24,
            overflow: "hidden",
            background: "#080c14",
            minHeight: 310,
            display: "flex",
            alignItems: "center",
            padding: "52px 56px",
            boxShadow: "0 20px 48px rgba(0, 0, 0, 0.35)",
          }}
        >
          {/* Right-aligned 3D blue rings image with gradient fade to left */}
          <div
            style={{
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              width: "48%",
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            <img
              src="/images/company_cta_blue_3d.jpg"
              alt="3D Glowing Blue Loops"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "center",
              }}
            />
            {/* Soft gradient fade over the image so left is deep dark */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(to right, #080c14 0%, rgba(8, 12, 20, 0.35) 35%, transparent 80%)",
              }}
            />
          </div>

          {/* Left Content */}
          <div style={{ position: "relative", zIndex: 2, maxWidth: 480 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: "#93c5fd",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                marginBottom: 12,
              }}
            >
              READY TO BUILD A STRONGER TEAM?
            </div>

            <h2
              style={{
                fontSize: "clamp(32px, 4vw, 44px)",
                fontWeight: 900,
                color: "#ffffff",
                lineHeight: 1.1,
                margin: "0 0 14px",
                letterSpacing: "-0.03em",
              }}
            >
              Post your first challenge today.
            </h2>

            <p style={{ fontSize: 16, color: "#cbd5e1", lineHeight: 1.55, margin: "0 0 28px", maxWidth: 440 }}>
              Find verified talent, get real solutions and build what&apos;s next.
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <a
                href={roleAppHref("company", "/dashboard")}
                style={{
                  background: "#ffffff",
                  color: "#0f172a",
                  fontWeight: 700,
                  padding: "12px 24px",
                  borderRadius: 9999,
                  fontSize: 14,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  textDecoration: "none",
                  transition: "all 0.18s ease",
                }}
              >
                Post a Challenge <ArrowRight size={15} />
              </a>
              <Link
                href="/contact"
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.25)",
                  color: "#ffffff",
                  fontWeight: 600,
                  padding: "12px 24px",
                  borderRadius: 9999,
                  fontSize: 14,
                  textDecoration: "none",
                  transition: "all 0.18s ease",
                }}
              >
                Talk to Our Team
              </Link>
            </div>
          </div>

          {/* Middle Handwritten Note & Blue Doodle Arrow */}
          <div
            style={{
              position: "absolute",
              right: "34%",
              bottom: "22%",
              display: "flex",
              alignItems: "center",
              gap: 14,
              pointerEvents: "none",
              zIndex: 3,
            }}
          >
            {/* Curved Blue Doodle Arrow */}
            <svg width="58" height="40" viewBox="0 0 58 40" fill="none">
              <path
                d="M 4 30 C 16 10, 36 8, 52 20"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M 42 16 L 52 20 L 46 28"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Handwritten White Note */}
            <div
              style={{
                color: "#ffffff",
                fontFamily: "var(--font-caveat), 'Caveat', cursive, sans-serif",
                fontSize: 22,
                lineHeight: 1.2,
                textAlign: "left",
                transform: "rotate(-7deg)",
              }}
            >
              <div>Real</div>
              <div>People</div>
              <div>Real Work</div>
              <div>Real Possibilities</div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const formName = (formData.get("name") as string) || name;
    const formEmail = (formData.get("email") as string) || email;
    const formSubject = (formData.get("subject") as string) || subject;
    const formMsg = (formData.get("message") as string) || message;
    if (!formName || !formEmail) return;
    setSubmitted(true);
  }

  return (
    <main id="main-content" style={{ background: "#ffffff", minHeight: "100vh" }}>
      {/* 1. HERO SECTION */}
      <section className="container" style={{ padding: "48px 0 24px", position: "relative" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            alignItems: "center",
            gap: 48,
          }}
          className="contact-hero-grid"
        >
          {/* Left Column: Heading & Text */}
          <div style={{ position: "relative", maxWidth: 520 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#4b5563",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              CONTACT US
            </div>

            <h1
              style={{
                fontSize: "clamp(44px, 5.4vw, 70px)",
                fontWeight: 900,
                lineHeight: 1.06,
                letterSpacing: "-0.035em",
                margin: "10px 0 20px",
                color: "#0f172a",
              }}
            >
              Let&apos;s Build <br />
              What&apos;s <span style={{ color: "#0066FF" }}>Next.</span>
            </h1>

            <p
              style={{
                fontSize: 17,
                color: "#475569",
                lineHeight: 1.6,
                maxWidth: 460,
                margin: 0,
              }}
            >
              Have a question, partnership idea, or just want to say hello? We&apos;d love to hear from you. Our team is here to help.
            </p>

            {/* Handwritten Note: Let's Build Together + Arrow pointing to laptop */}
            <div
              className="handwritten contact-handwritten-note"
              style={{
                position: "absolute",
                right: -36,
                top: 28,
                transform: "rotate(-6deg)",
                color: "#1e293b",
                pointerEvents: "none",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
              }}
            >
              <div style={{ fontSize: 23, lineHeight: 1.15, textAlign: "right" }}>
                <div>Let&apos;s</div>
                <div>Build Together</div>
              </div>
              <svg width="44" height="34" viewBox="0 0 44 34" fill="none" style={{ marginTop: 2, marginRight: 6 }}>
                <path
                  d="M 6 4 C 18 10, 30 20, 36 28"
                  stroke="#1e293b"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M 24 28 L 36 28 L 34 16"
                  stroke="#1e293b"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Right Column: Desk Setup Photo */}
          <div style={{ width: "100%", maxWidth: 520, justifySelf: "end" }}>
            <div
              style={{
                borderRadius: 24,
                overflow: "hidden",
                boxShadow: "0 20px 48px -12px rgba(15, 23, 42, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.04)",
                aspectRatio: "16 / 11",
                background: "#f1f5f9",
              }}
            >
              <img
                src="/images/contact_hero_desk.jpg"
                alt="Build The Proof Studio"
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. CONTACT OPTIONS & FORM SECTION */}
      <section className="container" style={{ margin: "48px auto 80px" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1.35fr",
            gap: 36,
            alignItems: "flex-start",
          }}
          className="contact-main-grid"
        >
          {/* Left Column: 4 Channels Cards */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Card 1: Email Us */}
            <div
              className="contact-channel-card"
              style={{
                background: "#ffffff",
                border: "1px solid #edf2f7",
                borderRadius: 20,
                padding: "22px 24px",
                display: "flex",
                alignItems: "flex-start",
                gap: 18,
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "#eff6ff",
                  color: "#2563eb",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Mail size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "0 0 4px" }}>Email Us</h3>
                <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 8px", lineHeight: 1.45 }}>
                  For general inquiries, partnerships or support.
                </p>
                <a
                  href="mailto:hello@buildtheproof.in"
                  style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none" }}
                >
                  hello@buildtheproof.in
                </a>
              </div>
            </div>

            {/* Card 2: Call Us */}
            <div
              className="contact-channel-card"
              style={{
                background: "#ffffff",
                border: "1px solid #edf2f7",
                borderRadius: 20,
                padding: "22px 24px",
                display: "flex",
                alignItems: "flex-start",
                gap: 18,
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "#ecfdf5",
                  color: "#10b981",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Phone size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "0 0 4px" }}>Call Us</h3>
                <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 8px", lineHeight: 1.45 }}>
                  Mon - Fri, 10:00 AM - 6:00 PM
                </p>
                <a
                  href="tel:+919876543210"
                  style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none" }}
                >
                  +91 98765 43210
                </a>
              </div>
            </div>

            {/* Card 3: WhatsApp */}
            <div
              className="contact-channel-card"
              style={{
                background: "#ffffff",
                border: "1px solid #edf2f7",
                borderRadius: 20,
                padding: "22px 24px",
                display: "flex",
                alignItems: "flex-start",
                gap: 18,
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "#ffe4e6",
                  color: "#e11d48",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <MessageCircle size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "0 0 4px" }}>WhatsApp</h3>
                <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 8px", lineHeight: 1.45 }}>
                  Get in touch with us directly.
                </p>
                <a
                  href="https://wa.me/919876543210"
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none" }}
                >
                  +91 98765 43210
                </a>
              </div>
            </div>

            {/* Card 4: For Partnerships */}
            <div
              className="contact-channel-card"
              style={{
                background: "#ffffff",
                border: "1px solid #edf2f7",
                borderRadius: 20,
                padding: "22px 24px",
                display: "flex",
                alignItems: "flex-start",
                gap: 18,
                boxShadow: "0 2px 8px rgba(15, 23, 42, 0.02)",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: "#f5f3ff",
                  color: "#8b5cf6",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Users size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#0f172a", margin: "0 0 4px" }}>For Partnerships</h3>
                <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 8px", lineHeight: 1.45 }}>
                  Interested in collaborating with us?
                </p>
                <a
                  href="mailto:partners@buildtheproof.in"
                  style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none" }}
                >
                  partners@buildtheproof.in
                </a>
              </div>
            </div>
          </div>

          {/* Right Column: Contact Message Form */}
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #edf2f7",
              borderRadius: 24,
              padding: "40px 38px",
              boxShadow: "0 12px 36px -10px rgba(15, 23, 42, 0.06)",
            }}
          >
            <div style={{ marginBottom: 28 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: "#64748b",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                SEND US A MESSAGE
              </div>
              <h2
                style={{
                  fontSize: "clamp(26px, 3.2vw, 34px)",
                  fontWeight: 900,
                  color: "#0f172a",
                  margin: "0 0 8px",
                  letterSpacing: "-0.02em",
                }}
              >
                We&apos;re Here to Help.
              </h2>
              <p style={{ fontSize: 14, color: "#64748b", margin: 0 }}>
                Fill out the form and we&apos;ll get back to you as soon as possible.
              </p>
            </div>

            {submitted ? (
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: 16,
                  padding: "32px 24px",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "#10b981",
                    color: "#ffffff",
                    display: "grid",
                    placeItems: "center",
                    margin: "0 auto 16px",
                  }}
                >
                  <Check size={24} />
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: "#065f46", margin: "0 0 6px" }}>
                  Message Sent Successfully!
                </h3>
                <p style={{ fontSize: 14, color: "#047857", margin: "0 0 20px" }}>
                  Thank you for reaching out. Our team will get back to you within 24 business hours.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName("");
                    setEmail("");
                    setSubject("");
                    setMessage("");
                  }}
                  className="btn-black-pill"
                  style={{ padding: "10px 22px", fontSize: 13 }}
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {/* Row 1: Full Name & Email */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="contact-form-row">
                  <div>
                    <label htmlFor="contact-name" style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                      Full Name *
                    </label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      required
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 16px",
                        borderRadius: 12,
                        border: "1px solid #e2e8f0",
                        fontSize: 14,
                        outline: "none",
                        color: "#0f172a",
                        background: "#f8fafc",
                        transition: "border-color 0.2s, background 0.2s",
                      }}
                      onFocus={(e) => {
                        e.target.style.borderColor = "#0066FF";
                        e.target.style.background = "#ffffff";
                      }}
                      onBlur={(e) => {
                        e.target.style.borderColor = "#e2e8f0";
                        e.target.style.background = "#f8fafc";
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-email" style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                      Email Address *
                    </label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      required
                      placeholder="yourname@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 16px",
                        borderRadius: 12,
                        border: "1px solid #e2e8f0",
                        fontSize: 14,
                        outline: "none",
                        color: "#0f172a",
                        background: "#f8fafc",
                        transition: "border-color 0.2s, background 0.2s",
                      }}
                      onFocus={(e) => {
                        e.target.style.borderColor = "#0066FF";
                        e.target.style.background = "#ffffff";
                      }}
                      onBlur={(e) => {
                        e.target.style.borderColor = "#e2e8f0";
                        e.target.style.background = "#f8fafc";
                      }}
                    />
                  </div>
                </div>

                {/* Row 2: Subject */}
                <div>
                  <label htmlFor="contact-subject" style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                    Subject *
                  </label>
                  <div style={{ position: "relative" }}>
                    <select
                      id="contact-subject"
                      name="subject"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 16px",
                        borderRadius: 12,
                        border: "1px solid #e2e8f0",
                        fontSize: 14,
                        outline: "none",
                        color: subject ? "#0f172a" : "#94a3b8",
                        background: "#f8fafc",
                        appearance: "none",
                        cursor: "pointer",
                        transition: "border-color 0.2s, background 0.2s",
                      }}
                      onFocus={(e) => {
                        e.target.style.borderColor = "#0066FF";
                        e.target.style.background = "#ffffff";
                      }}
                      onBlur={(e) => {
                        e.target.style.borderColor = "#e2e8f0";
                        e.target.style.background = "#f8fafc";
                      }}
                    >
                      <option value="" disabled>
                        Select a topic
                      </option>
                      <option value="General Inquiry">General Inquiry</option>
                      <option value="Proof Verification">Proof Verification</option>
                      <option value="For Companies & Hiring">For Companies &amp; Hiring</option>
                      <option value="Partnership & Collaboration">Partnership &amp; Collaboration</option>
                      <option value="Technical Support">Technical Support</option>
                    </select>
                    <ChevronDown
                      size={18}
                      style={{
                        position: "absolute",
                        right: 14,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "#64748b",
                        pointerEvents: "none",
                      }}
                    />
                  </div>
                </div>

                {/* Row 3: Message */}
                <div>
                  <label htmlFor="contact-message" style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    required
                    rows={5}
                    maxLength={500}
                    placeholder="Tell us how we can help..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "12px 16px",
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      fontSize: 14,
                      outline: "none",
                      color: "#0f172a",
                      background: "#f8fafc",
                      resize: "vertical",
                      fontFamily: "inherit",
                      transition: "border-color 0.2s, background 0.2s",
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = "#0066FF";
                      e.target.style.background = "#ffffff";
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = "#e2e8f0";
                      e.target.style.background = "#f8fafc";
                    }}
                  />
                  <div style={{ textAlign: "right", fontSize: 12, color: "#94a3b8", marginTop: 4 }}>
                    {message.length}/500
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  style={{
                    background: "#0066FF",
                    color: "#ffffff",
                    fontWeight: 700,
                    padding: "14px 28px",
                    borderRadius: 9999,
                    fontSize: 14,
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: "0 8px 20px -4px rgba(0, 102, 255, 0.35)",
                    transition: "all 0.18s ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#0052cc")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "#0066FF")}
                >
                  Send Message <ArrowRight size={15} />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* 3. DARK 3D CTA BANNER */}
      <section className="container" style={{ margin: "60px auto 90px" }}>
        <div
          style={{
            position: "relative",
            borderRadius: 24,
            overflow: "hidden",
            background: "#080c14",
            minHeight: 310,
            display: "flex",
            alignItems: "center",
            padding: "52px 56px",
            boxShadow: "0 20px 48px rgba(0, 0, 0, 0.35)",
          }}
        >
          {/* Right-aligned 3D blue rings image with gradient fade to left */}
          <div
            style={{
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              width: "48%",
              overflow: "hidden",
              pointerEvents: "none",
            }}
          >
            <img
              src="/images/company_cta_blue_3d.jpg"
              alt="3D Glowing Blue Loops"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "center",
              }}
            />
            {/* Soft gradient fade over the image so left is deep dark */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(to right, #080c14 0%, rgba(8, 12, 20, 0.35) 35%, transparent 80%)",
              }}
            />
          </div>

          {/* Left Content */}
          <div style={{ position: "relative", zIndex: 2, maxWidth: 480 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: "#93c5fd",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                marginBottom: 12,
              }}
            >
              READY TO TAKE THE NEXT STEP?
            </div>

            <h2
              style={{
                fontSize: "clamp(32px, 4vw, 44px)",
                fontWeight: 900,
                color: "#ffffff",
                lineHeight: 1.1,
                margin: "0 0 14px",
                letterSpacing: "-0.03em",
              }}
            >
              Let&apos;s create more <br />
              opportunities <span style={{ color: "#0066FF" }}>together.</span>
            </h2>

            <p style={{ fontSize: 16, color: "#cbd5e1", lineHeight: 1.55, margin: "0 0 28px", maxWidth: 440 }}>
              Whether you&apos;re a learner, a company, or a community — we&apos;d love to be part of your journey.
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <Link
                href="/signup"
                style={{
                  background: "#ffffff",
                  color: "#0f172a",
                  fontWeight: 700,
                  padding: "12px 24px",
                  borderRadius: 9999,
                  fontSize: 14,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  textDecoration: "none",
                  transition: "all 0.18s ease",
                }}
              >
                Create Your Proof <ArrowRight size={15} />
              </Link>
              <Link
                href="/companies"
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1.5px solid rgba(255, 255, 255, 0.25)",
                  color: "#ffffff",
                  fontWeight: 600,
                  padding: "12px 24px",
                  borderRadius: 9999,
                  fontSize: 14,
                  textDecoration: "none",
                  transition: "all 0.18s ease",
                }}
              >
                Partner With Us
              </Link>
            </div>
          </div>

          {/* Middle Handwritten Note & Blue Doodle Arrow */}
          <div
            style={{
              position: "absolute",
              right: "34%",
              bottom: "22%",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 4,
              pointerEvents: "none",
              zIndex: 3,
            }}
          >
            {/* Handwritten White Note */}
            <div
              style={{
                color: "#ffffff",
                fontFamily: "var(--font-caveat), 'Caveat', cursive, sans-serif",
                fontSize: 22,
                lineHeight: 1.2,
                textAlign: "left",
                transform: "rotate(-8deg)",
              }}
            >
              <div>Real Skills</div>
              <div>Real People</div>
              <div>Real Opportunities</div>
            </div>

            {/* Curved Blue Doodle Arrow curving down-right towards 3D loop */}
            <svg width="55" height="34" viewBox="0 0 55 34" fill="none" style={{ marginTop: 2, marginRight: 20 }}>
              <path
                d="M 6 8 C 18 24, 36 26, 46 16"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M 36 16 L 46 16 L 44 26"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </section>
    </main>
  );
}

export function LoginPage() {
  return (
    <main
      id="main-content"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "60px 20px",
        background: "linear-gradient(180deg, #f8fafd 0%, #edf4fc 100%)",
      }}
    >
      <div style={{ width: "100%", maxWidth: 820, margin: "0 auto" }}>
        {/* Brand Header */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <Link href="/" style={{ display: "inline-block", marginBottom: 20 }}>
            <img
              src="/images/logo.png"
              alt="Build The Proof"
              width={190}
              height={48}
              style={{ height: 48, width: "auto", objectFit: "contain" }}
            />
          </Link>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 14px",
              background: "#e8f0fe",
              color: "#0066FF",
              borderRadius: 9999,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.03em",
              marginBottom: 12,
            }}
          >
            WORKSPACE GATEWAY
          </div>
          <h1
            style={{
              fontSize: "clamp(28px, 3.5vw, 36px)",
              fontWeight: 900,
              color: "#0f172a",
              margin: "0 0 10px",
              letterSpacing: "-0.02em",
            }}
          >
            Sign in to Build The Proof
          </h1>
          <p
            style={{
              fontSize: 15,
              color: "#64748b",
              maxWidth: 520,
              margin: "0 auto",
              lineHeight: 1.6,
            }}
          >
            Select your workspace to access your dedicated dashboard, tools, and verified records.
          </p>
        </div>

        {/* Dual Workspace Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 24,
            marginBottom: 28,
          }}
        >
          {/* 1. Proof Builder Workspace */}
          <a
            href={roleAppHref("user", "/dashboard")}
            className="card-hover"
            style={{
              background: "#ffffff",
              borderRadius: 24,
              border: "1px solid #e2e8f0",
              padding: "32px 28px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              textDecoration: "none",
              boxShadow: "0 8px 24px rgba(0, 102, 255, 0.05)",
              transition: "all 0.22s ease",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 20,
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: "linear-gradient(135deg, #0066FF 0%, #0052cc 100%)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#ffffff",
                    boxShadow: "0 6px 16px rgba(0, 102, 255, 0.25)",
                  }}
                >
                  <FileCheck2 size={24} />
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#0066FF",
                    background: "#edf5ff",
                    padding: "4px 10px",
                    borderRadius: 9999,
                    letterSpacing: "0.02em",
                  }}
                >
                  STUDENTS & BUILDERS
                </span>
              </div>

              <h2
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  color: "#0f172a",
                  margin: "0 0 8px",
                  letterSpacing: "-0.01em",
                }}
              >
                Proof Builder
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: "#64748b",
                  lineHeight: 1.6,
                  margin: "0 0 20px",
                }}
              >
                Manage your proofs, verify GitHub projects, submit challenge deliverables, and build your verified reputation.
              </p>
            </div>

            <div>
              <div
                style={{
                  fontSize: 12,
                  color: "#94a3b8",
                  fontFamily: "monospace",
                  marginBottom: 14,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#22c55e",
                    display: "inline-block",
                  }}
                />
                proof-builder.buildtheproof.in
              </div>
              <div
                className="btn-blue-pill"
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "12px 20px",
                  fontSize: 14,
                  boxSizing: "border-box",
                }}
              >
                Open Proof Builder <ArrowRight size={16} />
              </div>
            </div>
          </a>

          {/* 2. Company Portal */}
          <a
            href={roleAppHref("company", "/dashboard")}
            className="card-hover"
            style={{
              background: "#ffffff",
              borderRadius: 24,
              border: "1px solid #e2e8f0",
              padding: "32px 28px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              textDecoration: "none",
              boxShadow: "0 8px 24px rgba(15, 23, 42, 0.05)",
              transition: "all 0.22s ease",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 20,
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#ffffff",
                    boxShadow: "0 6px 16px rgba(15, 23, 42, 0.2)",
                  }}
                >
                  <BriefcaseBusiness size={24} />
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#334155",
                    background: "#f1f5f9",
                    padding: "4px 10px",
                    borderRadius: 9999,
                    letterSpacing: "0.02em",
                  }}
                >
                  RECRUITERS & COMPANIES
                </span>
              </div>

              <h2
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  color: "#0f172a",
                  margin: "0 0 8px",
                  letterSpacing: "-0.01em",
                }}
              >
                Company Portal
              </h2>
              <p
                style={{
                  fontSize: 14,
                  color: "#64748b",
                  lineHeight: 1.6,
                  margin: "0 0 20px",
                }}
              >
                Post hiring challenges, evaluate builder submissions, discover verified talent, and manage your team pipeline.
              </p>
            </div>

            <div>
              <div
                style={{
                  fontSize: 12,
                  color: "#94a3b8",
                  fontFamily: "monospace",
                  marginBottom: 14,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#22c55e",
                    display: "inline-block",
                  }}
                />
                company.buildtheproof.in
              </div>
              <div
                className="btn-black-pill"
                style={{
                  width: "100%",
                  justifyContent: "center",
                  padding: "12px 20px",
                  fontSize: 14,
                  boxSizing: "border-box",
                }}
              >
                Open Company Portal <ArrowRight size={16} />
              </div>
            </div>
          </a>
        </div>

        {/* Footer Guidance */}
        <div
          style={{
            textAlign: "center",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 18,
            flexWrap: "wrap",
            fontSize: 14,
            color: "#64748b",
          }}
        >
          <span>
            New to Build The Proof?{" "}
            <Link
              href="/signup"
              style={{ fontWeight: 700, color: "#0066FF", textDecoration: "none" }}
            >
              Create an account
            </Link>
          </span>
          <span style={{ color: "#cbd5e1" }}>•</span>
          <span>
            Need help?{" "}
            <Link
              href="/contact"
              style={{ fontWeight: 600, color: "#475569", textDecoration: "none" }}
            >
              Contact support
            </Link>
          </span>
        </div>
      </div>
    </main>
  );
}

function PageHero({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children?: React.ReactNode }) { return <section className="hero"><div className="container"><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1><p className="lede">{text}</p>{children}</div></section>; }
function FlowCard({ dark, icon: Icon, title, badge, text, steps }: { dark?: boolean; icon: typeof FileText; title: string; badge: string; text: string; steps: string[] }) { return <div className={`card flow-card ${dark ? "dark" : ""}`}><span className="icon-box"><Icon size={20}/></span><h3 style={{ fontSize: 26, margin: "18px 0 8px" }}>{title}</h3><VerificationBadge value={badge}/><p className="subtle">{text}</p><div className="step-list">{steps.map((step, index) => <div className="step" key={step}><span className="step-number">{index + 1}</span><span>{step}</span></div>)}</div></div>; }
function Panel({ title, children }: { title: string; children: React.ReactNode }) { return <section className="card card-pad" style={{ marginTop: 18 }}><div className="panel-head"><h2>{title}</h2></div>{children}</section>; }
function ProfileList({ title, items }: { title: string; items: { title: string; meta: string; detail?: string }[] }) { if (!items.length) return null; return <div className="card card-pad"><h3>{title}</h3><div className="stack" style={{ marginTop: 16 }}>{items.map((item) => <div className="list-row" key={`${item.title}-${item.meta}`}><div><strong>{item.title}</strong><div className="tiny">{item.meta}</div>{item.detail && <p className="subtle" style={{ fontSize: 13, margin: "6px 0 0" }}>{item.detail}</p>}</div></div>)}</div></div>; }
function InfoRow({ icon: Icon, label }: { icon: typeof FileText; label: string }) { return <div className="list-row"><span className="person"><Icon size={16}/><span>{label}</span></span></div>; }
function FileRow({ name, meta, href }: { name: string; meta: string; href?: string }) {
  const content = <><span className="icon-box"><FileText size={18}/></span><div style={{ flex: 1 }}><strong>{name}</strong><div className="tiny">{meta}</div></div><Eye size={16}/></>;
  if (href) return <a className="file-card" href={href} target="_blank" rel="noreferrer">{content}</a>;
  return <div className="file-card">{content}</div>;
}
function Field({ label, id, placeholder, type = "text" }: { label: string; id: string; placeholder: string; type?: string }) { return <div className="field"><label htmlFor={id}>{label}</label><input id={id} name={id} type={type} className="input" required placeholder={placeholder}/></div>; }
function StatsStrip({ items }: { items: [string, string | number][] }) { return <div className="trust-strip">{items.map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>; }
function EmptyWhen<T>({ items, title }: { items: T[]; title: string }) { return items.length ? null : <div className="card empty"><div><Search size={32}/><h3>{title}</h3></div></div>; }
function NotFoundCard({ title = "We could not find that record" }: { title?: string }) { return <main id="main-content" className="container page-section"><div className="card empty"><div><Search size={38}/><h1>{title}</h1><p className="subtle">Try another route or return to the directory.</p><Link className="btn" href="/">Return home</Link></div></div></main>; }
function CTA() { return <section className="page-section"><div className="container"><div className="cta-panel"><div><div className="eyebrow" style={{ color: "#ffffff" }}>Build the evidence</div><h2 style={{ fontSize: 34, margin: "10px 0" }}>Ready to make your work verifiable?</h2><p style={{ color: "#e8f0fe", margin: 0 }}>Publish real work and let it speak for itself.</p></div><div className="actions"><Link className="btn btn-accent" href="/signup">Get started</Link><Link className="btn btn-secondary" href="/proofs">Browse proofs</Link></div></div></div></section>; }
