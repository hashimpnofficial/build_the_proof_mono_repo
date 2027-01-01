import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
import "./typography.css";
import "./workspace.css";
import "./chat.css";
import "./portfolio.css";
import "./canvas.css";
import "./hiring.css";
import "./work.css";
import "./applications.css";
import "./auth.css";
import "./auth-frame.css";
import "./profile.css";
import { RoleLayout } from "@/components/layout/portal-layouts";

export const metadata: Metadata = {
  title: { default: "Company Portal · Build The Proof", template: "%s · Build The Proof" },
  description: "Company workspace for candidate discovery and evidence-based evaluations.",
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
