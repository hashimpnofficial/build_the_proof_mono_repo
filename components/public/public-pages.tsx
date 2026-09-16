/* eslint-disable @next/next/no-img-element */
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  BriefcaseBusiness,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  FolderGit2,
  GraduationCap,
  Heart,
  HelpCircle,
  Layers,
  Mail,
  MapPin,
  Phone,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UploadCloud,
  Users,
  X,
  Zap,
} from "lucide-react";
import { LoadingSkeleton, VerificationBadge } from "@/components/common";
import { getPublicBuilderProfile, getPublicBuilderProofs, getPublicProofBySlug, listPublicProofs, recordProofView } from "@/lib/api/public-data";
import { roleAppHref } from "@/lib/role-apps";
import type { ProofContentBlock, PublicBuilderProfileDto, PublicProofDto } from "@/types";

interface Workshop {
  id: string;
  title: string;
  badge: string;
  dateBadge: string;
  image: string;
  desc: string;
  tools: string[];
  joinedCount: string;
  avatars: string[];
}

const FEATURED_WORKSHOPS: Workshop[] = [
  {
    id: "full-stack-web-app",
    title: "Full-Stack Web App Workshop",
    badge: "Live Workshop",
    dateBadge: "Jan 15, 2024",
    image: "/images/workshop_fullstack.jpg",
    desc: "Build and deploy a real-world SaaS application from scratch using modern tools like Next.js, Supabase, and Tailwind CSS.",
    tools: ["Next.js", "Supabase", "Tailwind"],
    joinedCount: "+230 joined",
    avatars: ["#1a73e8", "#34a853", "#ea4335", "#fbbc05"],
  },
  {
    id: "build-with-ai",
    title: "Build with AI: From Idea to Product",
    badge: "AI & Productivity",
    dateBadge: "Jan 22, 2024",
    image: "/images/workshop_ai_product.jpg",
    desc: "Turn your ideas into powerful AI applications. Learn prompt engineering, build with OpenAI, and ship a working product.",
    tools: ["OpenAI", "Python", "Streamlit"],
    joinedCount: "+190 joined",
    avatars: ["#8430ce", "#1a73e8", "#ff6d00", "#00897b"],
  },
  {
    id: "product-design-real-problems",
    title: "Product Design for Real Problems",
    badge: "Design & Creatives",
    dateBadge: "Jan 29, 2024",
    image: "/images/workshop_product_design.jpg",
    desc: "Learn the complete design process from research to high-fidelity prototypes. Solve a real problem and build a case study.",
    tools: ["Figma", "FigJam", "Notion"],
    joinedCount: "+180 joined",
    avatars: ["#e91e63", "#00bcd4", "#4caf50", "#3f51b5"],
  },
];

const FEATURED_PROJECTS = [
  {
    id: "meditrack",
    category: "HEALTHCARE",
    categoryColor: "#0284c7",
    title: "MediTrack – Patient Care Platform",
    desc: "A full-stack application to manage patient records, appointments, and analytics.",
    author: "Sarah K.",
    authorTime: "2 weeks ago",
    authorAvatar: "SK",
    authorAvatarBg: "#e0f2fe",
    authorAvatarColor: "#0284c7",
    image: "/images/project_meditrack.jpg",
    views: "1.2k",
    likes: "86",
    slug: "meditrack-patient-care",
  },
  {
    id: "mindmate",
    category: "AI / MACHINE LEARNING",
    categoryColor: "#7c3aed",
    title: "MindMate – Mental Wellness AI",
    desc: "An AI-powered journaling assistant that provides personalized insights and resources.",
    author: "Alex R.",
    authorTime: "3 weeks ago",
    authorAvatar: "AR",
    authorAvatarBg: "#ede9fe",
    authorAvatarColor: "#7c3aed",
    image: "/images/project_mindmate.jpg",
    views: "980",
    likes: "64",
    slug: "mindmate-wellness-ai",
  },
  {
    id: "greensteps",
    category: "SUSTAINABILITY",
    categoryColor: "#16a34a",
    title: "GreenSteps – Carbon Tracker",
    desc: "Track your carbon footprint and get personalized recommendations.",
    author: "Priya M.",
    authorTime: "1 month ago",
    authorAvatar: "PM",
    authorAvatarBg: "#dcfce7",
    authorAvatarColor: "#16a34a",
    image: "/images/project_greensteps.jpg",
    views: "1.4k",
    likes: "92",
    slug: "greensteps-carbon-tracker",
  },
];

