import type { PublicBuilderProfileDto } from "@/types";
import { AVAILABILITY_LABEL } from "./proof-filters";

export type FactKey = "category" | "role" | "location" | "availability";
/** One box in the profile header. Without a value it is the owner's prompt to add one. */
export type ProfileFact = { key: FactKey; label: string; value: string | null; addHref: string };
export type ProfileTab = "work" | "achievements" | "about" | "drafts";

const PROFILE_SETTINGS = "/user/settings?section=profile";

/** The boxes in the profile header. Visitors get the filled ones; the owner also gets the empty ones, to fill in. */
export function profileFacts(profile: Pick<PublicBuilderProfileDto, "domain" | "headline" | "location" | "availability">, isOwner: boolean): ProfileFact[] {
  const facts: ProfileFact[] = [
    { key: "category", label: "Category", value: profile.domain, addHref: "/user/settings?section=preferences" },
    { key: "role", label: "Role", value: profile.headline, addHref: PROFILE_SETTINGS },
    { key: "location", label: "Location", value: profile.location, addHref: PROFILE_SETTINGS },
    { key: "availability", label: "Availability", value: profile.availability && (AVAILABILITY_LABEL[profile.availability] ?? null), addHref: PROFILE_SETTINGS },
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
