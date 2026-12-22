import Link from "next/link";
import { LostPage } from "@/components/common/lost-page";
import { publicAppHref } from "@/lib/role-apps";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <LostPage home={publicAppHref("/")} title="We could not find that page" text="The link may be old or have a typing mistake. Your work is safe.">
    <Link className="btn" href="/company/dashboard">Go to dashboard</Link>
    <a className="btn btn-secondary" href={publicAppHref("/")}>Visit Build The Proof</a>
  </LostPage>;
}
