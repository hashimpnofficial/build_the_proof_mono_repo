/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import { ShellSkeleton } from "@/components/common/skeleton";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Briefcase, ChevronDown, HelpCircle, LogOut, Menu, PanelLeft, Search, Settings, X } from "@/lib/icons";
import { useWorkspace, WorkspaceProvider, canRecruit } from "@/lib/workspace";
import { publicAppHref } from "@/lib/role-apps";
import { logout, apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/workspace-api";
import { companyNav, type NavItem } from "@/lib/navigation";
import { readSidebarMode, writeSidebarMode, type SidebarMode } from "@/lib/sidebar-pref";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";
import { Drawer, Skeleton } from "@/components/portal/ui";

type Notification = { id: string; title: string; href: string; readAt: string | null; createdAt: string };
type RecentRole = { id: string; title: string; status: string };

/** Same active rules the old sidebar used, so detail pages still light up their section. */
function isActive(pathname: string, path: string) {
  const href = "/company/" + path;
  if (path === "talent") return pathname === href || pathname.startsWith(href + "/") || pathname.startsWith("/company/builders/");
  if (path === "opportunities") return pathname === href || /^\/company\/opportunities\/(?!new)/.test(pathname);
  if (path === "challenges") return pathname === href || /^\/company\/challenges\/(?!new)/.test(pathname);
  return pathname === href || pathname.startsWith(href + "/");
}

function FullNav({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  return (
    <ul className="full-nav">
      {items.map(item => {
        const active = isActive(pathname, item.path);
        return (
          <li key={item.path}>
            <Link href={"/company/" + item.path} className={"full-link" + (active ? " active" : "")} aria-current={active ? "page" : undefined} onClick={onNavigate}>
              <item.icon size={20} weight={active ? "fill" : "regular"} />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RecentRoles({ companyId }: { companyId: string }) {
  const result = useResource<{ data: { recent: RecentRole[] } }>("/companies/" + companyId + "/dashboard-summary");
  const items = result.data?.data.recent ?? null;
  if (result.loading || (!items && !result.error)) return <p className="side-panel-note">Loading recent roles…</p>;
  if (!items?.length) return <p className="side-panel-note">Your roles will appear here.</p>;
  return (
    <ul className="recent-list">
      {items.slice(0, 6).map(r => (
        <li key={r.id}>
          <Link href={"/company/opportunities/" + r.id} className="recent-item">
            <span className="recent-thumb" aria-hidden="true"><Briefcase size={16} /></span>
            <span className="recent-title">{r.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) { return <WorkspaceProvider><Shell>{children}</Shell></WorkspaceProvider>; }

function Shell({ children }: { children: React.ReactNode }) {
  const { auth, data, companies, hasMoreCompanies, loadingCompanies, loadMoreCompanies, capabilities, selectCompany, loading, error, refresh } = useWorkspace(), pathname = usePathname(), router = useRouter();
  const [drawer, setDrawer] = useState(false), [mode, setMode] = useState<SidebarMode>("rail"), [query, setQuery] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]), [unread, setUnread] = useState(0), [showNotifications, setShowNotifications] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const profile = auth.profile, company = data.company;
  useEffect(() => { setMode(readSidebarMode()); }, []);
  useEffect(() => { setDrawer(false); }, [pathname]);
  useEffect(() => { if (drawer) dialog.current?.showModal(); else dialog.current?.close(); }, [drawer]);
  useEffect(() => {
    if (!capabilities.notifications) return;
    let cancelled = false;
    async function poll() { if (document.hidden) return; try { const r = await apiClient("/notifications?limit=20"); if (!cancelled) { setNotifications(r.data); setUnread(r.unread); } } catch { /* Retain the last successful notification list. */ } }
    void poll(); const timer = setInterval(poll, 30000); return () => { cancelled = true; clearInterval(timer); };
  }, [capabilities.notifications, company?.id]);
  async function signOut() { try { setLogoutError(""); await logout(); window.location.assign(publicAppHref("/login")); } catch (e) { setLogoutError(e instanceof Error ? e.message : "Sign out failed. Retry."); } }

  if (auth.loading) return <ShellSkeleton label="Restoring your session" />;
  if (auth.error) return <main id="main-content" className="fullscreen-login"><p role="alert">{auth.error}</p><button type="button" className="btn" onClick={auth.retry}>Retry</button></main>;
  if (error) return <main id="main-content" className="fullscreen-login"><p role="alert">{error}</p><button type="button" className="btn" onClick={refresh}>Retry</button></main>;
  if (!profile) return <div className="fullscreen-login">{children}</div>;
  if (profile.role === "company" && profile.onboardingCompletedAt === null) {
    if (loading) return <main id="main-content"><Skeleton /></main>;
    if (!company) return <main id="main-content" className="fullscreen-login"><OnboardingFlow /></main>;
  }

  const recruit = Boolean(company && canRecruit(company));
  const nav = companyNav(capabilities, recruit);
  const panelOpen = mode === "open";
  const onHome = isActive(pathname, "dashboard");
  function toggle() { const next: SidebarMode = panelOpen ? "rail" : "open"; setMode(next); writeSidebarMode(next); }
  const companyLogo = company ? <span className="avatar company-avatar">{company.logoUrl ? <img src={company.logoUrl} alt="" /> : company.displayName.slice(0, 1)}</span> : null;
  const switcher = company && (
    <>
      <div className="company-switcher">
        {companyLogo}
        <div><strong>{company.displayName}</strong>{companies.length > 1 ? <select aria-label="Select company" value={company.id} onChange={e => selectCompany(e.target.value)}>{companies.map(c => <option key={c.id} value={c.id}>{c.displayName}</option>)}</select> : <small>Company workspace</small>}</div>
        {companies.length > 1 && <ChevronDown size={16} />}
      </div>
      {hasMoreCompanies && <button type="button" className="btn btn-secondary btn-sm" disabled={loadingCompanies} onClick={() => void loadMoreCompanies()}>{loadingCompanies ? "Loading companies…" : "Load more companies"}</button>}
    </>
  );
  const railLink = (item: NavItem) => {
    const active = isActive(pathname, item.path);
    return (
      <Link key={item.path} href={"/company/" + item.path} className={"rail-link" + (active ? " active" : "")} aria-current={active ? "page" : undefined} title={item.label}>
        <span className="rail-icon"><item.icon size={20} weight={active ? "fill" : "regular"} /></span>
        <span className="rail-label">{item.short ?? item.label}</span>
      </Link>
    );
  };
  const bell = capabilities.notifications && (
    <button type="button" className="rail-icon-btn" aria-label={unread > 0 ? unread + " unread notifications" : "Notifications"} onClick={() => setShowNotifications(true)}>
      <Bell size={20} />{unread > 0 && <span className="notification-dot" />}
    </button>
  );
  const account = (
    <details className="account-pop">
      <summary aria-label="Account menu"><span className="avatar">{profile.initials}</span></summary>
      <div className="account-pop-panel">
        <strong>{profile.name}</strong>
        <Link href="/company/settings?section=security"><Settings size={16} /> Account settings</Link>
        <Link href={publicAppHref("/contact")}><HelpCircle size={16} /> Help and support</Link>
        <button type="button" onClick={() => void signOut()}><LogOut size={16} /> Sign out</button>
        {logoutError && <p role="alert">{logoutError}</p>}
      </div>
    </details>
  );
  const allLinks = [...nav.primary, ...nav.footer];

  return (
    <div className="app-frame company-workspace" data-sidebar={mode}>
      <aside className="rail" aria-label="Company navigation">
        <button type="button" className="rail-toggle" aria-controls="side-panel" aria-expanded={panelOpen} aria-label={panelOpen ? "Close side panel" : "Open side panel"} onClick={toggle}><PanelLeft size={20} /></button>
        {company && <button type="button" className="rail-company" title={company.displayName} aria-label={"Company: " + company.displayName + ". Open side panel to switch"} onClick={() => { if (!panelOpen) toggle(); }}>{companyLogo}</button>}
        {nav.create && (
          <Link className="rail-create" href={"/company/" + nav.create.path} aria-label={nav.create.label}>
            <span className="rail-create-dot" aria-hidden="true"><nav.create.icon size={20} weight="bold" /></span>
            <span className="rail-label">Create</span>
          </Link>
        )}
        <nav className="rail-nav" aria-label="Main">{nav.primary.map(railLink)}</nav>
        <div className="rail-foot">{nav.footer.map(railLink)}{bell}{account}</div>
      </aside>

      <nav id="side-panel" className="side-panel" aria-label="Workspace panel" hidden={!panelOpen}>
        <Link className="side-brand" href="/company/dashboard"><span className="brand-symbol" aria-hidden="true"><i /><i /><i /><i /></span><span>Build The Proof</span></Link>
        {switcher}
        <FullNav items={allLinks} pathname={pathname} />
        {company && (
          <div className="side-panel-section">
            <h2>Recent roles</h2>
            {panelOpen && <RecentRoles companyId={company.id} />}
            <Link className="text-link" href="/company/opportunities">See all</Link>
          </div>
        )}
      </nav>

      <div className="app-panel">
        <header className={"app-topbar" + (onHome ? " is-home" : "")}>
          <button type="button" className="rail-icon-btn mobile-only" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={20} /></button>
          {!onHome && <form className="global-search" onSubmit={e => { e.preventDefault(); router.push("/company/talent?q=" + encodeURIComponent(query)); }}><Search size={20} /><input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search talent" placeholder="Search talent, skills, or keywords…" /><kbd>Enter</kbd></form>}
          <div className="topbar-mobile-actions mobile-only">{bell}{account}</div>
        </header>
        <main id="main-content" className="portal-content">{children}</main>
      </div>

      <dialog ref={dialog} className="mobile-nav-dialog" aria-label="Navigation" onCancel={() => setDrawer(false)} onClick={e => { if (e.target === e.currentTarget) setDrawer(false); }}>
        <div className="mobile-nav-head"><span className="side-brand">Build The Proof</span><button type="button" className="rail-icon-btn" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={20} /></button></div>
        {switcher}
        {nav.create && <Link className="btn mobile-create" href={"/company/" + nav.create.path} onClick={() => setDrawer(false)}><nav.create.icon size={18} /> {nav.create.label}</Link>}
        <FullNav items={allLinks} pathname={pathname} onNavigate={() => setDrawer(false)} />
      </dialog>

      {showNotifications && <Drawer title="Notifications" onClose={() => setShowNotifications(false)}><Link className="btn btn-secondary btn-sm" href="/company/notifications" onClick={() => setShowNotifications(false)}>View all notifications</Link>{unread > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={async () => { try { await apiClient("/notifications/read-all", { method: "POST" }); } catch { return; } setNotifications(items => items.map(n => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))); setUnread(0); }}>Mark all as read</button>}{notifications.length ? notifications.map(n => <button className={"notification-row" + (!n.readAt ? " unread" : "")} type="button" key={n.id} onClick={async () => { try { await apiClient("/notifications/" + n.id + "/read", { method: "POST" }); } catch { /* Marking it read is best effort; opening the notification must still work. */ } setShowNotifications(false); router.push(n.href); setUnread(x => Math.max(0, x - (!n.readAt ? 1 : 0))); }}><strong>{n.title}</strong><small>{new Date(n.createdAt).toLocaleString()}</small></button>) : <p className="subtle">You’re all caught up.</p>}</Drawer>}
    </div>
  );
}
