export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function badgeClass(value: string) {
  const slug = value.toLowerCase().replaceAll(" ", "-").replaceAll("_", "-");
  if (["Winner", "WINNER"].includes(value)) return `badge badge-success badge-winner`;
  if (["Finalist", "FINALIST"].includes(value)) return `badge badge-info badge-finalist`;
  if (["Published", "Valid", "Approved", "PUBLISHED", "FEATURED", "Featured", "Active", "Complete", "HIRED", "Hired"].includes(value)) return `badge badge-success badge-${slug}`;
  if (["Rejected", "REJECTED", "Revoked", "Overdue", "Suspended", "Failed", "ARCHIVED", "Archived", "WITHDRAWN", "Withdrawn"].includes(value)) return `badge badge-danger badge-${slug}`;
  if (["Pending", "Due Soon", "DRAFT", "Draft"].includes(value)) return `badge badge-warning badge-${slug}`;
  if (["Under Review", "UNDER_REVIEW", "In Progress", "SUBMITTED", "Submitted", "INTERVIEW", "Interview", "SHORTLISTED", "Shortlisted", "APPLIED", "Applied"].includes(value)) return `badge badge-info badge-${slug}`;
  return `badge badge-${slug}`;
}

export function titleFromSlug(slug: string) {
  return slug.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

// "UNDER_REVIEW" -> "Under review" — every real backend enum this app
// renders (ProofStatus, ApplicationStage, OpportunityType, ...) comes back
// SCREAMING_SNAKE_CASE; nothing in the UI should show that verbatim.
export function formatEnumLabel(value: string) {
  return value
    .split("_")
    .map((word, index) => (index === 0 ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()))
    .join(" ");
}
