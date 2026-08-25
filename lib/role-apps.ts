export type PortalRole = "user" | "mentor" | "partner" | "company" | "super-admin";

const rolePaths: Record<PortalRole, string> = {
  user: "/user",
  mentor: "/mentor",
  partner: "/partner",
  company: "/company",
  "super-admin": "/super-admin",
};

const roleAppUrls: Partial<Record<PortalRole, string | undefined>> = {
  user: process.env.NEXT_PUBLIC_PROOF_BUILDER_APP_URL,
  mentor: process.env.NEXT_PUBLIC_MENTOR_APP_URL,
  partner: process.env.NEXT_PUBLIC_PARTNER_APP_URL,
  company: process.env.NEXT_PUBLIC_COMPANY_APP_URL,
  "super-admin": process.env.NEXT_PUBLIC_ADMIN_APP_URL,
};

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

export function roleAppHref(role: PortalRole, path = "/dashboard") {
  const rolePath = `${rolePaths[role]}${path.startsWith("/") ? path : `/${path}`}`;
  const appUrl = roleAppUrls[role];
  if (!appUrl && process.env.NODE_ENV !== "production") {
    console.warn(`roleAppHref("${role}"): app URL env var is not set, falling back to a same-origin relative path that will 404.`);
  }
  return appUrl ? joinUrl(appUrl, rolePath) : rolePath;
}

export function publicAppHref(path = "/") {
  const appUrl = process.env.NEXT_PUBLIC_PUBLIC_APP_URL;
  if (!appUrl && process.env.NODE_ENV !== "production") {
    console.warn("publicAppHref(): NEXT_PUBLIC_PUBLIC_APP_URL is not set, falling back to a same-origin relative path that will 404.");
  }
  return appUrl ? joinUrl(appUrl, path) : path;
}
