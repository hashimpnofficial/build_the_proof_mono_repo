"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Instagram,
  Linkedin,
  Menu,
  Search,
  Twitter,
  X,
  Youtube,
} from "lucide-react";

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <header className="public-header" style={{ background: "rgba(255, 255, 255, 0.95)", borderBottom: "1px solid #e5e7eb" }}>
      <div className="container public-nav" style={{ gap: 20 }}>
        {/* Logo matching photo */}
        <Link href="/" className="brand" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.05, textDecoration: "none" }}>
          <span style={{ fontSize: 17, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>Build</span>
          <span style={{ fontSize: 17, fontWeight: 900, color: "#111827", letterSpacing: "-0.03em" }}>The Proof</span>
        </Link>

        {/* Center Navigation Links */}
        <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main navigation" style={{ gap: 24, marginInline: "auto" }}>
          <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/proofs" onClick={() => setOpen(false)}>
            Explore
          </Link>
          <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/#programs" onClick={() => setOpen(false)}>
            Programs
          </Link>
          <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/companies" onClick={() => setOpen(false)}>
            For Companies
          </Link>
        </nav>

        {/* Search Pill Input */}
        <div className="header-search-wrap">
          <Search className="header-search-icon" size={16} />
          <input
            type="text"
            className="header-search-input"
            placeholder="Search proofs, skills, projects or people..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search proofs, skills, projects or people"
          />
        </div>

        {/* Right CTAs */}
        <div className="actions" style={{ gap: 14 }}>
          <Link className="btn-blue-pill text-xs px-4 py-2 font-medium" href="/user/proofs/new">
            Create Proof
          </Link>
          <Link href="/login" style={{ fontSize: 14, fontWeight: 600, color: "#111827", padding: "8px 10px", textDecoration: "none" }}>
            Sign In
          </Link>
          <button
            type="button"
            className="mobile-toggle"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer" style={{ background: "#ffffff", borderTop: "1px solid #e5e7eb", color: "#111827", padding: "48px 0 36px" }}>
      <div className="container" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
        {/* Left Brand */}
        <div style={{ maxWidth: 360 }}>
          <div style={{ lineHeight: 1.05, fontWeight: 900, marginBottom: 8 }}>
            <div style={{ fontSize: 18, color: "#111827", letterSpacing: "-0.03em" }}>Build</div>
            <div style={{ fontSize: 18, color: "#111827", letterSpacing: "-0.03em" }}>The Proof</div>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>
            Your Degree Opens the Door. Your Proof Creates the Opportunity.
          </p>
        </div>

        {/* Center Links */}
        <div style={{ display: "flex", alignItems: "center", gap: 28, flexWrap: "wrap" }}>
          <Link href="/proofs" style={{ fontSize: 14, fontWeight: 600, color: "#374151", textDecoration: "none" }}>Explore</Link>
          <Link href="/#programs" style={{ fontSize: 14, fontWeight: 600, color: "#374151", textDecoration: "none" }}>Programs</Link>
          <Link href="/companies" style={{ fontSize: 14, fontWeight: 600, color: "#374151", textDecoration: "none" }}>For Companies</Link>
          <Link href="/how-it-works" style={{ fontSize: 14, fontWeight: 600, color: "#374151", textDecoration: "none" }}>About</Link>
          <Link href="/contact" style={{ fontSize: 14, fontWeight: 600, color: "#374151", textDecoration: "none" }}>Contact</Link>
        </div>

        {/* Right Socials & Copyright */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <a href="https://linkedin.com" target="_blank" rel="noreferrer" style={{ color: "#111827" }} aria-label="LinkedIn">
              <Linkedin size={18} />
            </a>
            <a href="https://instagram.com" target="_blank" rel="noreferrer" style={{ color: "#111827" }} aria-label="Instagram">
              <Instagram size={18} />
            </a>
            <a href="https://youtube.com" target="_blank" rel="noreferrer" style={{ color: "#111827" }} aria-label="YouTube">
              <Youtube size={18} />
            </a>
            <a href="https://twitter.com" target="_blank" rel="noreferrer" style={{ color: "#111827" }} aria-label="X">
              <Twitter size={18} />
            </a>
          </div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>
            © 2026 Build The Proof
          </div>
        </div>
      </div>
    </footer>
  );
}
