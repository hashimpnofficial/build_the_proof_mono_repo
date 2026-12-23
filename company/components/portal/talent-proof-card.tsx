/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { Eye, FileText } from "@/lib/icons";
import type { TalentProof } from "@/lib/workspace-api";
import { profileHref } from "./portfolio-data";

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** A proof on Find Talent, laid out like the builder app's Explore card: the work, who made it, the title. */
export function TalentProofCard({ proof, href }: { proof: TalentProof; href: string }) {
  const { id, displayName, avatarUrl } = proof.owner;
  return (
    <article className="talent-proof">
      <Link className="talent-proof-cover" href={href} tabIndex={-1} aria-hidden="true">{proof.thumbnailUrl ? <img src={proof.thumbnailUrl} alt="" loading="lazy" /> : <FileText size={30} />}</Link>
      <div className="talent-proof-by">
        <Link href={profileHref(id)}><span className="avatar" aria-hidden="true">{avatarUrl ? <img src={avatarUrl} alt="" /> : displayName.slice(0, 1)}</span><span className="talent-proof-name">{displayName}</span></Link>
        <span className="talent-proof-views"><Eye size={14} aria-hidden="true" />{compact(proof.metrics.views)}<span className="talent-hidden"> views</span></span>
      </div>
      <h3><Link href={href}>{proof.title}</Link></h3>
      {proof.skillCategory && <span className="skill-tag">{proof.skillCategory.name}</span>}
    </article>
  );
}
