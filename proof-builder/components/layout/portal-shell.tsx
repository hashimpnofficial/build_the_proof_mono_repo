"use client";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CircleUserRound, HelpCircle, LogOut, PanelLeft, Plus, Search, Settings } from "lucide-react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu, DropdownMenuItem } from "@astryxdesign/core/DropdownMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { IconButton } from "@astryxdesign/core/IconButton";
import { MobileNav, MobileNavToggle } from "@astryxdesign/core/MobileNav";
import { SideNav, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { ShellSkeleton } from "@/components/common/skeleton";
import { publicAppHref } from "@/lib/role-apps";
import { hasOwnSearch, isNavActive as isActive, portalConfig } from "@/lib/navigation";
import { readSidebarMode, writeSidebarMode, type SidebarMode } from "@/lib/sidebar-pref";
import { apiClient, logout } from "@/lib/api/client";
import { useAuthProfile } from "@/lib/data";
import { BrandMark } from "./brand-mark";

const config = portalConfig;

function NavItems({ pathname, withCreate }: { pathname: string; withCreate: boolean }) {
  const create = [config.create.label, config.create.path, config.create.Icon] as const;
  const [home, proofs, ...rest] = config.nav;
  const entries = withCreate ? [home, proofs, create, ...rest] : config.nav;
  return entries.map(([label, path, Icon]) => {
    const active = isActive(pathname, path);
    return <SideNavItem key={path} label={label} href={`${config.base}/${path}`} icon={<Icon size={20} strokeWidth={active ? 2.2 : 1.8} />} isSelected={active} size="lg" />;
  });
}

function SettingsItem({ pathname }: { pathname: string }) {
  const active = isActive(pathname, "settings");
  return <SideNavItem label="Settings" href={`${config.base}/settings`} icon={<Settings size={20} strokeWidth={active ? 2.2 : 1.8} />} isSelected={active} size="lg" />;
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mode, setMode] = useState<SidebarMode>("rail");
  const [drawer, setDrawer] = useState(false);
  const [term, setTerm] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const { profile, loading, error } = useAuthProfile();
  const [unread, setUnread] = useState(0);
  const signedIn = Boolean(profile);

  useEffect(() => { setMode(readSidebarMode()); }, []);
  useEffect(() => { setDrawer(false); }, [pathname]);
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

  const name = profile.name || "Your account";
  const wide = mode === "open";
  const searchHere = !hasOwnSearch(pathname);

  function toggle() {
    const next: SidebarMode = wide ? "rail" : "open";
    setMode(next);
    writeSidebarMode(next);
  }
  async function signOut() {
    setSigningOut(true); setLogoutError("");
    try { await logout(); window.location.assign("/login"); }
    catch (e) { setLogoutError(e instanceof Error ? e.message : "Sign out failed. Retry."); setSigningOut(false); }
  }
  function search() {
    // The one thing this box can search is opportunities; Enter opens them filtered.
    const q = term.trim();
    if (q.length >= 2) router.push(`/user/opportunities?q=${encodeURIComponent(q)}`);
  }

  const photo = <Avatar src={profile.avatarUrl ?? undefined} name={name} size={36} tooltip={false} />;
  const bell = (
    <HStack className="relative" data-testid="bell">
      <IconButton variant="ghost" size="lg" label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} icon={<Bell size={20} strokeWidth={1.8} />} href="/user/notifications" />
      {unread > 0 && <HStack aria-hidden="true" className="pointer-events-none absolute end-2 top-2 size-2 rounded-full bg-error" />}
    </HStack>
  );
  const account = (showName: boolean) => (
    <DropdownMenu
      placement={showName ? "below" : "above"}
      alignment={showName ? "end" : "start"}
      menuWidth={230}
      header={<VStack padding={2}><Text weight="semibold">{name}</Text>{logoutError && <Text className="text-error" as="p"><span role="alert">{logoutError}</span></Text>}</VStack>}
      button={{ label: "Account menu", variant: "ghost", size: "lg", className: showName ? "px-1" : "rounded-full p-0", children: <HStack gap={2} align="center">{photo}{showName && <Text weight="semibold" maxLines={1} className="hidden max-w-44 sm:inline" hasTruncateTooltip={false}>{name}</Text>}</HStack> }}
      hasChevron={showName}
    >
      <DropdownMenuItem label="View profile" icon={<CircleUserRound size={16} />} onClick={() => router.push("/user/profile")} />
      <DropdownMenuItem label="Profile and settings" icon={<Settings size={16} />} onClick={() => router.push("/user/settings")} />
      <DropdownMenuItem label="Help and support" icon={<HelpCircle size={16} />} onClick={() => window.location.assign(publicAppHref("/contact"))} />
      <DropdownMenuItem label={signingOut ? "Signing out…" : "Sign out"} icon={<LogOut size={16} />} isDisabled={signingOut} onClick={() => void signOut()} />
    </DropdownMenu>
  );
  const help = <SideNavItem label="Need help?" href={publicAppHref("/contact")} icon={<HelpCircle size={20} strokeWidth={1.8} />} size="lg" />;
  const brand = (
    <NextLink href={`${config.base}/dashboard`} aria-label="Build The Proof, home" className="rounded-lg">
      <HStack gap={2} align="center"><BrandMark /><Text weight="semibold" className="type-card-title leading-tight! whitespace-pre-line">{"Build\nThe Proof"}</Text></HStack>
    </NextLink>
  );
  const toggleButton = <IconButton variant="ghost" size="lg" label={wide ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={wide} aria-controls="workspace-nav" icon={<PanelLeft size={20} strokeWidth={1.8} />} onClick={toggle} data-testid="sidebar-toggle" />;

  const sideNav = (
    <SideNav
      id="workspace-nav"
      aria-label={`${config.label} navigation`}
      data-sidebar={mode}
      className={wide ? "w-[236px]" : "w-16"}
      collapsible={{ isCollapsed: !wide, onCollapsedChange: toggle, hasButton: false }}
      header={wide ? <HStack justify="between" align="center" paddingInline={2} paddingBlock={2}>{brand}{toggleButton}</HStack> : toggleButton}
      topContent={wide ? undefined : (
        <Button variant="primary" size="lg" isIconOnly label={config.create.label} tooltip={config.create.label} icon={<Plus size={20} strokeWidth={2.4} />} href={`${config.base}/${config.create.path}`} aria-current={isActive(pathname, config.create.path) ? "page" : undefined} className="rounded-full shadow-med" />
      )}
      footer={wide ? (
        <VStack gap={2} paddingBlockEnd={2}>
          {help}
          <HStack gap={2} align="center" paddingInline={2}>{photo}<VStack className="min-w-0"><Text weight="semibold" maxLines={1}>{name}</Text><Text color="secondary" size="sm">Proof Builder</Text></VStack></HStack>
          <SideNavItem label={signingOut ? "Signing out…" : "Sign out"} icon={<LogOut size={20} strokeWidth={1.8} />} isDisabled={signingOut} onClick={() => void signOut()} size="lg" />
          {logoutError && <Text as="p" size="sm" className="px-2 text-error"><span role="alert">{logoutError}</span></Text>}
        </VStack>
      ) : <VStack gap={1} align="center" paddingBlockEnd={2}><SettingsItem pathname={pathname} />{bell}{account(false)}</VStack>}
    >
      <SideNavSection title="Main" isHeaderHidden>
        <NavItems pathname={pathname} withCreate={wide} />
        {wide && <SettingsItem pathname={pathname} />}
      </SideNavSection>
    </SideNav>
  );

  const drawerContent = (
    <MobileNav label="Navigation" header={brand}>
      <SideNavSection title="Main" isHeaderHidden>
        <NavItems pathname={pathname} withCreate />
        <SettingsItem pathname={pathname} />
        {help}
      </SideNavSection>
    </MobileNav>
  );

  return (
    <AppShell
      className="workspace"
      height="auto"
      variant="wash"
      sideNav={sideNav}
      mobileNav={{ hasToggle: false, breakpoint: "lg", isOpen: drawer, onOpenChange: setDrawer, content: drawerContent }}
    >
      <VStack className="workspace-panel min-h-dvh bg-surface lg:my-2 lg:me-2 lg:min-h-[calc(100dvh-16px)] lg:rounded-[20px] lg:border lg:border-border">
        {/* Slim: the rail carries the bell and account. Wide: they move up here, as in the designs. */}
        <HStack as="header" data-testid="topbar" align="center" gap={3} className={`workspace-topbar sticky top-0 z-20 min-h-16 bg-surface/90 backdrop-blur lg:rounded-t-[20px] ${searchHere || wide ? "" : "lg:hidden"}`}>
          <HStack className="lg:hidden"><MobileNavToggle /></HStack>
          {searchHere && (
            <HStack className="min-w-0 max-w-[560px] flex-1" role="search">
              <TextInput type="search" label="Search opportunities" isLabelHidden size="lg" width="100%" startIcon={<Search size={18} />} placeholder="Search opportunities, companies or skills…" value={term} onChange={setTerm} onEnter={search} enterKeyHint="search" controlClassName="rounded-full border-transparent bg-accent-muted" />
            </HStack>
          )}
          <HStack gap={1} align="center" className={`ms-auto ${wide ? "" : "lg:hidden"}`}>{bell}{account(true)}</HStack>
        </HStack>
        <VStack className="portal-content mx-auto w-full">{children}</VStack>
      </VStack>
    </AppShell>
  );
}
