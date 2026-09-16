import { Briefcase, FileCheck2, LayoutDashboard, Plus, Send, Settings } from "lucide-react";

export const portalConfig = {
  label: "Proof Builder",
  accent: "#1a73e8",
  base: "/user",
  nav: [
    ["Dashboard", "dashboard", LayoutDashboard],
    ["My proofs", "proofs", FileCheck2],
    ["Create proof", "proofs/new", Plus],
    ["Opportunities", "opportunities", Briefcase],
    ["My applications", "applications", Send],
    ["Settings", "settings", Settings],
  ],
} as const;
