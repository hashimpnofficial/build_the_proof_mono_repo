export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function badgeClass(value: string) {
  const slug = value.toLowerCase().replaceAll(" ", "-").replaceAll("_", "-");
  if (value === "Mentor Verified") return "badge badge-mentor";
  if (["Published", "Valid", "Paid", "Paid Out", "Approved", "Verified", "PUBLISHED", "FEATURED", "Featured", "Active", "Complete", "HIRED", "Hired", "OFFER", "Offer"].includes(value)) return `badge badge-success badge-${slug}`;
  if (["Rejected", "REJECTED", "Revoked", "Overdue", "Changes Requested", "REVISION_REQUESTED", "Revision requested", "Suspended", "Failed", "ARCHIVED", "Archived"].includes(value)) return `badge badge-danger badge-${slug}`;
  if (["Pending", "Pending Approval", "Payout Pending", "Due Soon", "Unclaimed 24h+", "In progress", "DRAFT", "Draft"].includes(value)) return `badge badge-warning badge-${slug}`;
  if (["Under Review", "UNDER_REVIEW", "Generating", "SUBMITTED", "Submitted", "PROOF_REVIEW", "ASSESSMENT", "INTERVIEW", "SHORTLISTED", "QUALIFIED", "APPLIED"].includes(value)) return `badge badge-info badge-${slug}`;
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
