export function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function badgeClass(value: string) {
  const slug = value.toLowerCase().replaceAll(" ", "-").replaceAll("_", "-");
  if (["Winner", "WINNER"].includes(value)) return `badge badge-success badge-winner`;
  if (["Finalist", "FINALIST"].includes(value)) return `badge badge-info badge-finalist`;
  if (["Published", "Valid", "Approved", "Active", "Complete"].includes(value)) return `badge badge-success badge-${slug}`;
  if (["Rejected", "Revoked", "Overdue", "Suspended", "Failed"].includes(value)) return `badge badge-danger badge-${slug}`;
  if (["Pending", "Due Soon"].includes(value)) return `badge badge-warning badge-${slug}`;
  if (["Under Review", "UNDER_REVIEW", "In Progress"].includes(value)) return `badge badge-info badge-${slug}`;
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
