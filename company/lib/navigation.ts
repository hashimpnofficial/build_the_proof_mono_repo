import {
  Bookmark,
  Building2,
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
  Search,
  Settings,
  Trophy,
  Users,
  Zap,
} from "lucide-react";

export const portalConfig = {
  label: "Company workspace",
  accent: "#1a73e8",
  base: "/company",
  nav: [
    ["Dashboard", "dashboard", LayoutDashboard],
    ["Find Talent", "talent", Search],
    ["Post a Job", "opportunities/new", PlusCircle],
    ["Create Challenge", "challenges/new", Zap],
    ["Challenges", "challenges", Trophy],
    ["Applications", "applications", Users],
    ["Saved Talent", "saved-talent", Bookmark],
    ["Company Profile", "profile", Building2],
    ["Messages", "messages", MessageSquare],
    ["Settings", "settings", Settings],
  ],
} as const;
