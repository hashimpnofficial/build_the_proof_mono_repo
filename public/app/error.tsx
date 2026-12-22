"use client";
import Link from "next/link";
import { LostPage } from "@/components/common/lost-page";

/** Only when the menu or footer itself breaks, so it uses neither. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <LostPage kind="broken" home="/" title="Something went off track" text="This page could not be shown. Try again, or go back to the home page.">
    <button type="button" className="btn" onClick={reset}>Try again</button>
    <Link className="btn btn-secondary" href="/">Go to home</Link>
  </LostPage>;
}
