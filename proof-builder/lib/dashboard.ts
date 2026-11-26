/** Pure decisions behind the builder home page, kept out of the component so they can be tested. */
export type Stats = { statusCounts: Record<string, number>; applications: number } | null;
export type Tone = "blue" | "amber" | "green" | "red" | "violet" | "cyan";
export type Shortcut = { key: string; label: string; href: string; tone: Tone; live?: boolean };

const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + (b || 0), 0);

/** Zeros are noise for a new builder, and a failed load must not pretend to be zero. */
export function showNumbers(stats: Stats): boolean {
  return Boolean(stats) && (sum(stats!.statusCounts) > 0 || stats!.applications > 0);
}

export function numbers(stats: NonNullable<Stats>): { label: string; value: number }[] {
  const c = stats.statusCounts;
  return [
    { label: "Total proofs", value: sum(c) },
    { label: "Published", value: (c.PUBLISHED ?? 0) + (c.FEATURED ?? 0) },
    { label: "Applications", value: stats.applications },
    { label: "Drafts", value: c.DRAFT ?? 0 },
  ];
}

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

/** The round shortcuts under the hero search. `companies.href` is a public-app path; the page wraps it. */
export function builderShortcuts(o: { live: boolean; strength: number | null }): Shortcut[] {
  const list: Shortcut[] = [
    { key: "create", label: "Create proof", href: "/user/proofs/new", tone: "blue" },
    { key: "challenge", label: "Take a challenge", href: "/user/challenges", tone: "amber", live: o.live },
    { key: "opportunities", label: "Opportunities", href: "/user/opportunities", tone: "green" },
    { key: "companies", label: "Find companies", href: "/company-directory", tone: "violet" },
    { key: "bookmarks", label: "Bookmarks", href: "/user/bookmarks", tone: "cyan" },
  ];
  if (o.strength !== null && o.strength < 100) list.push({ key: "profile", label: "Complete profile", href: "/user/settings", tone: "red" });
  return list;
}