const FAQ_ITEMS = [
  {
    q: "Who are these workshops designed for?",
    a: "Our workshops are crafted for students, self-taught creators, working professionals, and career switchers. Whether you want to prototype apps without a traditional CS background or elevate your portfolio with real-world projects, every workshop is hands-on and beginner-accessible.",
  },
  {
    q: "What tools or prerequisites do I need to bring?",
    a: "All you need is a laptop and curiosity to build. Before the workshop, we send an onboarding guide with free software setup instructions (Cursor, Next.js, Figma, or OpenAI accounts). No prior complex setup is required.",
  },
  {
    q: "What is the difference between online and offline attendance?",
    a: "Offline attendees join us at our physical hub with collaborative desks, direct mentor feedback, and networking sessions. Online attendees join via high-definition interactive stream with real-time TA support, live breakout rooms, and recorded access.",
  },
  {
    q: "How will I receive the schedule and confirmed dates?",
    a: "Once you reserve your spot, our team confirms your registration and notifies you via WhatsApp and email as soon as the batch schedule, prep material, and venue/meeting links are finalized.",
  },
  {
    q: "Will I receive verifiable proof upon completing a workshop?",
    a: "Yes! Unlike generic certificates of completion, every participant builds and ships a tangible project. This project is directly published as a verified, inspectable proof on your Build The Proof profile that recruiters, clients, and collaborators can verify.",
  },
  {
    q: "Can companies really find and contact me through the platform?",
    a: "Yes. Hiring partners actively browse our Proof Directory to find developers and designers based on verifiable work rather than resume claims. Your profile includes contact links, live demos, and verified credentials.",
  },
];

