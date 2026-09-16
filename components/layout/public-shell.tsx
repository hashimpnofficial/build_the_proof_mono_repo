"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Disc as Discord,
  Instagram,
  Linkedin,
  Menu,
  Search,
  ShieldCheck,
  Twitter,
  X,
  Youtube,
} from "lucide-react";

const NAV_LINKS = [
  { label: "Workshops", href: "/#workshops" },
  { label: "Proof Gallery", href: "/proofs" },
  { label: "For Companies", href: "/companies" },
  { label: "Resources", href: "/how-it-works" },
  { label: "Pricing", href: "/#faq" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="public-header">
      <div className="container public-nav">
        <Link className="brand" href="/">
          <span className="brand-mark">
            <ShieldCheck size={20} strokeWidth={2.4} />
          </span>
          <span>Build The Proof</span>
        </Link>

        <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main navigation">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              className="nav-link"
              href={item.href}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="actions" style={{ gap: 12 }}>
          <Link
            href="/proofs"
            className="nav-search-btn"
            aria-label="Search proofs and workshops"
            title="Search"
          >
            <Search size={17} />
          </Link>

          <Link className="btn btn-secondary btn-sm" href="/login">
            Sign in
          </Link>

          <Link className="btn btn-sm" href="/signup">
            Get started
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
  const [subscribed, setSubscribed] = useState(false);
  const [email, setEmail] = useState("");

  function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (email) {
      setSubscribed(true);
      setEmail("");
    }
  }

  return (
    <footer className="public-footer">
      <div className="container">
        <div className="footer-5col-grid">
          {/* Column 1: Brand & Bio */}
          <div>
            <Link className="brand" href="/" style={{ color: "#ffffff", marginBottom: 16 }}>
              <span className="brand-mark">
                <ShieldCheck size={20} strokeWidth={2.4} />
              </span>
              <span>Build The Proof</span>
            </Link>
            <p style={{ color: "#9ca3af", fontSize: 13, lineHeight: 1.6, maxWidth: 280, margin: "14px 0 0" }}>
              The modern platform for hands-on learning, verifiable projects, and real opportunities.
            </p>
            <div className="footer-social-row">
              <a href="https://twitter.com" target="_blank" rel="noreferrer" className="footer-social-btn" aria-label="Twitter">
                <Twitter size={16} />
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noreferrer" className="footer-social-btn" aria-label="LinkedIn">
                <Linkedin size={16} />
              </a>
              <a href="https://youtube.com" target="_blank" rel="noreferrer" className="footer-social-btn" aria-label="YouTube">
                <Youtube size={16} />
              </a>
              <a href="https://discord.com" target="_blank" rel="noreferrer" className="footer-social-btn" aria-label="Discord">
                <Discord size={16} />
              </a>
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="footer-social-btn" aria-label="Instagram">
                <Instagram size={16} />
              </a>
            </div>
          </div>

          {/* Column 2: Product */}
          <div>
            <div className="footer-col-title">Product</div>
            <div className="footer-link-list">
              <Link href="/#workshops" className="footer-link-item">Workshops</Link>
              <Link href="/proofs" className="footer-link-item">Proof Gallery</Link>
              <Link href="/companies" className="footer-link-item">For Companies</Link>
              <Link href="/#faq" className="footer-link-item">Pricing</Link>
            </div>
          </div>

          {/* Column 3: Resources */}
          <div>
            <div className="footer-col-title">Resources</div>
            <div className="footer-link-list">
              <Link href="/how-it-works" className="footer-link-item">Blog</Link>
              <Link href="/how-it-works" className="footer-link-item">Guides</Link>
              <Link href="/proofs" className="footer-link-item">Community</Link>
              <Link href="/contact" className="footer-link-item">Help Center</Link>
            </div>
          </div>

          {/* Column 4: Company */}
          <div>
            <div className="footer-col-title">Company</div>
            <div className="footer-link-list">
              <Link href="/how-it-works" className="footer-link-item">About</Link>
              <Link href="/companies" className="footer-link-item">Careers</Link>
              <Link href="/contact" className="footer-link-item">Contact</Link>
            </div>
          </div>

          {/* Column 5: Stay in the loop */}
          <div>
            <div className="footer-col-title">Stay in the loop</div>
            <p style={{ color: "#9ca3af", fontSize: 13, margin: 0, lineHeight: 1.5 }}>
              Get the latest workshops and opportunities.
            </p>
            {subscribed ? (
              <p style={{ color: "#86efac", fontSize: 13, marginTop: 14, fontWeight: 600 }}>
                ✓ You&apos;re subscribed! Check your inbox soon.
              </p>
            ) : (
              <form onSubmit={handleSubscribe} className="newsletter-form">
                <input
                  type="email"
                  required
                  placeholder="Enter your email"
                  className="newsletter-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-label="Email for newsletter"
                />
                <button type="submit" className="newsletter-btn" aria-label="Subscribe">
                  <ArrowRight size={17} />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Footer Bottom Bar */}
        <div className="footer-bottom-row">
          <div>© 2024 Build The Proof. All rights reserved.</div>
          <div style={{ display: "flex", gap: 20 }}>
            <Link href="/how-it-works" style={{ color: "#9ca3af" }}>Privacy</Link>
            <Link href="/how-it-works" style={{ color: "#9ca3af" }}>Terms</Link>
            <Link href="/how-it-works" style={{ color: "#9ca3af" }}>Accessibility</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
