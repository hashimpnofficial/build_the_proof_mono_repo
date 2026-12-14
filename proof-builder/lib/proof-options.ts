/**
 * The choices offered in the proof editor's "Basics and context" step.
 *
 * Proof type is stored as a code (the server checks it against the same list). Older proofs carry
 * codes from the first editor (PROJECT, CASE_STUDY…); those still display, they just aren't offered.
 * Client or context is stored as the label itself, so pages that show it need no lookup.
 */
export const PROOF_TYPES = [
  { value: "DOCUMENT", label: "Document" },
  { value: "PRESENTATION", label: "Presentation (PPT)" },
  { value: "IMAGE", label: "Image" },
  { value: "VIDEO", label: "Video" },
  { value: "AUDIO", label: "Audio" },
  { value: "CODE_REPOSITORY", label: "Code / repository" },
  { value: "WEBSITE", label: "Website / live demo" },
  { value: "DATA_ANALYTICS", label: "Data / analytics" },
  { value: "OTHER", label: "Other" },
] as const;

const LEGACY_TYPES: Record<string, string> = {
  PROJECT: "Project", CASE_STUDY: "Case study", DESIGN_SYSTEM: "Design system", CAMPAIGN: "Campaign", RESEARCH: "Research",
};

export function proofTypeLabel(value: string | null | undefined): string {
  if (!value) return "";
  return PROOF_TYPES.find(type => type.value === value)?.label ?? LEGACY_TYPES[value] ?? value;
}

export const CLIENT_CONTEXTS = ["Personal project", "Client company", "Hackathon", "Volunteer"] as const;
export const OTHER_CONTEXT = "Other";

/** Which option a stored client/context value belongs to: one of the list, "Other" for free text, or none. */
export function contextChoice(value: string | null | undefined): string {
  const text = value?.trim() ?? "";
  if (!text) return "";
  return (CLIENT_CONTEXTS as readonly string[]).find(option => option.toLowerCase() === text.toLowerCase()) ?? OTHER_CONTEXT;
}
