"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LostPage } from "@/components/common/lost-page";
import { publicAppHref } from "@/lib/role-apps";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const inside = usePathname().startsWith("/company");
  return <LostPage kind="broken" inside={inside} home={inside ? undefined : publicAppHref("/")} title="Something went off track" text="This page could not be shown. What you saved before is safe. Try again, or go back to your dashboard.">
    <button type="button" className="btn" onClick={reset}>Try again</button>
    <Link className="btn btn-secondary" href="/company/dashboard">Go to dashboard</Link>
  </LostPage>;
}
