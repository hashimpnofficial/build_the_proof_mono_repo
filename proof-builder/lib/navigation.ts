import { MessageSquare, Bookmark, Briefcase, FileText, Home, Plus, Send, Settings, Zap } from "lucide-react";

export const portalConfig = {
  label: "Proof Builder",
  accent: "#1a73e8",
  base: "/user",
  nav: [
    ["Dashboard", "dashboard", Home],
    ["My Proofs", "proofs", FileText],
    ["Create Proof", "proofs/new", Plus],
    ["Challenges", "challenges", Zap],
    ["Opportunities", "opportunities", Briefcase],
    ["My Applications", "applications", Send],
    ["Bookmarks", "bookmarks", Bookmark],
    ["Messages", "messages", MessageSquare],
    ["Settings", "settings", Settings],
  ],
} as const;
