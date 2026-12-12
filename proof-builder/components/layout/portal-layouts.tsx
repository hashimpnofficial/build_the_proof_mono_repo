"use client";
import { usePathname } from "next/navigation";
import { PortalShell } from "./portal-shell";

/** The workspace shell brings its own skip link; sign-in pages keep the plain one. */
export function RoleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/user")) return <PortalShell>{children}</PortalShell>;
  return <><a className="skip-link" href="#main-content">Skip to content</a>{children}</>;
}
