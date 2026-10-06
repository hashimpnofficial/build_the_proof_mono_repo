export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function badgeClass(value: string) {
  const slug = value.toLowerCase().replaceAll(" ", "-");
  if (value === "Mentor Verified") return "badge badge-mentor";
  if (["Published", "Valid", "Paid", "Paid Out", "Approved", "Verified", "Active", "Complete"].includes(value)) return `badge badge-success badge-${slug}`;
  if (["Rejected", "Revoked", "Overdue", "Changes Requested", "Suspended", "Failed"].includes(value)) return `badge badge-danger badge-${slug}`;
  if (["Pending", "Pending Approval", "Payout Pending", "Due Soon", "Unclaimed 24h+", "In progress"].includes(value)) return `badge badge-warning badge-${slug}`;
  if (["Under Review", "Generating"].includes(value)) return `badge badge-info badge-${slug}`;
  return `badge badge-${slug}`;
}

export function titleFromSlug(slug: string) {
  return slug.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export function formatEnumLabel(value: string) {
  return value
    .split("_")
    .map((word, index) => (index === 0 ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()))
    .join(" ");
}
