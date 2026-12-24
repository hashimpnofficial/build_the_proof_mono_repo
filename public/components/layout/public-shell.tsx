"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Instagram,
  Linkedin,
  Menu,
  Search,
  Twitter,
  X,
  Youtube,
} from "lucide-react";
import { configuredSocials, type SocialNetwork } from "@/lib/site-config";
import { roleAppHref } from "@/lib/role-apps";

const SOCIAL_ICONS: Record<SocialNetwork, { Icon: typeof Linkedin; label: string }> = {
  linkedin: { Icon: Linkedin, label: "LinkedIn" },
  instagram: { Icon: Instagram, label: "Instagram" },
  youtube: { Icon: Youtube, label: "YouTube" },
  x: { Icon: Twitter, label: "X" },
};

/** Where a signed-in visitor's dashboard lives, from the readable `btp_role` hint cookie (null if signed out). */
function useDashboardHref(): string | null {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    try {
      const role = document.cookie.split("; ").find(c => c.startsWith("btp_role="))?.slice("btp_role=".length);
      setHref(role === "user" || role === "company" ? roleAppHref(role, "/dashboard") : null);
    } catch { setHref(null); }
  }, []);
  return href;
}

/** Sign-in and sign-up draw their own wash behind the header and footer. */
const isJoinPage = (pathname: string) => pathname === "/login" || pathname === "/signup";

