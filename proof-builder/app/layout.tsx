import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
import "./chat.css";
import "./live-challenges.css";
import "./live-workspace.css";
import "./canvas.css";
import "./social.css";
import { RoleLayout } from "@/components/layout/portal-layouts";

export const metadata: Metadata = {
  title: { default: "Proof Builder · Build The Proof", template: "%s · Build The Proof" },
  description: "Proof builder workspace for creating and publishing projects with supporting evidence.",
  // These are private workspaces behind sign-in; keep them out of search results.
  robots: { index: false, follow: false },
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <RoleLayout>{children}</RoleLayout>
      </body>
    </html>
  );
}
