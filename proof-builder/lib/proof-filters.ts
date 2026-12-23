/** The filters on Home and Explore. They travel in the address, so See all, a refresh and a shared link keep them. */
export const AVAILABILITY_LABEL = { OPEN_TO_WORK: "Open to work", OPEN_TO_OFFERS: "Open to offers", NOT_AVAILABLE: "Not available" } as const;
export type ProofFilters = { category: string; skills: string[]; role: string; location: string; availability: string };
export const NO_FILTERS: ProofFilters = { category: "", skills: [], role: "", location: "", availability: "" };

/** The same names the server uses, so the page address and the request read alike. */
export function proofFilterParams(filters: ProofFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.category) params.set("skillCategorySlug", filters.category);
  for (const skill of filters.skills) params.append("skillSlug", skill);
  for (const key of ["role", "location", "availability"] as const) if (filters[key].trim()) params.set(key, filters[key].trim());
  return params;
}

export function readProofFilters(params: URLSearchParams): ProofFilters {
  const availability = params.get("availability") ?? "";
  return {
    category: params.get("skillCategorySlug") ?? "", skills: params.getAll("skillSlug"),
    role: params.get("role") ?? "", location: params.get("location") ?? "", availability: availability in AVAILABILITY_LABEL ? availability : "",
  };
}

/** How many filters are in use. Several skills are one filter. */
export const filterCount = (filters: ProofFilters): number => new Set(proofFilterParams(filters).keys()).size;
