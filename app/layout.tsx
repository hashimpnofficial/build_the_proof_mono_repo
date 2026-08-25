import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Build The Proof", template: "%s · Build The Proof" },
  description: "Verified real-world work, not self-reported claims.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><a className="skip-link" href="#main-content">Skip to content</a>{children}</body>
    </html>
  );
}
