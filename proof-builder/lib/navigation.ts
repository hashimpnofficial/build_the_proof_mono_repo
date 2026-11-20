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
