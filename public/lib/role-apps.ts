export type PortalRole = "user" | "company";

const rolePaths: Record<PortalRole, string> = {
  user: "/user",
  company: "/company",
};

// Production hosts are the fallback so a missing env var can never leave a localhost or
// misspelled address in the shipped bundle. Local development sets the NEXT_PUBLIC_* values.
const roleAppUrls: Record<PortalRole, string> = {
  user: process.env.NEXT_PUBLIC_PROOF_BUILDER_APP_URL || "https://builder.buildtheproof.in",
  company: process.env.NEXT_PUBLIC_COMPANY_APP_URL || "https://company.buildtheproof.in",
};

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

export function roleAppHref(role: PortalRole, path = "/dashboard") {
  const rolePath = `${rolePaths[role]}${path.startsWith("/") ? path : `/${path}`}`;
  return joinUrl(roleAppUrls[role], rolePath);
}

export function publicAppHref(path = "/") {
  const appUrl = process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://buildtheproof.in";
  return joinUrl(appUrl, path);
}
