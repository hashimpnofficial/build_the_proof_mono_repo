import { Briefcase, Bookmark, Building2, LayoutDashboard, MessageSquare, Plus, Search, Settings, Users, type LucideIcon } from "@/lib/icons";

export type NavItem = { label: string; path: string; icon: LucideIcon };
export type CompanyNav = { create: NavItem | null; primary: NavItem[]; footer: NavItem[] };

export type NavCaps = { savedTalent?: boolean; messages?: boolean };

/**
 * The company rail. Capability and recruiting gates are the same ones the old sidebar applied;
 * "Post a job" is the Create button. Challenges are left out on purpose: their pages still open from links and notifications.
 */
export function companyNav(caps: NavCaps, recruit: boolean): CompanyNav {
  const primary: (NavItem | false)[] = [
    { label: "Home", path: "dashboard", icon: LayoutDashboard },
    { label: "Find talent", path: "talent", icon: Search },
    { label: "Opportunities", path: "opportunities", icon: Briefcase },
    { label: "Applications", path: "applications", icon: Users },
    !!caps.savedTalent && { label: "Saved talent", path: "saved-talent", icon: Bookmark },
    !!caps.messages && recruit && { label: "Messages", path: "messages", icon: MessageSquare },
    { label: "Company profile", path: "profile", icon: Building2 },
  ];
  return {
    create: recruit ? { label: "Post a job", path: "opportunities/new", icon: Plus } : null,
    primary: primary.filter((item): item is NavItem => Boolean(item)),
    footer: [{ label: "Settings", path: "settings", icon: Settings }],
  };
}

/** Which rail/panel entry is current. Builder profiles light Find talent; a new job lights Create. */
export function isNavActive(pathname: string, path: string): boolean {
  const href = "/company/" + path;
  if (path === "talent") return pathname === href || pathname.startsWith(href + "/") || pathname.startsWith("/company/builders/");
  if (path === "opportunities") return pathname === href || /^\/company\/opportunities\/(?!new(\/|$))/.test(pathname);
  return pathname === href || pathname.startsWith(href + "/");
}
