/** Address rules shared by the Offices page, Post a job and Company profile. */
export const COUNTRIES: Array<[string, string]> = [
  ["IN", "India"], ["US", "United States"], ["GB", "United Kingdom"], ["AE", "United Arab Emirates"], ["SG", "Singapore"],
  ["CA", "Canada"], ["AU", "Australia"], ["DE", "Germany"], ["FR", "France"], ["NL", "Netherlands"],
  ["IE", "Ireland"], ["SA", "Saudi Arabia"], ["ZA", "South Africa"], ["NG", "Nigeria"], ["KE", "Kenya"],
];
/** The list, plus a country saved earlier that is not on it, so opening a form never changes it. */
export const countryOptions = (current: string): Array<[string, string]> => !current || COUNTRIES.some(([code]) => code === current) ? COUNTRIES : [...COUNTRIES, [current, current]];
export const countryName = (code: string): string => COUNTRIES.find(([c]) => c === code)?.[1] ?? code;

export type Address = { addressLine1: string; city: string; country: string };
export type AddressChange = { kind: "none" } | { kind: "error"; message: string } | { kind: "create" | "update"; address: Address };
/** What saving the profile should do with the office address. Clearing a saved one is refused: jobs may point at it. */
export function addressChange(saved: Address | null, typed: Address): AddressChange {
  const address = { addressLine1: typed.addressLine1.trim(), city: typed.city.trim(), country: typed.country };
  const empty = !address.addressLine1 && !address.city;
  if (empty && !saved) return { kind: "none" };
  if (empty) return { kind: "error", message: "To remove an office, use Manage offices." };
  if (!address.addressLine1 || !address.city) return { kind: "error", message: "Add both the street address and the city." };
  if (!saved) return { kind: "create", address };
  return saved.addressLine1 === address.addressLine1 && saved.city === address.city && saved.country === address.country ? { kind: "none" } : { kind: "update", address };
}
