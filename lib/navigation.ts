import { Briefcase, Building2, LayoutDashboard, MapPin, Search, ShieldCheck, Users } from "lucide-react";

export const portalConfig = {
  label: "Company workspace",
  accent: "#72a8ff",
  base: "/company",
  nav: [
    ["Dashboard", "dashboard", LayoutDashboard],
    ["Discover talent", "talent", Search],
    ["Opportunities", "opportunities", Briefcase],
    ["Applications", "applications", Users],
    ["Offices", "offices", MapPin],
    ["Team", "team", Users],
    ["Verification", "verification", ShieldCheck],
    ["Company profile", "profile", Building2],
  ],
} as const;
