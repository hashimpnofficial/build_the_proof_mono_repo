// Titles for the company workspace's catch-all route, so browser tabs, history and screen readers
// can tell pages apart instead of every page being "Company Portal" (BTP-QA-029).
const TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  talent: "Find talent",
  "saved-talent": "Saved talent",
  builders: "Builder profile",
  opportunities: "Opportunities",
  applications: "Applications",
  challenges: "Challenges",
  messages: "Messages",
  notifications: "Notifications",
  profile: "Company profile",
  settings: "Settings",
  offices: "Offices",
  onboarding: "Set up your company",
};

export function portalTitle(segments: string[]): string {
  const [section = "dashboard", second] = segments;
  if (section === "opportunities" && second === "new") return "Post a job";
  if (section === "opportunities" && second) return "Opportunity";
  if (section === "challenges" && second === "new") return "Create a challenge";
  if (section === "challenges" && second) return "Challenge";
  return TITLES[section] ?? "Workspace";
}
