"use client";
import Link from "next/link";
import { publicAppHref } from "@/lib/role-apps";
import type { User } from "@/types";

export function OnboardingFlow({ profile }: { profile: User }) {
  return <section className="container page-section" style={{maxWidth:500,margin:"40px auto"}}><div className="card card-pad">
    <h1>Complete your company account</h1>
    <p className="subtle">Welcome, {profile.name}. Finish your company details to create your workspace. If you were invited to a team, open the invitation link from your email.</p>
    <Link className="btn" href={publicAppHref("/signup?role=COMPANY_USER")}>Continue setup</Link>
  </div></section>;
}
