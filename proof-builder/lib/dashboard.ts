/** Pure decisions behind the builder home page, kept out of the component so they can be tested. */
export type Tone = "blue" | "amber" | "green" | "red" | "violet" | "cyan";
export type Shortcut = { key: string; label: string; href: string; tone: Tone };

const NUDGES: Record<string, { label: string; href: string }> = {
  avatar: { label: "Profile photo", href: "/user/settings" },
  headline: { label: "Headline", href: "/user/settings" },
  bio_length: { label: "Detailed bio", href: "/user/settings" },
  skills_min_3: { label: "Three or more skills", href: "/user/settings" },
  experience_min_1: { label: "Experience", href: "/user/settings" },
  resume: { label: "Resume", href: "/user/settings" },
  verified_proofs_min_1: { label: "First proof", href: "/user/proofs/new" },
};

export function profileNudge(unmet: string[]): { label: string; href: string }[] {
  return unmet.map(key => NUDGES[key]).filter(Boolean).slice(0, 3);
}

/** The round shortcuts under the hero search, in the order the builder sees them: My profile last, Messages just before it. */
export function builderShortcuts(): Shortcut[] {
  return [
    { key: "create", label: "Create proof", href: "/user/proofs/new", tone: "blue" },
    { key: "proofs", label: "My proofs", href: "/user/proofs", tone: "violet" },
    { key: "opportunities", label: "Opportunities", href: "/user/opportunities", tone: "green" },
    { key: "bookmarks", label: "Bookmarks", href: "/user/bookmarks", tone: "amber" },
    { key: "applications", label: "My applications", href: "/user/applications", tone: "blue" },
    { key: "messages", label: "Messages", href: "/user/messages", tone: "cyan" },
    { key: "myprofile", label: "My profile", href: "/user/profile", tone: "red" },
  ];
}
