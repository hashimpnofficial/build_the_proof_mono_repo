"use client";
import { usePathname } from "next/navigation";
import { PortalShell } from "./portal-shell";
export function RoleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return pathname.startsWith("/company") ? <PortalShell>{children}</PortalShell> : <>{children}</>;
}
