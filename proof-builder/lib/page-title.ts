// Titles for the builder workspace's catch-all route, so browser tabs, history and screen readers
// can tell pages apart instead of every page being "Proof Builder" (BTP-QA-029).
const TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  proofs: "My proofs",
  opportunities: "Opportunities",
  challenges: "Challenges",
  explore: "Explore proofs",
  profile: "My profile",
  applications: "My applications",
  bookmarks: "Bookmarks",
  messages: "Messages",
  notifications: "Notifications",
  settings: "Settings",
  onboarding: "Set up your profile",
};

export function portalTitle(segments: string[]): string {
  const [section = "dashboard", second] = segments;
  if (section === "proofs" && second === "new") return "Create a proof";
  if (section === "proofs" && second) return "Proof";
  if (section === "opportunities" && second) return "Opportunity";
  if (section === "challenges" && second) return "Challenge";
  if (section === "explore" && second) return "Proof";
  if (section === "builders" && second) return "Builder profile";
  if (section === "applications" && second) return "Application";
  return TITLES[section] ?? "Workspace";
}
