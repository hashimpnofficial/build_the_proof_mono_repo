"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  const pathname = usePathname();
  const isCompanyPage = pathname === "/companies";

  return (
    <header className="public-header" style={{ background: "rgba(255, 255, 255, 0.96)", borderBottom: "1px solid #e5e7eb", position: "sticky", top: 0, zIndex: 100 }}>
      <div className="container public-nav" style={{ gap: 20 }}>
        {/* Official Brand Logo */}
        <Link href="/" className="brand" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
          <Image
            src="/images/logo.png"
            alt="Build The Proof"
            width={180}
            height={42}
            style={{ height: 42, width: "auto", objectFit: "contain" }}
            priority
          />
        </Link>

        {/* Center Navigation Links */}
        <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main navigation" style={{ gap: 28, marginInline: "auto" }}>
          {isCompanyPage ? (
            <>
              <Link
                className="nav-link"
                style={{
                  fontWeight: 700,
                  color: "#0066FF",
                  borderBottom: "2px solid #0066FF",
                  paddingBottom: 4,
                }}
                href="/companies"
                onClick={() => setOpen(false)}
              >
                For Companies
              </Link>
              <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/#programs" onClick={() => setOpen(false)}>
                Programs
              </Link>
              <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/how-it-works" onClick={() => setOpen(false)}>
                About
              </Link>
            </>
          ) : (
            <>
              <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/proofs" onClick={() => setOpen(false)}>
                Explore
              </Link>
              <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/#programs" onClick={() => setOpen(false)}>
                Programs
              </Link>
              <Link className="nav-link" style={{ fontWeight: 600, color: "#374151" }} href="/companies" onClick={() => setOpen(false)}>
                For Companies
              </Link>
            </>
          )}
        </nav>

        {/* Right CTAs / Search */}
        {isCompanyPage ? (
          <div className="actions" style={{ gap: 16, alignItems: "center" }}>
            <button
              type="button"
              style={{
                background: "transparent",
                border: "none",
                color: "#4b5563",
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                padding: 8,
                borderRadius: "50%",
              }}
              aria-label="Search"
            >
              <Search size={18} />
            </button>
            <Link
              href="/login"
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "#111827",
                padding: "8px 10px",
                textDecoration: "none",
              }}
            >
              Sign In
            </Link>
            <Link className="btn-black-pill" href="http://localhost:5005/login" style={{ fontSize: 13, padding: "9px 20px" }}>
              Hire Talent →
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
        ) : (
          <>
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

            {/* General Right CTAs */}
            <div className="actions" style={{ gap: 14 }}>
              <Link className="btn-blue-pill text-xs px-4 py-2 font-medium" href="/login">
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
          </>
        )}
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
          <Link href="/" style={{ textDecoration: "none", display: "inline-block", marginBottom: 10 }}>
            <Image
              src="/images/logo.png"
              alt="Build The Proof"
              width={180}
              height={44}
              style={{ height: 44, width: "auto", objectFit: "contain" }}
            />
          </Link>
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
