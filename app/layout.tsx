import type { Metadata } from "next";
import "./globals.css";
import { RoleLayout } from "@/components/layout/portal-layouts";

export const metadata: Metadata = { title: "Proof Builder | Build The Proof" };

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><a className="skip-link" href="#main-content">Skip to content</a><RoleLayout>{children}</RoleLayout></body></html>;
}
