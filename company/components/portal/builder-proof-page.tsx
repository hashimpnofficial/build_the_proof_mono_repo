"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowUpRight, MapPin, Calendar, Briefcase, Grid2X2, Link2, CheckCircle2 } from "@/lib/icons";
import { publicAppHref } from "@/lib/role-apps";
import { useResource } from "@/lib/workspace-api";
import { MediaGallery } from "@/components/media-gallery";
import { VideoLink } from "@/components/proof-video";
import { useBuilderReview, profileHref, type PortfolioProof } from "./portfolio-data";
import { BuilderAvatar, BuilderActions } from "./portfolio-elements";
import { Empty, Feedback, Skeleton } from "./ui";

function projectDates(proof: PortfolioProof) {
  if (proof.durationText) return proof.durationText;
  if (!proof.timelineStart) return null;
  const format = (date: string) => new Date(date).toLocaleDateString("en", { month: "short", year: "numeric" });
  return format(proof.timelineStart) + (proof.timelineEnd ? " – " + format(proof.timelineEnd) : "");
}
export function BuilderProofPage({ builderId, proofId }: { builderId: string; proofId: string }) {
  const review = useBuilderReview(builderId), { profile: p, context } = review;
  const result = useResource<{ data: PortfolioProof }>(review.snapshot ? null : review.base + "/proofs/" + proofId);
  const [shareMessage, setShareMessage] = useState("");
  const proof = review.snapshot ? context?.proofs.find(item => item.id === proofId) : result.data?.data;
  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setShareMessage("Review link copied."); }
    catch { setShareMessage("Could not copy the link. Copy this page’s address to share it."); }
  }
  if (review.result.loading || review.shared.loading || result.loading) return <Skeleton />;
  const back = profileHref(builderId, review.query);
  if (!proof) return <Empty title="Proof unavailable" description={result.error || review.shared.error || "This proof is private, no longer available, or was not shared in this review."} action={<Link className="btn btn-secondary" href={back}>Back to profile</Link>} />;
  const name = p?.name ?? context?.name ?? "Builder", dates = projectDates(proof);
  const outcomes = (proof.keyOutcomes || proof.outcome || "").split(/\n+/).map(line => line.replace(/^[-•]\s*/, "").trim()).filter(Boolean);
  const process = [
    { label: "The challenge", text: proof.challenge },
    { label: "Research & approach", text: proof.approach || proof.methods },
    { label: "Design & implementation", text: proof.solution || proof.contribution },
  ].filter(step => step.text);
  return <article className="builder-proof-page">
    <Link className="portfolio-back" href={back}><ArrowLeft size={17} />Back to profile</Link>
    <Feedback error message={review.error} /><Feedback message={shareMessage} />
    {review.snapshot && <div className="proof-snapshot-notice">Submitted proof snapshot · This is the version shared with your company.</div>}
    <div className="proof-case-layout">
      <aside className="proof-builder-sidebar" aria-label="Project builder">
        <BuilderAvatar name={name} url={p?.avatarUrl} />
        <Link href={back} className="proof-builder-name">{name}</Link>
        {(p?.username || context?.profile?.username) && <p className="subtle">@{p?.username ?? context?.profile?.username}</p>}
        {(p?.headline || context?.profile?.headline) && <p className="subtle">{p?.headline ?? context?.profile?.headline}</p>}
        <ul className="proof-builder-facts">
          {(p?.location || context?.profile?.location) && <li><MapPin size={19} /><span>{p?.location ?? context?.profile?.location}</span></li>}
          {dates && <li><Calendar size={19} /><span>{dates}</span></li>}
          {proof.roleTitle && <li><Briefcase size={19} /><span>{proof.roleTitle}</span></li>}
          {!!proof.tools?.length && <li><Grid2X2 size={19} /><span>{proof.tools.join(", ")}</span></li>}
        </ul>
        <BuilderActions review={review} messageOnly />
      </aside>
      <div className="proof-case-content">
        <header className="proof-case-header"><div><p className="proof-breadcrumb">{review.snapshot ? "Submitted work" : "Workspace"} / Project proof</p><h1>{proof.title}</h1><p className="proof-case-summary">{proof.summary}</p></div><div className="proof-case-actions"><button type="button" className="btn btn-secondary" onClick={() => void share()}><Link2 size={18} />Share</button><BuilderActions review={review} saveOnly />{!review.snapshot && p?.visibility === "PUBLIC" && proof.slug && <a className="btn" href={publicAppHref("/proofs/" + proof.slug)} target="_blank" rel="noreferrer">View on portfolio <ArrowUpRight size={17} /></a>}</div></header>
        {!!proof.skills?.length && <div className="tag-row proof-skill-tags">{proof.skills.map(skill => <span className="skill-tag" key={skill.id}>{skill.name}</span>)}</div>}
        <div className="proof-case-gallery">{proof.files.length ? <MediaGallery files={proof.files} /> : <p className="subtle">No evidence attached.</p>}</div>
        {outcomes.length > 0 && <section className="proof-key-results"><h2>Key results</h2><div className="proof-outcome-grid">{outcomes.map((outcome, index) => <div className="proof-outcome" key={index}><span><CheckCircle2 size={22} /></span><p>{outcome}</p></div>)}</div></section>}
        <div className="proof-story-layout"><section className="proof-overview"><h2>Project overview</h2><p className="preview-prose">{proof.description || "The builder has not added an overview for this proof."}</p>{proof.challenge && <div className="proof-goal"><h3>Project goal</h3><p><CheckCircle2 size={18} />{proof.challenge}</p></div>}
          {proof.contentBlocks?.filter(block => block.type === "heading" || block.type === "text" || (block.type === "video" && !block.objectId && block.url)).map(block => block.type === "heading" ? <h3 key={block.id}>{block.value}</h3> : block.type === "video" ? <VideoLink key={block.id} url={block.url!} caption={block.caption} /> : <p className="preview-prose" key={block.id}>{block.value}</p>)}
        </section><section className="proof-process"><h2>Process and approach</h2>{process.length ? <ol>{process.map(step => <li key={step.label}><h3>{step.label}</h3><p className="preview-prose">{step.text}</p></li>)}</ol> : <p className="subtle">The builder has not added process notes yet.</p>}</section></div>
      </div>
    </div>
  </article>;
}
