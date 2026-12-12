import { MessageSquare, Bookmark, Briefcase, CircleUserRound, Compass, FileText, Home, Plus, Send, Settings, Zap } from "lucide-react";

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
    ["Explore", "explore", Compass],
    ["Opportunities", "opportunities", Briefcase],
    ["Applications", "applications", Send],
    ["Bookmarks", "bookmarks", Bookmark],
    ["Messages", "messages", MessageSquare],
    ["Profile", "profile", CircleUserRound],
  ],
  /** Pinned to the bottom of the rail. */
  footerNav: [["Settings", "settings", Settings]],
} as const;

/** Which rail/panel entry is current. Detail pages light their section; the new-proof page lights Create;
 *  another builder's profile is reached from Explore, so it lights Explore. */
export function isNavActive(pathname: string, path: string): boolean {
  const base = portalConfig.base, href = `${base}/${path}`;
  if (path === "dashboard") return pathname === href || pathname === base;
  if (path === "explore") return pathname === href || pathname.startsWith(`${href}/`) || pathname.startsWith(`${base}/builders/`);
  if (path === "proofs") return pathname === href || (pathname.startsWith(`${href}/`) && pathname !== `${base}/proofs/new`);
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Home and My proofs carry their own search box, so the top bar leaves its search out there. */
export function hasOwnSearch(pathname: string): boolean {
  return isNavActive(pathname, "dashboard") || pathname === `${portalConfig.base}/proofs`;
}
