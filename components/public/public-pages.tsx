/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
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
  MoreHorizontal,
  Palette,
  Phone,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  UploadCloud,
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

const FEATURED_PROOFS_MOCKUP = [
  {
    id: "p1",
    title: "E-commerce Landing Page",
    author: "Aisha Rahman",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=60&h=60&fit=crop&crop=face",
    image: "/images/saas_landing_thumb.jpg",
    tags: ["UI/UX", "Web Design", "No-Code"],
    views: "1.2K",
    likes: "124",
    slug: "e-commerce-landing-page",
  },
  {
    id: "p2",
    title: "Brand Identity System",
    author: "Nikhil S",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=60&h=60&fit=crop&crop=face",
    image: "/images/riyah_brand.jpg",
    tags: ["Branding", "Design", "Creative"],
    views: "2.4K",
    likes: "210",
    slug: "brand-identity-system-riyah",
  },
  {
    id: "p3",
    title: "Fitness App UI Design",
    author: "Sneha K",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=60&h=60&fit=crop&crop=face",
    image: "/images/fitness_app_thumb.jpg",
    tags: ["UI/UX", "Product Design", "Figma"],
    views: "3.6K",
    likes: "318",
    slug: "fitness-app-ui-design",
  },
  {
    id: "p4",
    title: "Marketing Campaign for a D2C Brand",
    author: "Riyaz M",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=60&h=60&fit=crop&crop=face",
    image: "/images/marketing_campaign.jpg",
    tags: ["Marketing", "Content", "Analytics"],
    views: "980",
    likes: "86",
    slug: "marketing-campaign-d2c",
  },
  {
    id: "p5",
    title: "Short Film – The Shift",
    author: "Vishnu PK",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=60&h=60&fit=crop&crop=face",
    image: "/images/film_shift.jpg",
    tags: ["Video", "Editing", "Storytelling"],
    views: "4.9K",
    likes: "172",
    slug: "short-film-the-shift",
  },
];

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
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    flexWrap: "wrap",
                    marginBottom: 32,
                  }}
                >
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
                    <strong>10K+</strong> builders are showcasing their work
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
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1.2fr 0.8fr",
                        gap: 16,
                        alignItems: "center",
                      }}
                    >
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
                <div
                  className="handwritten"
                  style={{
                    position: "absolute",
                    right: -32,
                    bottom: -54,
                    color: "#1e293b",
                    fontSize: 22,
                    textAlign: "left",
                    transform: "rotate(2deg)",
                    pointerEvents: "none",
                    lineHeight: 1.25,
                  }}
                >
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
                <span style={{ color: "#4f46e5" }}>Proof</span> gets you inside.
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
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, borderTop: "1px solid #e5e7eb", paddingTop: 24 }}>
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
              <div
                style={{
                  position: "absolute",
                  top: 28,
                  left: -20,
                  background: "#ffffff",
                  border: "1px solid #e5e7eb",
                  boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
                  padding: "8px 16px",
                  borderRadius: 9999,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                <span>💡</span>
                <span>Ideas become projects</span>
              </div>

              {/* Floating Pill 2: Projects become proof */}
              <div
                style={{
                  position: "absolute",
                  top: "45%",
                  left: -28,
                  background: "#ffffff",
                  border: "1px solid #e5e7eb",
                  boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
                  padding: "8px 16px",
                  borderRadius: 9999,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                <span>💼</span>
                <span>Projects become proof</span>
              </div>

              {/* Floating Pill 3: Proof creates opportunities */}
              <div
                style={{
                  position: "absolute",
                  bottom: 36,
                  left: -16,
                  background: "#ffffff",
                  border: "1px solid #e5e7eb",
                  boxShadow: "0 8px 20px rgba(0, 0, 0, 0.08)",
                  padding: "8px 16px",
                  borderRadius: 9999,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                <span>🚀</span>
                <span>Proof creates opportunities</span>
              </div>

              {/* Floating Green Card on Right */}
              <div
                style={{
                  position: "absolute",
                  top: 24,
                  right: -16,
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  boxShadow: "0 8px 20px rgba(16, 185, 129, 0.12)",
                  padding: "12px 18px",
                  borderRadius: 14,
                  color: "#065f46",
                  fontSize: 13,
                  fontWeight: 700,
                  lineHeight: 1.6,
                }}
              >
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
              <span style={{ color: "#6366f1" }}>5 Simple Steps.</span>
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

      {/* 5. FEATURED PROOFS */}
      <section className="page-section" style={{ padding: "64px 0" }}>
        <div className="container">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, gap: 16 }}>
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#6b7280",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 6,
                }}
              >
                FEATURED PROOFS
              </div>
              <h2
                style={{
                  fontSize: "clamp(26px, 3vw, 38px)",
                  fontWeight: 900,
                  letterSpacing: "-0.03em",
                  margin: 0,
                  color: "#111827",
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
                color: "#4f46e5",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              View All Proofs <ArrowRight size={15} />
            </Link>
          </div>

          <div className="proofs-5-grid">
            {FEATURED_PROOFS_MOCKUP.map((p) => (
              <article key={p.id} className="proof-item-card">
                <img src={p.image} alt={p.title} className="proof-item-thumb" />
                <div className="proof-item-body">
                  <h3
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: "#111827",
                      margin: "0 0 8px",
                      lineHeight: 1.35,
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {p.title}
                  </h3>

                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 12 }}>
                    <img
                      src={p.avatar}
                      alt={p.author}
                      style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }}
                    />
                    <span style={{ fontSize: 12, color: "#6b7280", fontWeight: 600 }}>{p.author}</span>
                  </div>

                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 14 }}>
                    {p.tags.map((t) => (
                      <span
                        key={t}
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "3px 6px",
                          borderRadius: 4,
                          background: "#f1f5f9",
                          color: "#475569",
                        }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: "auto",
                      paddingTop: 10,
                      borderTop: "1px solid #f1f5f9",
                      fontSize: 11,
                      color: "#94a3b8",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <Eye size={12} /> {p.views}
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <Heart size={12} /> {p.likes}
                    </span>
                    <button
                      type="button"
                      style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", padding: 0 }}
                      aria-label="Save proof"
                    >
                      <Bookmark size={12} />
                    </button>
                  </div>
                </div>
              </article>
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

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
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
                      <Link
                        href={`/builder/${c.profileSlug}`}
                        className="btn-white-pill"
                        style={{ padding: "6px 14px", fontSize: 12, marginLeft: 6 }}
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

              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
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
  return <main id="main-content"><PageHero eyebrow="How it works" title="Publish real work. It's public the moment you submit it." text="No pending review queue — a complete proof goes live immediately, and stays accountable to platform moderation afterward."/><section className="page-section compact"><div className="container flow-grid"><FlowCard icon={UploadCloud} title="Showcase flow" badge="Verified" text="Upload existing work, describe your contribution, and publish instantly." steps={["Add project details and skills", "Attach evidence — files or links", "Submit to publish immediately", "Keep editing it any time"]}/><FlowCard dark icon={ShieldCheck} title="Trust and moderation" badge="Admin reviewed" text="Publishing is instant, but not unaccountable — an admin can take down a proof that doesn't hold up." steps={["Proofs are public on submit", "Anyone can inspect the evidence", "Admins can take down bad-faith proofs", "A taken-down proof can be reinstated"]}/></div></section><CTA/></main>;
}

export function ProofsPage() {
  const [items, setItems] = useState<PublicProofDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    listPublicProofs(query.trim().length >= 2 ? { q: query.trim() } : {})
      .then((page) => { if (!cancelled) setItems(page.items); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query]);

  return <main id="main-content"><PageHero eyebrow="Public proof directory" title="Search the work, not the claims." text="Every result is verified, inspectable, and linked to a public profile."/><section className="page-section compact"><div className="container"><FilterRow query={query} setQuery={setQuery}/>{!loading && <p className="subtle">Showing {items.length} verified proofs</p>}<div className="grid grid-3">{items.map((proof) => <RealProofCard proof={proof} key={proof.id}/>)}</div>{!loading && <EmptyWhen items={items} title="No verified proofs yet"/>}</div></section></main>;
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
  return <article className="card card-pad">
    <div className="program-card-top"><div><div className="eyebrow">{proof.skills[0]?.name ?? "Proof"}</div><h2>{proof.title}</h2></div><VerificationBadge value={proof.status}/></div>
    <p className="subtle">{proof.summary}</p>
    <div className="tag-row">{proof.skills.slice(0, 4).map((skill) => <span className="tag" key={skill.id}>{skill.name}</span>)}</div>
    <div className="proof-meta" style={{ marginTop: 20 }}>
      <span className="tiny"><Eye size={13}/> {proof.metrics.views.toLocaleString()} views</span>
      <Link className="btn btn-secondary btn-sm" href={`/proofs/${proof.slug}`}>Open full proof</Link>
    </div>
  </article>;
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
                  FOR COMPANIES
                </div>

                <h1
                  style={{
                    fontSize: "clamp(42px, 5.2vw, 72px)",
                    fontWeight: 900,
                    lineHeight: 1.05,
                    letterSpacing: "-0.04em",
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
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    flexWrap: "wrap",
                    marginBottom: 32,
                  }}
                >
                  <Link href="http://localhost:5005/login" className="btn-black-pill">
                    Hire Talent <ArrowRight size={15} />
                  </Link>
                  <Link href="http://localhost:5005/login" className="btn-white-pill">
                    Post a Challenge
                  </Link>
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
                  className="handwritten"
                  style={{
                    position: "absolute",
                    right: -10,
                    bottom: -54,
                    color: "#1e293b",
                    fontSize: 22,
                    textAlign: "left",
                    transform: "rotate(3deg)",
                    pointerEvents: "none",
                    lineHeight: 1.25,
                  }}
                >
                  <div>Real Skills</div>
                  <div>Real Projects</div>
                  <div>Real Impact</div>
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
            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ebf4fe", color: "#0066FF", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <ShieldCheck size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Verified Proof</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.5 }}>Every skill and project is reviewed and verified.</p>
              </div>
            </div>

            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#fee2e2", color: "#ef4444", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Users size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Job-Ready Talent</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.5 }}>Find people with real project experience.</p>
              </div>
            </div>

            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#dcfce7", color: "#16a34a", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <Zap size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Company Challenges</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.5 }}>Post real problems and get solutions.</p>
              </div>
            </div>

            <div className="company-why-card">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center", flexShrink: 0 }}>
                <BarChart3 size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: "#111827", margin: "0 0 6px" }}>Faster Hiring</h3>
                <p style={{ fontSize: 13, color: "#6b7280", margin: 0, lineHeight: 1.5 }}>Shortlist the right talent with confidence.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. HOW IT WORKS FOR COMPANIES */}
      <section id="how-it-works" className="container" style={{ margin: "80px auto" }}>
        <div style={{ textAlign: "center", maxWidth: 640, margin: "0 auto 36px" }}>
          <h2 style={{ fontSize: "clamp(32px, 4vw, 44px)", fontWeight: 900, color: "#111827", margin: "0 0 12px", letterSpacing: "-0.03em" }}>
            How It Works for Companies
          </h2>
          <p style={{ fontSize: 16, color: "#6b7280", margin: 0 }}>
            A simple process to find, evaluate and hire the right talent.
          </p>
        </div>

        <div className="company-steps-grid">
          {/* 01 */}
          <div className="company-step-card">
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#ebf4fe", color: "#0066FF", display: "grid", placeItems: "center" }}>
              <FileText size={20} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#0066FF" }}>01</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: "2px 0 6px" }}>Post a Challenge</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>Share your problem, requirements and timeline.</div>
            </div>
          </div>

          <div className="step-connector-arrow">
            <ArrowRight size={18} />
          </div>

          {/* 02 */}
          <div className="company-step-card">
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#fee2e2", color: "#ef4444", display: "grid", placeItems: "center" }}>
              <Users size={20} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#ef4444" }}>02</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: "2px 0 6px" }}>Review Proofs</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>Get submissions from verified talent.</div>
            </div>
          </div>

          <div className="step-connector-arrow">
            <ArrowRight size={18} />
          </div>

          {/* 03 */}
          <div className="company-step-card">
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#dcfce7", color: "#16a34a", display: "grid", placeItems: "center" }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#16a34a" }}>03</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: "2px 0 6px" }}>Evaluate & Shortlist</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>See real work, skills and outcomes.</div>
            </div>
          </div>

          <div className="step-connector-arrow">
            <ArrowRight size={18} />
          </div>

          {/* 04 */}
          <div className="company-step-card">
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center" }}>
              <Send size={20} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#d97706" }}>04</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: "2px 0 6px" }}>Hire & Collaborate</div>
              <div style={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>Turn top talent into long-term team members.</div>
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
          <Link href="http://localhost:5005/login" style={{ fontSize: 14, fontWeight: 700, color: "#0066FF", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
            View All Stories <ArrowRight size={14} />
          </Link>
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
            <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Riya Sharma</div>
              <div style={{ fontSize: 12, color: "#64748b" }}>Hiring Manager, Google</div>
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
            <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Arjun Menon</div>
              <div style={{ fontSize: 12, color: "#64748b" }}>Talent Lead, Microsoft</div>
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
            <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a" }}>Elena Rodriguez</div>
              <div style={{ fontSize: 12, color: "#64748b" }}>Product Lead, Spotify</div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. DARK 3D CTA BANNER */}
      <section className="container" style={{ margin: "80px auto 90px" }}>
        <div className="dark-cta-banner-container">
          <img
            src="/images/dark_cta_3d.jpg"
            alt="3D Glowing Rings"
            className="dark-cta-banner-bg"
          />

          <div className="dark-cta-banner-content">
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: "#93c5fd",
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              READY TO BUILD A STRONGER TEAM?
            </div>

            <h2
              style={{
                fontSize: "clamp(34px, 4.5vw, 54px)",
                fontWeight: 900,
                color: "#ffffff",
                lineHeight: 1.1,
                margin: "0 0 14px",
                letterSpacing: "-0.03em",
              }}
            >
              Post your first challenge today.
            </h2>

            <p style={{ fontSize: 16, color: "#cbd5e1", lineHeight: 1.5, margin: "0 0 28px" }}>
              Find verified talent, get real solutions and build what&apos;s next.
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <Link
                href="http://localhost:5005/login"
                className="btn-white-pill"
                style={{ background: "#ffffff", color: "#111827", fontWeight: 700 }}
              >
                Post a Challenge <ArrowRight size={15} />
              </Link>
              <Link
                href="/contact"
                className="btn-white-pill"
                style={{
                  background: "transparent",
                  color: "#ffffff",
                  borderColor: "rgba(255, 255, 255, 0.4)",
                  fontWeight: 600,
                }}
              >
                Talk to Our Team
              </Link>
            </div>
          </div>

          {/* Handwritten White Note in Banner */}
          <div
            className="handwritten"
            style={{
              position: "absolute",
              right: 80,
              bottom: 40,
              color: "rgba(255, 255, 255, 0.9)",
              fontSize: 22,
              textAlign: "left",
              transform: "rotate(3deg)",
              pointerEvents: "none",
              zIndex: 3,
              lineHeight: 1.25,
            }}
          >
            <div>Real</div>
            <div>People</div>
            <div>Real Work</div>
            <div>Real Possibilities</div>
            <svg width="45" height="34" viewBox="0 0 45 34" fill="none" style={{ marginTop: 2 }}>
              <path
                d="M5 4 C 18 28, 32 28, 40 8"
                stroke="rgba(255, 255, 255, 0.9)"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M34 16 L 40 8 L 32 6"
                stroke="rgba(255, 255, 255, 0.9)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </div>
        </div>
      </section>
    </main>
  );
}

