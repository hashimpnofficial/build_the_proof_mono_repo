/* eslint-disable @next/next/no-img-element -- Authorized private images use signed URLs. */
"use client";
import Link from "next/link";
import { Bookmark, Send, FileText, ArrowRight } from "@/lib/icons";
import { canRecruit } from "@/lib/workspace";
import { isImage } from "@/components/media-gallery";
import { proofHref, type PortfolioProof, type useBuilderReview } from "./portfolio-data";

export function BuilderAvatar({ name, url }: { name: string; url?: string | null }) {
  return <div className="portfolio-avatar">{url ? <img src={url} alt={name} /> : <span aria-label={name}>{name.split(" ").map(n => n[0]).slice(0, 2).join("")}</span>}</div>;
}
export function BuilderActions({ review, messageOnly = false, saveOnly = false }: { review: ReturnType<typeof useBuilderReview>; messageOnly?: boolean; saveOnly?: boolean }) {
  if (!review.profile || !canRecruit(review.company)) return null;
  return <div className="portfolio-actions actions">
    {!messageOnly && <button type="button" className="btn btn-secondary" disabled={review.busy} aria-pressed={review.profile.saved} onClick={() => void review.save()}><Bookmark size={18} />{review.profile.saved ? "Saved talent" : "Save talent"}</button>}
    {!saveOnly && <button type="button" className="btn" disabled={review.busy} onClick={() => void review.message()}><Send size={18} />Message</button>}
  </div>;
}
export function ProjectCard({ proof, builderId, query, snapshot = false }: { proof: PortfolioProof; builderId: string; query: string; snapshot?: boolean }) {
  const image = proof.thumbnailUrl ?? proof.files.find(isImage)?.url;
  return <Link className="portfolio-project-card" href={proofHref(builderId, proof.id, query, snapshot)} aria-label={"Open " + proof.title}>
    <div className="portfolio-project-meta"><span>{snapshot ? "Submitted work" : "Workspace"} / Project proof</span><span><FileText size={15} />{proof.files.length}<span className="sr-only"> evidence files</span></span></div>
    <h2>{proof.title}</h2><p className="portfolio-project-summary">{proof.summary || "Explore the project and its supporting evidence."}</p>
    <div className="portfolio-project-image">{image ? <img src={image} alt="" loading="lazy" /> : <div className="portfolio-image-placeholder"><FileText size={32} /><p>{proof.challenge || proof.description || "Project evidence and documented decisions"}</p></div>}</div>
    <span className="portfolio-project-link">View project <ArrowRight size={18} /></span>
  </Link>;
}
