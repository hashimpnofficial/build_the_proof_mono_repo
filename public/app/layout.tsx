import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
import "./profile.css";
import { SITE_URL } from "@/lib/server-api";

const description = "Real projects, supporting evidence, and builder portfolios.";

export const metadata: Metadata = {
  // Resolves every relative canonical / social URL below against the real site address.
  metadataBase: new URL(SITE_URL),
  title: { default: "Build The Proof", template: "%s · Build The Proof" },
  description,
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: "Build The Proof", locale: "en_IN", title: "Build The Proof", description, images: ["/images/logo.png"] },
  twitter: { card: "summary", title: "Build The Proof", description, images: ["/images/logo.png"] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