export function ContactPage() {
  const [audience, setAudience] = useState("Proof Builder");
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = encodeURIComponent(`From: ${form.get("name")} <${form.get("email")}>\nI am a: ${audience}\n\n${form.get("message")}`);
    window.location.href = `mailto:support@buildtheproof.example?subject=${encodeURIComponent("Contact from " + form.get("name"))}&body=${body}`;
  }
  return <main id="main-content"><PageHero eyebrow="Contact" title="Tell us what you want to prove." text="Choose the context that fits and send us a note."/><section className="page-section compact"><div className="container detail-grid"><form className="card card-pad form-grid" onSubmit={handleSubmit}><Field label="Name" id="name" placeholder="Your name"/><Field label="Work email" id="email" type="email" placeholder="you@company.com"/><div className="field field-full"><label htmlFor="audience">I am a...</label><select id="audience" name="audience" className="input" value={audience} onChange={(event) => setAudience(event.target.value)}><option>Proof Builder</option><option>Company</option></select></div><div className="field field-full"><label htmlFor="message">How can we help?</label><textarea id="message" name="message" className="textarea" required minLength={20} placeholder="Share a little context"/></div><div className="field-full actions"><button className="btn" type="submit"><Check size={13}/> Send message</button></div></form><aside className="stack"><div className="card card-pad"><h3>Builder support</h3><p className="subtle">Questions about proof requirements or account access.</p><strong>support@buildtheproof.example</strong></div><div className="card card-pad"><h3>For companies</h3><p className="subtle">Bring your hiring workflow to Build The Proof.</p><strong>partners@buildtheproof.example</strong></div></aside></div></section></main>;
}

