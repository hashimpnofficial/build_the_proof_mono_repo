"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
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
  const router = useRouter();

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      router.push(`/proofs?q=${encodeURIComponent(q)}`);
    } else {
      router.push("/proofs");
    }
    setOpen(false);
  };

  const navLinks = [
    { label: "Explore", href: "/proofs", active: pathname === "/proofs" || pathname.startsWith("/proofs/") },
    { label: "Programs", href: "/#programs", active: false },
    { label: "For Companies", href: "/companies", active: pathname === "/companies" || pathname.startsWith("/companies/") },
    { label: "About", href: "/how-it-works", active: pathname === "/how-it-works" || pathname.startsWith("/how-it-works/") },
  ];

  return (
    <header className="public-header" style={{ background: "rgba(255, 255, 255, 0.96)", borderBottom: "1px solid #e5e7eb", position: "sticky", top: 0, zIndex: 100 }}>
      <div className="container public-nav" style={{ gap: 16 }}>
        {/* Official Brand Logo */}
        <Link href="/" className="brand" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none", flexShrink: 0 }}>
          <Image
            src="/images/logo.png"
            alt="Build The Proof"
            width={180}
            height={42}
            className="brand-logo-img"
            style={{ height: 64, width: "auto", objectFit: "contain" }}
            priority
          />
        </Link>

        {/* Center Navigation Links (Desktop & Mobile Drawer) */}
        <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main navigation">
          {/* Mobile Drawer Search Form */}
          <form onSubmit={handleSearch} className="mobile-drawer-search">
            <Search className="header-search-icon" size={16} />
            <input
              type="text"
              className="header-search-input"
              placeholder="Search proofs, skills, projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search proofs, skills, projects or people"
            />
          </form>

          {navLinks.map((link) => (
            <Link
              key={link.label}
              className="nav-link"
              style={{
                fontWeight: link.active ? 700 : 600,
                color: link.active ? "#0066FF" : "#374151",
                borderBottom: link.active ? "2px solid #0066FF" : "2px solid transparent",
                paddingBottom: 4,
                transition: "color 0.2s, border-color 0.2s",
              }}
              href={link.href}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}

          <div className="mobile-only-drawer-actions">
            <Link className="btn-blue-pill" href="/login" onClick={() => setOpen(false)} style={{ width: "100%", justifyContent: "center" }}>
              Create Proof
            </Link>
            <Link href="/login" onClick={() => setOpen(false)} style={{ width: "100%", textAlign: "center", fontWeight: 600, padding: 8, color: "#111827", textDecoration: "none" }}>
              Sign In
            </Link>
          </div>
        </nav>

        {/* Universal Search Pill Input (Desktop Only) */}
        <form onSubmit={handleSearch} className="header-search-wrap desktop-only-search" style={{ margin: 0 }}>
          <Search className="header-search-icon" size={16} />
          <input
            type="text"
            className="header-search-input"
            placeholder="Search proofs, skills, projects or people..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search proofs, skills, projects or people"
          />
        </form>

        {/* Right CTAs */}
        <div className="actions header-actions" style={{ gap: 10, alignItems: "center", flexShrink: 0 }}>
          <Link className="btn-blue-pill header-create-btn text-xs px-4 py-2 font-medium" href="/login">
            Create Proof
          </Link>
          <Link
            href="/login"
            className="desktop-only-action"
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
