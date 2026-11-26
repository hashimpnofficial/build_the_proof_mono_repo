import { MessageSquare, Bookmark, Briefcase, FileText, Home, Plus, Send, Settings, Zap } from "lucide-react";

export const portalConfig = {
  label: "Proof Builder",
  accent: "#1a73e8",
  base: "/user",
  /** The round "+" at the top of the rail. */
  create: { label: "Create proof", path: "proofs/new", Icon: Plus },
  nav: [
    ["Home", "dashboard", Home],
    ["My proofs", "proofs", FileText],
    ["Challenges", "challenges", Zap],
    ["Opportunities", "opportunities", Briefcase],
    ["Applications", "applications", Send],
    ["Bookmarks", "bookmarks", Bookmark],
    ["Messages", "messages", MessageSquare],
  ],
  /** Pinned to the bottom of the rail. */
  footerNav: [["Settings", "settings", Settings]],
} as const;

/** Which rail/panel entry is current. Detail pages light their section; the new-proof page lights Create. */
export function isNavActive(pathname: string, path: string): boolean {
  const base = portalConfig.base, href = `${base}/${path}`;
  if (path === "dashboard") return pathname === href || pathname === base;
  if (path === "proofs") return pathname === href || (pathname.startsWith(`${href}/`) && pathname !== `${base}/proofs/new`);
  return pathname === href || pathname.startsWith(`${href}/`);
}