export function LoginPage() {
  const roles = [
    { label: "Proof Builder", role: "user" as const, icon: FileCheck2, text: "Manage your proofs and applications." },
    { label: "Company", role: "company" as const, icon: BriefcaseBusiness, text: "Manage roles, applications, and your team." },
  ];
  return <main id="main-content" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}><section className="page-section" style={{ width: "100%" }}><div className="container" style={{ maxWidth: 720 }}><div style={{ textAlign: "center", marginBottom: 28 }}><div className="eyebrow">Sign in</div><h1 className="page-title">Which workspace do you want to open?</h1><p className="subtle">You&apos;ll sign in with your email and password on the next screen.</p></div><div className="grid grid-2">{roles.map(({ label, role, icon: Icon, text }) => <a className="card card-pad card-hover" style={{ textAlign: "left" }} key={role} href={roleAppHref(role)}><div className="program-card-top"><span className="icon-box"><Icon size={19}/></span><ArrowRight size={18}/></div><h3 style={{ fontSize: 20, marginTop: 16 }}>{label}</h3><p className="subtle" style={{ marginBottom: 0 }}>{text}</p></a>)}</div><p className="subtle" style={{ textAlign: "center", marginTop: 24 }}>New here? <Link href="/signup">Create an account</Link></p></div></section></main>;
}

function PageHero({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children?: React.ReactNode }) { return <section className="hero"><div className="container"><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1><p className="lede">{text}</p>{children}</div></section>; }
function FlowCard({ dark, icon: Icon, title, badge, text, steps }: { dark?: boolean; icon: typeof FileText; title: string; badge: string; text: string; steps: string[] }) { return <div className={`card flow-card ${dark ? "dark" : ""}`}><span className="icon-box"><Icon size={20}/></span><h3 style={{ fontSize: 26, margin: "18px 0 8px" }}>{title}</h3><VerificationBadge value={badge}/><p className="subtle">{text}</p><div className="step-list">{steps.map((step, index) => <div className="step" key={step}><span className="step-number">{index + 1}</span><span>{step}</span></div>)}</div></div>; }
function FilterRow({ query, setQuery, children }: { query: string; setQuery: (value: string) => void; children?: React.ReactNode }) { return <div className="filters"><div className="search-wrap"><Search size={17}/><input className="input" placeholder="Search by title, skill, provider" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search"/></div>{children}</div>; }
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
