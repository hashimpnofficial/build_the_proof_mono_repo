/* eslint-disable @next/next/no-img-element -- API avatar has a signed URL. */
"use client";
import { ShellSkeleton } from "@/components/common/skeleton";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, CircleUserRound, FileText, HelpCircle, LogOut, Menu, PanelLeft, Search, Settings, X } from "lucide-react";
import { publicAppHref } from "@/lib/role-apps";
import { isNavActive as isActive, portalConfig } from "@/lib/navigation";
import { readSidebarMode, writeSidebarMode, type SidebarMode } from "@/lib/sidebar-pref";
import { apiClient, logout } from "@/lib/api/client";
import { useAuthProfile } from "@/lib/data";
import type { ProofDto } from "@/types";

const config = portalConfig;
type NavEntry = readonly [string, string, React.ComponentType<{ size?: number; strokeWidth?: number }>];


/** Labelled nav used by the side panel and the mobile drawer. */
function FullNav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const entries: NavEntry[] = [...config.nav, ...config.footerNav];
  return (
    <ul className="full-nav">
      {entries.map(([label, path, Icon]) => {
        const active = isActive(pathname, path);
        return (
          <li key={path}>
            <Link href={`${config.base}/${path}`} className={`full-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined} onClick={onNavigate}>
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RecentProofs() {
  const [items, setItems] = useState<ProofDto[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    apiClient("/proofs?limit=6&sort=updatedAt&order=desc")
      .then(r => { if (active) setItems(r.data as ProofDto[]); })
      .catch(() => { if (active) { setFailed(true); setItems([]); } });
    return () => { active = false; };
  }, []);
  if (items === null) return <p className="side-panel-note">Loading recent proofs…</p>;
  if (failed) return <p className="side-panel-note" role="alert">Couldn’t load recent proofs. Open the panel again to retry.</p>;
  if (!items.length) return <p className="side-panel-note">Your proofs will appear here.</p>;
  return (
    <ul className="recent-list">
      {items.map(p => (
        <li key={p.id}>
          <Link href={`/user/proofs/${p.id}`} className="recent-item">
            <span className="recent-thumb" aria-hidden="true">{p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" /> : <FileText size={16} />}</span>
            <span className="recent-title">{p.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mode, setMode] = useState<SidebarMode>("rail");
  const [drawer, setDrawer] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const { profile, loading, error } = useAuthProfile();
  const [unread, setUnread] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const signedIn = Boolean(profile);

  useEffect(() => { setMode(readSidebarMode()); }, []);
  useEffect(() => { setDrawer(false); }, [pathname]);
  useEffect(() => { if (drawer) dialog.current?.showModal(); else dialog.current?.close(); }, [drawer]);
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const r = await apiClient("/notifications?limit=1");
        if (!cancelled) setUnread(Number(r.unread) || 0);
      } catch { /* keep the last known count */ }
    }
    void poll();
    const timer = window.setInterval(poll, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [signedIn, pathname]);

  if (loading) return <ShellSkeleton label="Restoring your session" />;
  if (error) return <main id="main-content"><p role="alert">{error}</p><button className="btn" onClick={() => window.location.reload()}>Try again</button></main>;
  if (!profile) return <div className="fullscreen-login">{children}</div>;

  const initials = profile.initials || "?";
  const name = profile.name || "Your account";
  const onHome = isActive(pathname, "dashboard");
  const panelOpen = mode === "open";
  function toggle() {
    const next: SidebarMode = panelOpen ? "rail" : "open";
    setMode(next);
    writeSidebarMode(next);
  }
  async function signOut() {
    setSigningOut(true); setLogoutError("");
    try { await logout(); window.location.assign("/login"); }
    catch (e) { setLogoutError(e instanceof Error ? e.message : "Sign out failed. Retry."); setSigningOut(false); }
  }
  const bell = (
    <Link className="rail-icon-btn" aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} href="/user/notifications">
      <Bell size={20} strokeWidth={1.8} />
      {unread > 0 && <span className="notification-dot" />}
    </Link>
  );
  const account = (
    <details className="account-pop">
      <summary aria-label="Account menu"><span className="avatar avatar-md avatar-accent">{profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initials}</span></summary>
      <div className="account-pop-panel">
        <strong>{name}</strong>
        <Link href="/user/profile"><CircleUserRound size={16} /> View profile</Link>
        <Link href="/user/settings"><Settings size={16} /> Profile and settings</Link>
        <Link href={publicAppHref("/contact")}><HelpCircle size={16} /> Help and support</Link>
        <button type="button" disabled={signingOut} onClick={() => void signOut()}><LogOut size={16} /> {signingOut ? "Signing out…" : "Sign out"}</button>
        {logoutError && <p role="alert">{logoutError}</p>}
      </div>
    </details>
  );

  return (
    <div className="app-frame" data-sidebar={mode} style={{ "--portal-accent": config.accent } as React.CSSProperties}>
      <aside className="rail" aria-label={`${config.label} navigation`}>
        <button type="button" className="rail-toggle" aria-controls="side-panel" aria-expanded={panelOpen} aria-label={panelOpen ? "Close side panel" : "Open side panel"} onClick={toggle}>
          <PanelLeft size={20} strokeWidth={1.8} />
        </button>
        <Link className={`rail-create${isActive(pathname, config.create.path) ? " active" : ""}`} href={`${config.base}/${config.create.path}`} aria-label={config.create.label} aria-current={isActive(pathname, config.create.path) ? "page" : undefined}>
          <span className="rail-create-dot" aria-hidden="true"><config.create.Icon size={20} strokeWidth={2.4} /></span>
          <span className="rail-label">Create</span>
        </Link>
        <nav className="rail-nav" aria-label="Main">
          {config.nav.map(([label, path, Icon]) => {
            const active = isActive(pathname, path);
            return (
              <Link key={path} href={`${config.base}/${path}`} className={`rail-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined} title={label}>
                <span className="rail-icon"><Icon size={20} strokeWidth={active ? 2.2 : 1.8} /></span>
                <span className="rail-label">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="rail-foot">
          {config.footerNav.map(([label, path, Icon]) => {
            const active = isActive(pathname, path);
            return (
              <Link key={path} href={`${config.base}/${path}`} className={`rail-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined} title={label}>
                <span className="rail-icon"><Icon size={20} strokeWidth={active ? 2.2 : 1.8} /></span>
                <span className="rail-label">{label}</span>
              </Link>
            );
          })}
          {bell}
          {account}
        </div>
      </aside>

      <nav id="side-panel" className="side-panel" aria-label="Workspace panel" hidden={!panelOpen}>
        <Link className="side-brand" href={`${config.base}/dashboard`}>
          <span className="brand-mark" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 34 34" fill="none"><rect x="2" y="2" width="13" height="13" rx="4" fill="#3B82F6" /><rect x="18" y="2" width="13" height="13" rx="4" fill="#FBBF24" /><rect x="2" y="18" width="13" height="13" rx="4" fill="#10B981" /><rect x="18" y="18" width="13" height="13" rx="4" fill="#EF4444" /></svg></span>
          <span>Build The Proof</span>
        </Link>
        <FullNav pathname={pathname} />
        <div className="side-panel-section">
          <h2>Recent proofs</h2>
          {panelOpen && <RecentProofs />}
          <Link className="text-link" href="/user/proofs">See all</Link>
        </div>
      </nav>

      <div className="app-panel">
        <header className={`app-topbar${onHome ? " is-home" : ""}`}>
          <button type="button" className="rail-icon-btn mobile-only" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}>
            <Menu size={20} />
          </button>
          {!onHome && (
            <div className="topbar-search-wrap">
              <Search className="topbar-search-icon" size={16} />
              <input
                type="search"
                className="topbar-search-input"
                aria-label="Search opportunities"
                placeholder="Search opportunities, companies or skills…"
                onKeyDown={event => {
                  // The one thing this box can search is opportunities; Enter opens them filtered.
                  if (event.key !== "Enter") return;
                  const term = event.currentTarget.value.trim();
                  if (term.length >= 2) router.push(`/user/opportunities?q=${encodeURIComponent(term)}`);
                }}
              />
            </div>
          )}
          <div className="topbar-mobile-actions mobile-only">{bell}{account}</div>
        </header>
        <main id="main-content" className="portal-content">{children}</main>
      </div>

      <dialog ref={dialog} className="mobile-nav-dialog" aria-label="Navigation" onCancel={() => setDrawer(false)} onClick={e => { if (e.target === e.currentTarget) setDrawer(false); }}>
        {/* The inner panel fills the drawer, so only clicks on the backdrop reach the dialog itself. */}
        <div className="mobile-nav-inner">
        <div className="mobile-nav-head">
          <span className="side-brand">Build The Proof</span>
          <button type="button" className="rail-icon-btn" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={20} /></button>
        </div>
        <Link className="btn mobile-create" href={`${config.base}/${config.create.path}`} onClick={() => setDrawer(false)}><config.create.Icon size={18} /> {config.create.label}</Link>
        <FullNav pathname={pathname} onNavigate={() => setDrawer(false)} />
        </div>
      </dialog>
    </div>
  );
}
