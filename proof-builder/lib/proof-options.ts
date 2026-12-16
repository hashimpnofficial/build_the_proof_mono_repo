import { proofTypeLabel } from "./proof-blocks";

export { proofTypeLabel };

/**
 * The choices offered in the proof editor's Publish panel.
 *
 * Proof type is stored as a code (the server checks it against the same list). Older proofs carry
 * codes from the first editor (PROJECT, CASE_STUDY…); those still display, they just aren't offered.
 * Client or context is stored as the label itself, so pages that show it need no lookup.
 */
export const PROOF_TYPES = ["DOCUMENT", "PRESENTATION", "IMAGE", "VIDEO", "AUDIO", "CODE_REPOSITORY", "WEBSITE", "DATA_ANALYTICS", "OTHER"]
  .map(value => ({ value, label: proofTypeLabel(value) }));

export const CLIENT_CONTEXTS = ["Personal project", "Client company", "Hackathon", "Volunteer"] as const;
export const OTHER_CONTEXT = "Other";

/** Which option a stored client/context value belongs to: one of the list, "Other" for free text, or none. */
export function contextChoice(value: string | null | undefined): string {
  const text = value?.trim() ?? "";
  if (!text) return "";
  return (CLIENT_CONTEXTS as readonly string[]).find(option => option.toLowerCase() === text.toLowerCase()) ?? OTHER_CONTEXT;
}