export function HomePage() {
  const [selectedWorkshop, setSelectedWorkshop] = useState<Workshop | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [regSuccess, setRegSuccess] = useState(false);
  const [regData, setRegData] = useState({
    name: "",
    email: "",
    phone: "",
    mode: "Online",
    background: "Student",
  });

  function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRegSuccess(true);
  }

  function closeRegisterModal() {
    setSelectedWorkshop(null);
    setRegSuccess(false);
    setRegData({ name: "", email: "", phone: "", mode: "Online", background: "Student" });
  }

  return (
    <main id="main-content">
      {/* 1. HERO SECTION */}
      <section className="hero">
        <div className="container">
          <div className="hero-grid">
            {/* Hero Left Content */}
            <div className="hero-content">
              <div>
                <a href="#workshops" className="eyebrow-pill">
                  <span style={{ fontSize: 14 }}>🚀</span>
                  <span>Practical Workshops. Verifiable Skills. Real Opportunities.</span>
                  <ArrowRight size={13} />
                </a>
              </div>

              <h1 className="display">
                Your work should speak{" "}
                <span className="highlight-louder">louder</span> than a resume.
              </h1>

              <p className="lede">
                Join hands-on workshops, build real projects, and create verifiable proof of your
                skills. Get discovered by companies, recruiters, and a global community.
              </p>

              <div className="actions" style={{ marginTop: 28 }}>
                <a href="#workshops" className="btn">
                  Explore Workshops <ArrowRight size={16} />
                </a>
                <Link href="/proofs" className="btn btn-secondary">
                  <Search size={16} /> Browse Proof Gallery
                </Link>
              </div>

              {/* Social proof avatar stack */}
              <div className="social-proof-row">
                <div className="avatar-stack">
                  <span
                    className="avatar-stack-item"
                    style={{ background: "#4285f4" }}
                    title="Alex M."
                  >
                    AM
                  </span>
                  <span
                    className="avatar-stack-item"
                    style={{ background: "#ea4335" }}
                    title="Sarah K."
                  >
                    SK
                  </span>
                  <span
                    className="avatar-stack-item"
                    style={{ background: "#34a853" }}
                    title="Priya M."
                  >
                    PM
                  </span>
                  <span
                    className="avatar-stack-item"
                    style={{ background: "#8430ce" }}
                    title="David L."
                  >
                    DL
                  </span>
                  <span className="avatar-stack-more">+</span>
                </div>
                <div className="social-proof-text">
                  Trusted by <strong>10,000+</strong> builders worldwide
                </div>
              </div>
            </div>

            {/* Hero Right Visual Collage */}
            <div className="hero-collage">
              {/* Dot matrix background accent */}
              <div className="dot-pattern" style={{ top: -20, left: -20 }} />
              <div className="dot-pattern" style={{ bottom: -20, right: -20 }} />

              {/* Handwritten Note Top Left */}
              <div
                className="handwritten"
                style={{
                  position: "absolute",
                  top: -24,
                  left: -14,
                  zIndex: 12,
                  textAlign: "left",
                  transform: "rotate(-6deg)",
                }}
              >
                <div>Build</div>
                <div>Create</div>
                <div>Share</div>
                <div style={{ fontWeight: 800 }}>Get Hired</div>
              </div>

              {/* Handwritten Note Top Right */}
              <div
                className="handwritten"
                style={{
                  position: "absolute",
                  top: -30,
                  right: -10,
                  zIndex: 12,
                  transform: "rotate(4deg)",
                  fontSize: 18,
                }}
              >
                From learning to opportunities ↗
              </div>

              {/* Main Photo Container */}
              <div className="hero-photo-box">
                <img
                  src="/images/hero_student.jpg"
                  alt="Student building project on laptop in workshop"
                  className="hero-photo-img"
                />
              </div>

              {/* Floating Card: AI Study Companion */}
              <div className="floating-project-card">
                <div className="floating-project-top">My Project</div>
                <div className="floating-project-title">AI Study Companion</div>
                <img
                  src="/images/project_meditrack.jpg"
                  alt="AI Study Companion preview"
                  className="floating-project-img"
                />
                <div className="floating-project-badges">
                  <span
                    style={{
                      background: "#e8f0fe",
                      color: "#1a73e8",
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: 4,
                    }}
                  >
                    ● Live Project
                  </span>
                  <span
                    style={{
                      background: "#e6f4ea",
                      color: "#16a34a",
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: 4,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 2,
                    }}
                  >
                    <Check size={10} strokeWidth={3} /> Verified
                  </span>
                </div>
                <div className="floating-project-stats">
                  <span>👁 2.4k</span>
                  <span>♡ 320</span>
                </div>
              </div>

              {/* Floating Card: Real Projects / Skills */}
              <div className="floating-skills-card">
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: "#e6f4ea",
                    color: "#16a34a",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <Check size={14} strokeWidth={3} />
                </div>
                <ul>
                  <li>Real Projects</li>
                  <li>Real Skills</li>
                  <li>Real Opportunities</li>
                </ul>
              </div>

              {/* Floating Pill: Skills turn into opportunities */}
              <div className="floating-pill">
                <span style={{ fontSize: 14 }}>💡</span>
                <span>Skills turn into opportunities</span>
                <ArrowUpRight size={14} style={{ color: "#1a73e8" }} />
              </div>
            </div>
          </div>

          {/* Company Trust Bar */}
          <div className="trust-bar">
            <div className="trust-bar-label">Hired by top companies</div>
            <div className="trust-bar-logos">
              {/* Google */}
              <div className="trust-logo-item">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.14-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    fill="#EA4335"
                  />
                </svg>
                <span>Google</span>
              </div>

              {/* Microsoft */}
              <div className="trust-logo-item">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                  <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
                  <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
                  <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
                </svg>
                <span>Microsoft</span>
              </div>

              {/* Notion */}
              <div className="trust-logo-item">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.047-.327L17.807 1.78c-.42-.326-.98-.746-2.195-.653L3.106 2.06c-.373.047-.466.327-.326.56zm.746 3.454v13.627c0 .84.42 1.167 1.353 1.12l14.288-.84c.933-.047 1.12-.513 1.12-1.306V6.728c0-.793-.327-1.12-1.073-1.073l-14.614.887c-.747.047-1.074.42-1.074 1.12zm13.914.84l.094 11.76-1.82.094-.093-3.64-4.853 4.293-1.633.093v-11.76l1.82-.093.094 3.78 4.76-4.433 1.633-.094z" />
                </svg>
                <span>Notion</span>
              </div>

              {/* Spotify */}
              <div className="trust-logo-item">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#1DB954">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.498 17.306c-.216.353-.674.464-1.027.248-2.812-1.718-6.35-2.107-10.518-1.155-.403.092-.806-.157-.898-.56-.092-.403.157-.806.56-.898 4.567-1.042 8.47-.6 11.635 1.338.353.216.464.674.248 1.027zm1.467-3.262c-.272.441-.853.58-1.294.308-3.218-1.977-8.125-2.55-11.93-1.394-.497.15-1.024-.136-1.174-.633-.15-.497.136-1.024.633-1.174 4.35-1.32 9.77-.68 13.457 1.599.441.272.58.853.308 1.294zm.126-3.41c-3.859-2.292-10.23-2.503-13.92-1.383-.591.179-1.218-.163-1.397-.754-.179-.591.163-1.218.754-1.397 4.241-1.288 11.282-1.04 15.719 1.593.531.315.706 1.002.391 1.533-.315.531-1.002.706-1.547.408z" />
                </svg>
                <span>Spotify</span>
              </div>

              {/* Airbnb */}
              <div className="trust-logo-item">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#FF5A5F">
                  <path d="M12 0c-4.475 0-8.1 3.625-8.1 8.1 0 4.14 3.038 8.775 8.1 14.85 5.062-6.075 8.1-10.71 8.1-14.85C20.1 3.625 16.475 0 12 0zm0 11.4a3.3 3.3 0 1 1 0-6.6 3.3 3.3 0 0 1 0 6.6z" />
                </svg>
                <span>Airbnb</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. STATS & METRICS BAR */}
      <section className="metrics-section">
        <div className="container">
          <div className="metrics-card-bar">
            {/* Stat 1 */}
            <div className="metric-col">
              <div className="metric-icon-box">
                <Users size={22} strokeWidth={2.2} />
              </div>
              <div className="metric-number">1,200+</div>
              <div className="metric-label">Projects published</div>
            </div>

            {/* Stat 2 */}
            <div className="metric-col">
              <div className="metric-icon-box">
                <GraduationCap size={22} strokeWidth={2.2} />
              </div>
              <div className="metric-number">3</div>
              <div className="metric-label">Hands-on workshops monthly</div>
            </div>

            {/* Stat 3 */}
            <div className="metric-col">
              <div className="metric-icon-box">
                <ShieldCheck size={22} strokeWidth={2.2} />
              </div>
              <div className="metric-number">100%</div>
              <div className="metric-label">Verifiable proof of skills</div>
            </div>

            {/* Stat 4 */}
            <div className="metric-col">
              <div className="metric-icon-box">
                <Briefcase size={22} strokeWidth={2.2} />
              </div>
              <div className="metric-number">45+</div>
              <div className="metric-label">Hiring partners</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FEATURED WORKSHOPS */}
      <section id="workshops" className="page-section surface-section">
        <div className="container">
          <div className="section-head" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="eyebrow">
                <Calendar size={13} /> FEATURED WORKSHOPS
              </div>
              <h2>Learn by building. Turn ideas into proof.</h2>
              <p className="subtle" style={{ maxWidth: 620, margin: "6px 0 0" }}>
                Join live, interactive workshops led by industry experts. Build practical projects,
                get personalized feedback, and walk away with portfolio-ready work.
              </p>
            </div>
            <a
              href="#workshops"
              style={{
                color: "#1a73e8",
                fontWeight: 700,
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              View all workshops <ArrowRight size={15} />
            </a>
          </div>

          <div className="grid grid-3" style={{ gap: 24, marginTop: 28 }}>
            {FEATURED_WORKSHOPS.map((workshop) => (
              <article key={workshop.id} className="workshop-card">
                <div className="workshop-img-wrap">
                  <img
                    src={workshop.image}
                    alt={workshop.title}
                    className="workshop-img"
                  />
                  <div className="workshop-img-badges">
                    <span className="workshop-img-badge">
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: "#ef4444",
                          display: "inline-block",
                        }}
                      />
                      {workshop.badge}
                    </span>
                    <span className="workshop-img-badge">{workshop.dateBadge}</span>
                  </div>
                </div>

                <div className="workshop-body">
                  <h3 className="workshop-title">{workshop.title}</h3>
                  <p className="workshop-desc">{workshop.desc}</p>

                  <div className="tech-pills">
                    {workshop.tools.map((tool) => (
                      <span key={tool} className="tech-pill">
                        {tool}
                      </span>
                    ))}
                  </div>

                  <div className="workshop-card-footer">
                    <div className="workshop-joined-info">
                      <div className="avatar-stack">
                        {workshop.avatars.map((bg, idx) => (
                          <span
                            key={idx}
                            className="avatar-stack-item"
                            style={{
                              background: bg,
                              width: 26,
                              height: 26,
                              fontSize: 10,
                            }}
                          >
                            {idx === 0 ? "A" : idx === 1 ? "B" : idx === 2 ? "C" : "D"}
                          </span>
                        ))}
                      </div>
                      <span>{workshop.joinedCount}</span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setSelectedWorkshop(workshop)}
                    >
                      Reserve your spot <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. WHY BUILD THE PROOF (VALUE PROPOSITION) */}
      <section className="page-section">
        <div className="container">
          <div style={{ position: "relative", marginBottom: 36 }}>
            <div className="eyebrow">
              <Sparkles size={13} /> WHY BUILD THE PROOF
            </div>
            <h2 style={{ fontSize: "clamp(28px, 3.8vw, 42px)", marginTop: 8, maxWidth: 660 }}>
              More than workshops. A launchpad for your future.
            </h2>
            {/* Handwritten annotation with curved arrow */}
            <div
              className="handwritten"
              style={{
                position: "absolute",
                top: 0,
                right: 40,
                fontSize: 20,
                transform: "rotate(3deg)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <span>Skills today.</span>
              <span>Opportunities tomorrow. ↘</span>
            </div>
          </div>

          <div className="grid grid-4" style={{ gap: 20 }}>
            {/* Card 1 */}
            <div className="value-card">
              <div className="value-icon-box">
                <Zap size={22} strokeWidth={2.4} />
              </div>
              <h3>Real Project Output</h3>
              <p>
                Leave every workshop with a completed, portfolio-ready project — not just a
                certificate of attendance.
              </p>
            </div>

            {/* Card 2 */}
            <div className="value-card">
              <div className="value-icon-box">
                <ShieldCheck size={22} strokeWidth={2.4} />
              </div>
              <h3>Inspectable Proof</h3>
              <p>
                Your work is published, verifiable, and shareable with cryptographic proof of
                authorship and live links.
              </p>
            </div>

            {/* Card 3 */}
            <div className="value-card">
              <div className="value-icon-box">
                <Users size={22} strokeWidth={2.4} />
              </div>
              <h3>Mentored Practice</h3>
              <p>
                Get direct feedback from industry experts and learn what great, production-grade
                work looks like.
              </p>
            </div>

            {/* Card 4 */}
            <div className="value-card">
              <div className="value-icon-box">
                <Rocket size={22} strokeWidth={2.4} />
              </div>
              <h3>Faster Opportunities</h3>
              <p>
                Stand out to recruiters and partner companies actively looking for verified, proven
                talent.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. THE 3-STEP PROOF ENGINE */}
      <section className="page-section surface-section">
        <div className="container">
          <div style={{ position: "relative" }}>
            <div className="eyebrow">
              <Layers size={13} /> HOW IT WORKS
            </div>
            <h2 style={{ fontSize: "clamp(28px, 3.8vw, 42px)", marginTop: 8 }}>
              The 3-step proof engine
            </h2>
            <p className="subtle" style={{ maxWidth: 620, margin: "6px 0 0" }}>
              From learning a new skill to being discovered by top companies — it&apos;s that simple.
            </p>

            {/* Handwritten note */}
            <div
              className="handwritten"
              style={{
                position: "absolute",
                top: 8,
                right: 20,
                fontSize: 20,
                transform: "rotate(-4deg)",
              }}
            >
              Real skills. Real opportunities. ↗
            </div>
          </div>

          <div className="step-engine-grid">
            {/* Step 1 */}
            <div className="step-engine-card">
              <div className="step-engine-header">
                <span className="step-number-badge">1</span>
                <span style={{ color: "#1a73e8" }}>
                  <BookOpen size={20} />
                </span>
              </div>
              <h3>Join a Workshop</h3>
              <p>
                Register for an upcoming workshop. Get hands-on with real tools, guided step-by-step
                by industry experts.
              </p>
            </div>

            {/* Arrow 1 */}
            <div className="step-arrow-connector">
              <ArrowRight size={26} strokeWidth={2.2} />
            </div>

            {/* Step 2 */}
            <div className="step-engine-card">
              <div className="step-engine-header">
                <span className="step-number-badge">2</span>
                <span style={{ color: "#1a73e8" }}>
                  <FolderGit2 size={20} />
                </span>
              </div>
              <h3>Build & Publish</h3>
              <p>
                Complete a real project and publish it to your profile with verifiable proof of
                authorship and live demo.
              </p>
            </div>

            {/* Arrow 2 */}
            <div className="step-arrow-connector">
              <ArrowRight size={26} strokeWidth={2.2} />
            </div>

            {/* Step 3 */}
            <div className="step-engine-card">
              <div className="step-engine-header">
                <span className="step-number-badge">3</span>
                <span style={{ color: "#1a73e8" }}>
                  <Trophy size={20} />
                </span>
              </div>
              <h3>Get Discovered</h3>
              <p>
                Share your work, earn credibility, and get noticed by recruiters and hiring
                companies looking for proven output.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FEATURED PROJECTS / PROOF GALLERY */}
      <section className="page-section">
        <div className="container">
          <div className="section-head" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="eyebrow">
                <FileCheck2 size={13} /> FEATURED PROJECTS
              </div>
              <h2>Work worth inspecting.</h2>
              <p className="subtle" style={{ maxWidth: 600, margin: "6px 0 0" }}>
                Explore real projects built by our community members.
              </p>
            </div>
            <Link
              href="/proofs"
              style={{
                color: "#1a73e8",
                fontWeight: 700,
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              Browse all proof <ArrowRight size={15} />
            </Link>
          </div>

          <div className="grid grid-3" style={{ gap: 24, marginTop: 28 }}>
            {FEATURED_PROJECTS.map((project) => (
              <article key={project.id} className="project-card">
                <div className="project-card-body">
                  <div className="project-category" style={{ color: project.categoryColor }}>
                    {project.category}
                  </div>
                  <h3 className="project-card-title">{project.title}</h3>
                  <p className="project-card-desc">{project.desc}</p>

                  <div className="project-card-author">
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: project.authorAvatarBg,
                        color: project.authorAvatarColor,
                        display: "grid",
                        placeItems: "center",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {project.authorAvatar}
                    </span>
                    <span>
                      by <strong>{project.author}</strong> · {project.authorTime}
                    </span>
                  </div>

                  <div className="project-card-preview">
                    <img src={project.image} alt={project.title} />
                    <span className="verified-pill-overlay">
                      <Check size={12} strokeWidth={3} /> Verified
                    </span>
                  </div>

                  <div className="project-card-stats">
                    <span>
                      <Eye size={13} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                      {project.views}
                    </span>
                    <span>
                      <Heart size={13} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                      {project.likes}
                    </span>
                    <Link
                      href="/proofs"
                      style={{
                        marginLeft: "auto",
                        color: "#1a73e8",
                        fontWeight: 650,
                        fontSize: 12,
                      }}
                    >
                      View Details →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 7. FREQUENTLY ASKED QUESTIONS (2-COLUMN ACCORDION) */}
      <section id="faq" className="page-section surface-section">
        <div className="container">
          <div className="section-head" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="eyebrow">
                <HelpCircle size={13} /> FREQUENTLY ASKED QUESTIONS
              </div>
              <h2>Got questions? We have answers.</h2>
              <p className="subtle" style={{ maxWidth: 600, margin: "6px 0 0" }}>
                Everything you need to know about workshops, projects, and getting started.
              </p>
            </div>
            <a
              href="#faq"
              style={{
                color: "#1a73e8",
                fontWeight: 700,
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              See all FAQs <ArrowRight size={15} />
            </a>
          </div>

          <div className="faq-grid">
            {/* Left Column (0, 2, 4) */}
            <div style={{ display: "grid", gap: 14 }}>
              {[FAQ_ITEMS[0], FAQ_ITEMS[2], FAQ_ITEMS[4]].map((faq, idx) => {
                const globalIndex = idx * 2;
                const isOpen = openFaq === globalIndex;
                return (
                  <div key={faq.q} className="accordion-item">
                    <button
                      type="button"
                      className="accordion-trigger"
                      onClick={() => setOpenFaq(isOpen ? null : globalIndex)}
                      aria-expanded={isOpen}
                    >
                      <span>{faq.q}</span>
                      {isOpen ? (
                        <ChevronUp size={18} style={{ color: "#1a73e8", flexShrink: 0 }} />
                      ) : (
                        <ChevronDown
                          size={18}
                          style={{ color: "var(--text-secondary)", flexShrink: 0 }}
                        />
                      )}
                    </button>
                    {isOpen && (
                      <div className="accordion-content">
                        <p style={{ margin: 0 }}>{faq.a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Column (1, 3, 5) */}
            <div style={{ display: "grid", gap: 14 }}>
              {[FAQ_ITEMS[1], FAQ_ITEMS[3], FAQ_ITEMS[5]].map((faq, idx) => {
                const globalIndex = idx * 2 + 1;
                const isOpen = openFaq === globalIndex;
                return (
                  <div key={faq.q} className="accordion-item">
                    <button
                      type="button"
                      className="accordion-trigger"
                      onClick={() => setOpenFaq(isOpen ? null : globalIndex)}
                      aria-expanded={isOpen}
                    >
                      <span>{faq.q}</span>
                      {isOpen ? (
                        <ChevronUp size={18} style={{ color: "#1a73e8", flexShrink: 0 }} />
                      ) : (
                        <ChevronDown
                          size={18}
                          style={{ color: "var(--text-secondary)", flexShrink: 0 }}
                        />
                      )}
                    </button>
                    {isOpen && (
                      <div className="accordion-content">
                        <p style={{ margin: 0 }}>{faq.a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 8. ROYAL BLUE CTA BANNER */}
      <section className="page-section">
        <div className="container">
          <div className="cta-banner-box">
            {/* Handwritten note on banner */}
            <div
              className="handwritten"
              style={{
                position: "absolute",
                top: 18,
                right: 36,
                color: "#d2e3fc",
                fontSize: 22,
                transform: "rotate(4deg)",
              }}
            >
              Ideas. Skills. Proof. Opportunities. ↗
            </div>

            <div className="cta-banner-content">
              <div className="cta-banner-eyebrow">BUILD A BRIGHTER TOMORROW</div>
              <h2 className="cta-banner-title">Ready to make your work verifiable?</h2>
              <p className="cta-banner-sub">
                Join thousands of learners building real projects and getting discovered.
              </p>
            </div>

            <div className="cta-banner-actions">
              <Link href="/signup" className="btn-white-solid">
                Get started for free <ArrowRight size={16} />
              </Link>
              <a href="#workshops" className="btn-white-outline">
                Browse workshops
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 9. INTERACTIVE WORKSHOP REGISTRATION MODAL */}
      {selectedWorkshop && (
        <div className="modal-overlay" onClick={closeRegisterModal}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="icon-button"
              style={{ position: "absolute", right: 20, top: 20 }}
              onClick={closeRegisterModal}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>

            {!regSuccess ? (
              <div>
                <div className="eyebrow" style={{ color: "#1a73e8" }}>
                  WORKSHOP RESERVATION
                </div>
                <h2 style={{ fontSize: 24, margin: "8px 0 4px" }}>
                  Reserve your spot in {selectedWorkshop.title}
                </h2>
                <p className="subtle" style={{ fontSize: 14, marginBottom: 20 }}>
                  {selectedWorkshop.desc}
                </p>

                <form onSubmit={handleRegisterSubmit} className="form-grid">
                  <div className="field field-full">
                    <label htmlFor="modal-workshop-select">Selected Workshop</label>
                    <select
                      id="modal-workshop-select"
                      className="select"
                      style={{ width: "100%" }}
                      value={selectedWorkshop.id}
                      onChange={(e) => {
                        const found = FEATURED_WORKSHOPS.find((w) => w.id === e.target.value);
                        if (found) setSelectedWorkshop(found);
                      }}
                    >
                      {FEATURED_WORKSHOPS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.title} ({w.dateBadge})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="modal-reg-name">Full Name *</label>
                    <input
                      id="modal-reg-name"
                      className="input"
                      required
                      placeholder="Jane Doe"
                      value={regData.name}
                      onChange={(e) => setRegData({ ...regData, name: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="modal-reg-email">Email Address *</label>
                    <input
                      id="modal-reg-email"
                      type="email"
                      className="input"
                      required
                      placeholder="jane@example.com"
                      value={regData.email}
                      onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="modal-reg-phone">WhatsApp / Phone *</label>
                    <input
                      id="modal-reg-phone"
                      className="input"
                      required
                      placeholder="+1 (555) 019-2834"
                      value={regData.phone}
                      onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="modal-reg-mode">Attendance Mode</label>
                    <select
                      id="modal-reg-mode"
                      className="select"
                      style={{ width: "100%" }}
                      value={regData.mode}
                      onChange={(e) => setRegData({ ...regData, mode: e.target.value })}
                    >
                      <option value="Online">Online (Live Interactive)</option>
                      <option value="Offline">Offline (Studio / In-Person)</option>
                    </select>
                  </div>

                  <div className="field field-full">
                    <label htmlFor="modal-reg-bg">Current Role / Background</label>
                    <select
                      id="modal-reg-bg"
                      className="select"
                      style={{ width: "100%" }}
                      value={regData.background}
                      onChange={(e) => setRegData({ ...regData, background: e.target.value })}
                    >
                      <option value="Student">Student / Recent Graduate</option>
                      <option value="Professional">Working Professional</option>
                      <option value="Freelancer">Freelancer / Creator</option>
                      <option value="Jobseeker">Actively Seeking Opportunities</option>
                    </select>
                  </div>

                  <div className="field-full actions" style={{ marginTop: 14 }}>
                    <button type="submit" className="btn" style={{ width: "100%" }}>
                      <Check size={18} /> Confirm Workshop Reservation
                    </button>
                    <p
                      className="tiny subtle"
                      style={{ textAlign: "center", width: "100%", margin: "8px 0 0" }}
                    >
                      No upfront payment required. We will send you calendar invites & syllabus.
                    </p>
                  </div>
                </form>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: "50%",
                    background: "#e6f4ea",
                    color: "#16a34a",
                    display: "grid",
                    placeItems: "center",
                    margin: "0 auto 18px",
                  }}
                >
                  <CheckCircle2 size={36} />
                </div>
                <h2 style={{ fontSize: 24, marginBottom: 8 }}>Spot Reserved!</h2>
                <p className="subtle" style={{ maxWidth: 400, margin: "0 auto 20px" }}>
                  Thank you, <strong>{regData.name}</strong>. Your reservation for{" "}
                  <strong>{selectedWorkshop.title}</strong> has been received.
                </p>
                <div
                  style={{
                    background: "var(--surface)",
                    padding: 16,
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    maxWidth: 380,
                    margin: "0 auto 24px",
                    fontSize: 13,
                    color: "var(--text-secondary)",
                  }}
                >
                  We have queued workshop instructions, starter repositories, and confirmed access
                  links to <strong>{regData.email}</strong>.
                </div>
                <button type="button" className="btn" onClick={closeRegisterModal}>
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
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

export function AudienceLandingPage({ audience }: { audience: "companies" }) {
  const content = {
    companies: { eyebrow: "For companies", title: "Discover people through work you can inspect.", text: "Search by skill, profile, and published, verified evidence — not just resumes.", icon: BriefcaseBusiness, cta: "Open company workspace", href: roleAppHref("company") },
  }[audience];
  const Icon = content.icon;
  return <main id="main-content"><PageHero eyebrow={content.eyebrow} title={content.title} text={content.text}><div className="actions" style={{ marginTop: 25 }}><Link className="btn btn-accent" href={content.href}>{content.cta}</Link><Link className="btn btn-secondary" href="/contact">Talk to the team</Link></div></PageHero><section className="page-section"><div className="container grid grid-3"><Feature icon={Icon} title="Real evidence" text="Every candidate profile links to proofs that are published and inspectable."/><Feature icon={BarChart3} title="Skill-based search" text="Filter people by the skills and categories their published work actually demonstrates."/><Feature icon={ShieldCheck} title="Trusted proof" text="Proofs go live the moment a builder publishes them, and stay accountable to an admin."/></div></section></main>;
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
function Feature({ icon: Icon, title, text }: { icon: typeof FileText; title: string; text: string }) { return <div className="card card-pad"><span className="icon-box"><Icon size={19}/></span><h3 style={{ fontSize: 20, marginTop: 18 }}>{title}</h3><p className="subtle" style={{ marginBottom: 0 }}>{text}</p></div>; }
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
