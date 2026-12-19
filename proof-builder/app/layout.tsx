import type { Metadata } from "next";
import "./globals.css"; // first: declares the cascade-layer order
import "./typography.css";
import "./fonts.css";
import "./chat.css";
import "./live-challenges.css";
import "./live-workspace.css";
import "./canvas.css";
import "./social.css";
import "./workspace.css";
import "./auth.css";
import "./auth-frame.css";
import { ThemeRoot } from "@/components/layout/theme-root";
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
        <ThemeRoot>
          <RoleLayout>{children}</RoleLayout>
        </ThemeRoot>
      </body>
    </html>
  );
}
