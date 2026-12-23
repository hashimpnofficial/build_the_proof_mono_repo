/** The search on Find Talent, kept in the address so a refresh, a shared link and Back all return to the same list. */
export const AVAILABILITY_LABEL = { OPEN_TO_WORK: "Open to work", OPEN_TO_OFFERS: "Open to offers", NOT_AVAILABLE: "Not available" } as const;
export type TalentFilters = { category: string; skill: string; role: string; location: string; availability: string };
export type TalentSearch = TalentFilters & { q: string; sort: string };
export const NO_FILTERS: TalentSearch = { q: "", category: "", skill: "", role: "", location: "", availability: "", sort: "publishedAt" };
const KEYS = Object.keys(NO_FILTERS) as (keyof TalentSearch)[];
const ALLOWED: Partial<Record<keyof TalentSearch, string[]>> = { availability: Object.keys(AVAILABILITY_LABEL), sort: ["publishedAt", "views"] };

export function readTalentSearch(params: URLSearchParams): TalentSearch {
  const search = { ...NO_FILTERS };
  for (const key of KEYS) {
    const value = params.get(key);
    if (value && (ALLOWED[key]?.includes(value) ?? true)) search[key] = value;
  }
  return search;
}
export function talentParams(search: TalentSearch): string {
  return new URLSearchParams(KEYS.filter(key => search[key] !== NO_FILTERS[key]).map(key => [key, search[key]])).toString();
}
export const isFiltered = (f: TalentFilters) => Boolean(f.category || f.skill || f.role || f.location || f.availability);

/** A proof's page remembers the list it was opened from. */
export function proofFromTalent(builderId: string, proofId: string, search: TalentSearch): string {
  const filters = talentParams(search);
  return `/company/builders/${builderId}/proofs/${proofId}?${new URLSearchParams({ from: "talent", ...(filters ? { filters } : {}) })}`;
}
export const proofFromSaved = (builderId: string, proofId: string) => `/company/builders/${builderId}/proofs/${proofId}?from=saved-talent`;
export function backToTalent(params: URLSearchParams): { href: string; label: string } | null {
  if (params.get("from") === "saved-talent") return { href: "/company/saved-talent", label: "Back to Saved Talent" };
  if (params.get("from") !== "talent") return null;
  const filters = talentParams(readTalentSearch(new URLSearchParams(params.get("filters") ?? "")));
  return { href: "/company/talent" + (filters ? "?" + filters : ""), label: "Back to Find Talent" };
}
