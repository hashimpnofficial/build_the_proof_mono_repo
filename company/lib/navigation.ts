import { Briefcase, Bookmark, Building2, LayoutDashboard, MessageSquare, Plus, Search, Settings, Trophy, Users, type LucideIcon } from "@/lib/icons";

export type NavItem = { label: string; path: string; icon: LucideIcon; /** Shorter label for the narrow rail. */ short?: string };
export type CompanyNav = { create: NavItem | null; primary: NavItem[]; footer: NavItem[] };

export type NavCaps = { challenges?: boolean; savedTalent?: boolean; messages?: boolean };

/**
 * The company rail. Capability and recruiting gates are the same ones the old sidebar applied;
 * "Post a job" moved to the Create button and "Create challenge" lives on the Challenges page.
 */
export function companyNav(caps: NavCaps, recruit: boolean): CompanyNav {
  const primary: (NavItem | false)[] = [
    { label: "Home", path: "dashboard", icon: LayoutDashboard },
    { label: "Find talent", path: "talent", icon: Search },
    { label: "Opportunities", path: "opportunities", icon: Briefcase },
    !!caps.challenges && { label: "Challenges", path: "challenges", icon: Trophy },
    { label: "Applications", path: "applications", icon: Users },
    !!caps.savedTalent && { label: "Saved talent", path: "saved-talent", icon: Bookmark },
    !!caps.messages && recruit && { label: "Messages", path: "messages", icon: MessageSquare },
    { label: "Company profile", short: "Profile", path: "profile", icon: Building2 },
  ];
  return {
    create: recruit ? { label: "Post a job", path: "opportunities/new", icon: Plus } : null,
    primary: primary.filter((item): item is NavItem => Boolean(item)),
    footer: [{ label: "Settings", path: "settings", icon: Settings }],
  };
}

/** Which rail/panel entry is current. Builder profiles light Find talent; a new job lights Create; a new challenge lights Challenges. */
export function isNavActive(pathname: string, path: string): boolean {
  const href = "/company/" + path;
  if (path === "talent") return pathname === href || pathname.startsWith(href + "/") || pathname.startsWith("/company/builders/");
  if (path === "opportunities") return pathname === href || /^\/company\/opportunities\/(?!new(\/|$))/.test(pathname);
  return pathname === href || pathname.startsWith(href + "/");
}
