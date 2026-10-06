export type PortalRole = "user" | "mentor" | "partner" | "company" | "super-admin";

const rolePaths: Record<PortalRole, string> = {
  user: "/user",
  mentor: "/mentor",
  partner: "/partner",
  company: "/company",
  "super-admin": "/super-admin",
};

const roleAppUrls: Partial<Record<PortalRole, string | undefined>> = {
  user: process.env.NEXT_PUBLIC_PROOF_BUILDER_APP_URL || "https://proof-builder.buildtheproof.in",
  mentor: process.env.NEXT_PUBLIC_MENTOR_APP_URL || "http://localhost:5003",
  partner: process.env.NEXT_PUBLIC_PARTNER_APP_URL || "http://localhost:5004",
  company: process.env.NEXT_PUBLIC_COMPANY_APP_URL || "https://company.buildtheproof.in",
  "super-admin": process.env.NEXT_PUBLIC_ADMIN_APP_URL || "http://localhost:5006",
};

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

export function roleAppHref(role: PortalRole, path = "/dashboard") {
  const rolePath = `${rolePaths[role]}${path.startsWith("/") ? path : `/${path}`}`;
  const appUrl = roleAppUrls[role];
  return appUrl ? joinUrl(appUrl, rolePath) : rolePath;
}

export function publicAppHref(path = "/") {
  const appUrl = process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://buildtheproof.in";
  return joinUrl(appUrl, path);
}
