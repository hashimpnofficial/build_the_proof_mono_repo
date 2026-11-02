"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, FileText, Star, MapPin, Link2, Grid2X2 } from "@/lib/icons";
import { usePagedCollection } from "@/lib/workspace-api";
import { Empty, Feedback, Skeleton } from "./ui";
import { useBuilderReview, type PortfolioProof } from "./portfolio-data";
import { BuilderAvatar, BuilderActions, ProjectCard } from "./portfolio-elements";

export function BuilderProfilePage({ builderId }: { builderId: string }) {
  const review = useBuilderReview(builderId), { profile: p, context } = review;
  const [tab, setTab] = useState("proofs");
  const proofs = usePagedCollection<PortfolioProof>(review.base + "/proofs?limit=12&featured=" + (tab === "featured" ? "true" : "false"), Boolean(p));
  if (review.result.loading || review.shared.loading) return <Skeleton />;
  if (!p && !context) return <Empty title="Builder profile unavailable" description={review.shared.error || review.result.error || "This profile is private or no longer available."} action={<Link className="btn btn-secondary" href="/company/talent">Back to talent</Link>} />;
  const name = p?.name ?? context!.name;
  const links = p?.socialLinks.filter(link => /^https?:\/\//.test(link.url)) ?? [];
  function projects(items: PortfolioProof[], snapshot = false) {
    return <div className="portfolio-project-grid">{items.map(proof => <ProjectCard key={proof.id} proof={proof} builderId={builderId} query={review.query} snapshot={snapshot} />)}</div>;
  }
  return <div className="builder-portfolio">
    <Feedback error message={review.error} />
    <section className="portfolio-hero-shell">
      <Link className="portfolio-back" href="/company/talent"><ArrowLeft size={17} />Find talent</Link>
      <header className="portfolio-hero">
        <BuilderAvatar name={name} url={p?.avatarUrl} />
        <div className="portfolio-identity">
          <div className="portfolio-name-row"><div><p className="subtle">@{p?.username ?? context?.profile?.username ?? "builder"}</p><h1>{name}</h1></div><BuilderActions review={review} /></div>
          {p && <div className="portfolio-stats">
            <div><span className="portfolio-stat-icon"><FileText size={23} /></span><span><strong>{p.proofCount}</strong>published proofs</span></div>
            <div><span className="portfolio-stat-icon featured"><Star size={23} /></span><span><strong>{p.featuredCount}</strong>featured</span></div>
            <div><span className="portfolio-stat-icon"><Grid2X2 size={23} /></span><span><strong>{p.skills.length}</strong>skills</span></div>
          </div>}
          {(p?.headline || context?.profile?.headline) && <h2 className="portfolio-headline">{p?.headline ?? context?.profile?.headline}</h2>}
          <p className="portfolio-bio">{p?.bio ?? context?.profile?.bio}</p>
          <div className="portfolio-links">{(p?.location || context?.profile?.location) && <span><MapPin size={18} />{p?.location ?? context?.profile?.location}</span>}{links.map(link => <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={18} />{link.label} ↗</a>)}</div>
        </div>
      </header>
    </section>
    {context && <section className="shared-work"><div className="panel-head"><div><h2>Submitted proof snapshots</h2><p className="subtle">Work shared with your company at submission time.</p></div><Link className="btn btn-secondary" href={context.sourceHref}>Back to review</Link></div>{projects(context.proofs, true)}</section>}
    {!p && <p className="feedback">The current portfolio is unavailable. You can review the work shared with your company above.</p>}
    {p && <><nav className="portfolio-tabs" aria-label="Builder portfolio sections">{[["proofs", "Proofs"], ["featured", "Featured"], ["about", "About"]].map(([key, label]) => <button key={key} type="button" aria-current={tab === key ? "page" : undefined} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>)}</nav>
      {tab === "about" ? <div className="portfolio-about"><section><h2>Skills</h2><div className="tag-row">{p.skills.map(skill => <span className="skill-tag" key={skill.id}>{skill.name}</span>)}</div><h2>Experience</h2>{p.experience.length ? p.experience.map(entry => <div className="portfolio-about-entry" key={entry.id}><h3>{entry.role}</h3><p>{entry.company}</p><p className="subtle">{entry.description}</p></div>) : <p className="subtle">No experience provided.</p>}</section><section><h2>Education</h2>{p.education.length ? p.education.map(entry => <div className="portfolio-about-entry" key={entry.id}><h3>{entry.institution}</h3><p>{entry.degree}</p></div>) : <p className="subtle">No education provided.</p>}{(p.email || p.phone) && <><h2>Contact</h2>{p.email && <p>{p.email}</p>}{p.phone && <p>{p.phone}</p>}</>}</section></div> : <><Feedback error message={proofs.error} />{proofs.loading ? <Skeleton /> : proofs.items.length ? projects(proofs.items) : <Empty title={tab === "featured" ? "No featured work yet" : "No published proofs yet"} description="Published work will appear here." />}{proofs.cursor && <button type="button" className="btn btn-secondary load-more" disabled={proofs.busy} onClick={proofs.more}>Load more proofs</button>}</>}
    </>}
  </div>;
}
