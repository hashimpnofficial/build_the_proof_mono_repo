import Link from "next/link";
import { LostPage } from "@/components/common/lost-page";
import { PublicFooter, PublicHeader } from "@/components/layout/public-shell";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <>
    <PublicHeader/>
    <LostPage title="We could not find that page" text="It may have moved, or its owner may have taken it down. Try one of these instead.">
      <Link className="btn" href="/proofs">Explore proofs</Link>
      <Link className="btn btn-secondary" href="/company-directory">Find companies</Link>
      <Link className="btn btn-secondary" href="/">Go to home</Link>
    </LostPage>
    <PublicFooter/>
  </>;
}