export function PublicHeader() {
  const dashboardHref = useDashboardHref();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const join = isJoinPage(pathname);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      router.push(`/proofs?q=${encodeURIComponent(q)}`);
    } else {
      router.push("/proofs");
    }
    setOpen(false);
    setSearchOpen(false);
  };

  const navLinks = [
    { label: "Explore", href: "/proofs", active: pathname === "/proofs" || pathname.startsWith("/proofs/") },
    { label: "For Companies", href: "/companies", active: pathname === "/companies" },
    { label: "Find Companies", href: "/company-directory", active: pathname === "/company-directory" || pathname.startsWith("/companies/") },
    { label: "About", href: "/how-it-works", active: pathname === "/how-it-works" || pathname.startsWith("/how-it-works/") || pathname === "/about" || pathname.startsWith("/about/") },
    { label: "Contact", href: "/contact", active: pathname === "/contact" || pathname.startsWith("/contact/") },
  ];

  return (
    <header className={`public-header ${join ? "is-join" : ""}`} style={{ background: join ? "rgba(248, 250, 255, 0.72)" : "rgba(255, 255, 255, 0.96)", borderBottom: join ? "1px solid #dfe8fa" : "1px solid #e5e7eb", position: "sticky", top: 0, zIndex: 100 }}>
      <div className="container public-nav" style={{ gap: 20 }}>
        {/* Official Brand Logo */}
        <Link href="/" className="brand" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none", flexShrink: 0 }}>
          <Image
            src="/images/logo.png"
            alt="Build The Proof"
            width={180}
            height={48}
            className="brand-logo-img"
            style={{ width: "auto", height: 48, objectFit: "contain" }}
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
                color: link.active ? "#0066FF" : join ? "#0b0b45" : "#374151",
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
            {dashboardHref ? (
              <a className="btn-black-pill" href={dashboardHref} style={{ width: "100%", justifyContent: "center", textDecoration: "none" }}>
                Go to dashboard <ArrowRight size={14} />
              </a>
            ) : (
              <>
                <Link className="btn-black-pill" href="/login" onClick={() => setOpen(false)} style={{ width: "100%", justifyContent: "center", textDecoration: "none" }}>
                  Create Proof <ArrowRight size={14} />
                </Link>
                <Link href="/login" onClick={() => setOpen(false)} style={{ width: "100%", textAlign: "center", fontWeight: 600, padding: 8, color: "#111827", textDecoration: "none" }}>
                  Sign In
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Right Actions: Search Icon Button, Sign In, Create Proof Button */}
        <div className="actions header-actions" style={{ gap: 14, alignItems: "center", flexShrink: 0, marginLeft: "auto" }}>
          {/* Circular Search Trigger / Expandable Input */}
          {searchOpen ? (
            <form onSubmit={handleSearch} style={{ display: "flex", alignItems: "center", gap: 6, background: "#f9fafb", border: "1px solid #d1d5db", borderRadius: 9999, padding: "4px 12px" }}>
              <Search size={15} style={{ color: "#6b7280" }} />
              <input
                type="text"
                autoFocus
                placeholder="Search proofs, skills..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ border: "none", background: "transparent", outline: "none", fontSize: 13, width: 160 }}
              />
              <button type="button" onClick={() => setSearchOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", padding: 0 }}>
                <X size={14} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="desktop-only-action"
              aria-label="Search"
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                border: "1px solid #e5e7eb",
                background: "#ffffff",
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
                color: "#374151",
                transition: "all 0.15s ease",
              }}
            >
              <Search size={16} />
            </button>
          )}

          {dashboardHref ? (
            <a
              className="btn-black-pill"
              href={dashboardHref}
              style={{ fontSize: 13, padding: "8px 18px", gap: 6, textDecoration: "none", borderRadius: 9999, whiteSpace: "nowrap" }}
            >
              Go to dashboard <ArrowRight size={14} />
            </a>
          ) : (
            <>
            <Link
              href="/login"
              className="desktop-only-action"
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "#111827",
                padding: "6px 8px",
                textDecoration: "none",
              }}
            >
              Sign In
            </Link>

            <Link
              className="btn-black-pill"
              href="/signup"
              style={{
                fontSize: 13,
                padding: "8px 18px",
                gap: 6,
                textDecoration: "none",
                borderRadius: 9999,
                whiteSpace: "nowrap",
              }}
            >
              Create Your Proof <ArrowRight size={14} />
            </Link>
            </>
          )}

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
  const pathname = usePathname();
  const socials = configuredSocials();
  const join = isJoinPage(pathname);
  return (
    <footer className="site-footer" style={{ background: join ? "rgba(255, 255, 255, 0.62)" : "#ffffff", borderTop: join ? "1px solid #e1e9f9" : "1px solid #f1f5f9", padding: join ? "26px 0 24px" : "48px 0 36px", marginTop: "auto" }}>
      <div className="container" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 24 }}>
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
            Your Skills. Real Proof. A Brighter Future.
          </p>
        </div>

        {/* Center Links */}
        <div style={{ display: "flex", alignItems: "center", gap: 28, flexWrap: "wrap" }}>
          <Link href="/proofs" style={{ fontSize: 14, fontWeight: 600, color: pathname === "/proofs" ? "#0066FF" : "#374151", textDecoration: "none" }}>Explore</Link>
          <Link href="/companies" style={{ fontSize: 14, fontWeight: 600, color: pathname === "/companies" ? "#0066FF" : "#374151", textDecoration: "none" }}>For Companies</Link>
          <Link href="/company-directory" style={{ fontSize: 14, fontWeight: 600, color: pathname === "/company-directory" ? "#0066FF" : "#374151", textDecoration: "none" }}>Find Companies</Link>
          <Link href="/how-it-works" style={{ fontSize: 14, fontWeight: 600, color: (pathname === "/how-it-works" || pathname === "/about") ? "#0066FF" : "#374151", textDecoration: "none" }}>About</Link>
          <Link href="/contact" style={{ fontSize: 14, fontWeight: 600, color: pathname === "/contact" ? "#0066FF" : "#374151", textDecoration: "none" }}>Contact</Link>
        </div>

        {/* Right Socials & Copyright */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }} className="site-footer-end">
          {socials.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              {socials.map(({ network, url }) => {
                const { Icon, label } = SOCIAL_ICONS[network];
                return (
                  <a key={network} href={url} target="_blank" rel="noreferrer" style={{ color: "#111827" }} aria-label={label}>
                    <Icon size={18} />
                  </a>
                );
              })}
            </div>
          )}
          <div style={{ fontSize: 12, color: "#6b7280", textAlign: "right", lineHeight: 1.4 }}>
            <div>© 2026 Build The Proof</div>
            <div>All rights reserved.</div>
            <div style={{ marginTop: 6, display: "flex", gap: 12, justifyContent: "flex-end" }}>
              <Link href="/terms" style={{ color: "inherit", textDecoration: "underline" }}>Terms</Link>
              <Link href="/privacy" style={{ color: "inherit", textDecoration: "underline" }}>Privacy</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
