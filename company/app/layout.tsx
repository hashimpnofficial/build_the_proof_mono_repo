import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./workspace.css";
import "./chat.css";
import "./portfolio.css";
import { RoleLayout } from "@/components/layout/portal-layouts";

const inter = localFont({src:"./fonts/geist-latin.woff2",variable:"--font-geist",display:"swap"});

export const metadata: Metadata = {
  title: { default: "Company Portal · Build The Proof", template: "%s · Build The Proof" },
  description: "Company workspace for candidate discovery and evidence-based evaluations.",
  // These are private workspaces behind sign-in; keep them out of search results.
  robots: { index: false, follow: false },
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <RoleLayout>{children}</RoleLayout>
      </body>
    </html>
  );
}
