"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bell, ChevronDown, HelpCircle, LogOut, Menu, Search, ShieldCheck, X } from "lucide-react";
import { portalConfig } from "@/lib/navigation";
import { publicAppHref } from "@/lib/role-apps";
import { useAuthProfile } from "@/lib/data";
import { logout } from "@/lib/api/client";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";

export function PortalShell({ children }: { children: React.ReactNode }) {
  const config = portalConfig;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { profile } = useAuthProfile();
  const initials = profile?.initials || "H";
  const name = profile?.name || "Hashim PN";
  const headline = profile?.headline || "Proof Builder";

  async function handleSignOut() {
    await logout();
    window.location.assign(publicAppHref("/login"));
  }

  if (!profile) {
    return <main className="fullscreen-login">{children}</main>;
  }

  return (
    <div className="portal" style={{ "--portal-accent": config.accent } as React.CSSProperties}>
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label={`${config.label} navigation`}>
        {/* Brand Logo with 4-square icon */}
        <Link className="brand" href={`${config.base}/dashboard`}>
          <span className="brand-mark" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">
              {/* Top-Left Blue */}
              <rect x="2" y="2" width="13" height="13" rx="4" fill="#3B82F6" />
              {/* Top-Right Yellow */}
              <rect x="18" y="2" width="13" height="13" rx="4" fill="#FBBF24" />
              {/* Bottom-Left Teal/Green */}
              <rect x="2" y="18" width="13" height="13" rx="4" fill="#10B981" />
              {/* Bottom-Right Coral/Red */}
              <rect x="18" y="18" width="13" height="13" rx="4" fill="#EF4444" />
            </svg>
          </span>
          <div className="brand-text-block">
            <span className="brand-title-1">Build</span>
            <span className="brand-title-2">The Proof</span>
          </div>
        </Link>

        {/* Navigation items */}
        <nav className="side-nav">
          {config.nav.map(([label, path, Icon]) => {
            const href = `${config.base}/${path}`;
            const active =
              path === "dashboard"
                ? pathname === href || pathname === `${config.base}`
                : path === "proofs"
                ? pathname === href || (pathname.startsWith(`${href}/`) && pathname !== `${config.base}/proofs/new`)
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                onClick={() => setOpen(false)}
                key={path}
                className={`side-link ${active ? "active" : ""}`}
                href={href}
              >
                <span className="side-icon">
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
                </span>
                <span className="side-label">{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Bottom Promo Card & Help */}
        <div className="sidebar-bottom">
          {!pathname.includes("/bookmarks") && (
            <div className="sidebar-promo-card">
              <span className="sidebar-promo-title">
                {pathname.includes("/opportunities") ? (
                  <>Build your skills.<br />Get noticed.</>
                ) : (
                  <>Turn your skills<br />into opportunities.</>
                )}
              </span>
              <div className="sidebar-promo-footer">
                <div className="sidebar-promo-art">
                  <svg width="64" height="28" viewBox="0 0 64 28" fill="none">
                    <circle cx="14" cy="18" r="12" fill="#06b6d4" opacity="0.75" />
                    <circle cx="28" cy="14" r="14" fill="#f59e0b" opacity="0.8" />
                    <circle cx="44" cy="20" r="10" fill="#f43f5e" opacity="0.75" />
                  </svg>
                </div>
                <Link href="/user/opportunities" className="sidebar-promo-btn" aria-label="Opportunities">
                  <ArrowRight size={13} strokeWidth={2.5} />
                </Link>
              </div>
            </div>
          )}

          <Link href="/help" className="sidebar-help-link">
            <div className="sidebar-help-icon-wrap">
              <HelpCircle size={18} />
            </div>
            <div className="sidebar-help-text">
              <span className="sidebar-help-title">Need help?</span>
              <span className="sidebar-help-sub">Visit our Help Center</span>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="portal-main">
        {/* Top bar with pill search */}
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-side-toggle"
              onClick={() => setOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              <Menu size={20} />
            </button>
            {/* Search Bar matching mockup */}
            <div className="topbar-search-wrap">
              <Search className="topbar-search-icon" size={16} />
              <input
                type="text"
                className="topbar-search-input"
                placeholder={
                  pathname.includes("/bookmarks")
                    ? "Search opportunities, skills or keywords..."
                    : pathname.includes("/opportunities") || pathname.includes("/applications")
                    ? "Search opportunities, companies, skills or keywords..."
                    : "Search proofs, opportunities, skills or people..."
                }
              />
            </div>
          </div>
          <div className="topbar-right">
            <Link
              className="topbar-notification-btn"
              aria-label="Notifications"
              href="/user/notifications"
            >
              <Bell size={20} strokeWidth={1.8} />
              <span className="notification-dot" />
            </Link>
            <div className="topbar-user-menu">
              <span className="avatar avatar-md avatar-accent">{initials}</span>
              <span className="topbar-user-name">
                {name}
                <ChevronDown size={14} className="topbar-chevron" strokeWidth={2.2} />
              </span>
            </div>
          </div>
        </header>
        <main id="main-content" className="portal-content">
          {children}
        </main>
      </div>
    </div>
  );
}
