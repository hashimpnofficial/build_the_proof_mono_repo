/**
 * What a builder's profile shows, for the one design every app uses (components/builder-profile-view.tsx).
 * Copies live in proof-builder, public and company; keep them identical (proof-builder/tests/showcase-copies.test.cjs).
 */
const AVAILABILITY_LABEL: Record<string, string> = { OPEN_TO_WORK: "Open to work", OPEN_TO_OFFERS: "Open to offers", NOT_AVAILABLE: "Not available" };

type Awarded = { id: string; type: string; label: string; awardedAt: string; challenge?: { title: string; company: { displayName: string } } | null };
type Entered = { id: string; status: string; winnerRank: number | null; proofTitle: string; challenge: { title: string; company: { displayName: string } } };
/** The public profile (backend getPublicProfile), as far as the page needs it. */
export type ProfileData = {
  username: string; displayName?: string | null; avatarUrl?: string | null; bio: string | null;
  headline: string | null; location: string | null; domain?: string | null; availability?: string | null;
  stats?: { totalViews: number }; followers?: number; following?: number;
  skills: { slug: string; name: string }[]; badges: Awarded[]; challengeHistory: Entered[];
  experience: { id: string; role: string; company: string; startDate: string; endDate: string | null; isCurrent: boolean; description: string | null }[];
  education: { id: string; institution: string; degree: string | null; field?: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean }[];
  socialLinks: { id: string; label: string; url: string }[];
  /** Only there when the builder chose to show them. */
  email?: string | null; phone?: string | null;
};

export type FactKey = "category" | "role" | "location" | "availability";
/** One box in the profile header. Without a value it is the owner's prompt to add one. */
export type ProfileFact = { key: FactKey; label: string; value: string | null; addHref: string };
export type ProfileTab = "work" | "achievements" | "about" | "drafts";

const PROFILE_SETTINGS = "/user/settings?section=profile";

/** The boxes in the profile header. Visitors get the filled ones; the owner also gets the empty ones, to fill in. */
export function profileFacts(profile: Pick<ProfileData, "domain" | "headline" | "location" | "availability">, isOwner: boolean): ProfileFact[] {
  const facts: ProfileFact[] = [
    { key: "category", label: "Category", value: profile.domain ?? null, addHref: "/user/settings?section=preferences" },
    { key: "role", label: "Role", value: profile.headline, addHref: PROFILE_SETTINGS },
    { key: "location", label: "Location", value: profile.location, addHref: PROFILE_SETTINGS },
    { key: "availability", label: "Availability", value: AVAILABILITY_LABEL[profile.availability ?? ""] ?? null, addHref: PROFILE_SETTINGS },
  ];
  return facts.map(fact => ({ ...fact, value: fact.value?.trim() || null })).filter(fact => isOwner || fact.value);
}

/** The sections under the header. An empty Achievements section is not offered. */
export function profileTabs(profile: { badges: readonly unknown[]; challengeHistory: readonly unknown[] }, isOwner: boolean): { key: ProfileTab; label: string }[] {
  return [
    { key: "work", label: "Work" },
    ...(profile.badges.length || profile.challengeHistory.length ? [{ key: "achievements" as const, label: "Achievements" }] : []),
    { key: "about", label: "About" },
    ...(isOwner ? [{ key: "drafts" as const, label: "Drafts" }] : []),
  ];
}
