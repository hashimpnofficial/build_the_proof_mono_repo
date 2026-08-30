"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BarChart3, BriefcaseBusiness, Check, Copy, Eye, ExternalLink, FileCheck2, FileText, Heart, Mail, MapPin, Phone, Search, ShieldCheck, Target, UploadCloud } from "lucide-react";
import { LoadingSkeleton, VerificationBadge } from "@/components/common";
import { getPublicBuilderProfile, getPublicBuilderProofs, getPublicProofBySlug, listPublicProofs, recordProofView } from "@/lib/api/public-data";
import { roleAppHref } from "@/lib/role-apps";
import type { ProofContentBlock, PublicBuilderProfileDto, PublicProofDto } from "@/types";

export function HomePage() {
  const [proofs, setProofs] = useState<PublicProofDto[]>([]);

  useEffect(() => {
    let cancelled = false;
    listPublicProofs().then((page) => { if (!cancelled) setProofs(page.items); });
    return () => { cancelled = true; };
  }, []);

  return <main id="main-content">
    <PageHero eyebrow="Evidence over claims" title="Your work should speak louder than your resume." text="Publish real work and carry proof of skill that anyone can inspect — no gatekeeping review queue, no waiting.">
      <div className="actions" style={{ marginTop: 26 }}><Link className="btn btn-accent" href="/signup">Get started <ArrowRight size={17}/></Link><Link className="btn btn-secondary" href="/proofs">Browse proofs</Link></div>
    </PageHero>
    <section className="page-section"><div className="container"><div className="section-head"><div><div className="eyebrow">Why proof</div><h2>Claims are easy. Evidence is useful.</h2></div><p className="subtle" style={{ maxWidth: 460 }}>Build The Proof connects builder profiles to public, inspectable proof pages.</p></div><div className="grid grid-3"><Feature icon={FileText} title="Beyond a resume" text="Show the decisions, artifacts, and outcomes behind a skill."/><Feature icon={ShieldCheck} title="Instantly public" text="A complete proof publishes the moment you submit it — no waiting on a reviewer."/><Feature icon={Target} title="Built for hiring" text="Companies search by skill and inspect the actual work, not just a claim."/></div></div></section>
    <section className="page-section"><div className="container"><div className="section-head"><div><div className="eyebrow">Featured evidence</div><h2>Work worth inspecting.</h2></div><Link href="/proofs" className="btn btn-secondary">Browse proofs</Link></div><div className="grid grid-3">{proofs.slice(0,3).map((proof) => <RealProofCard proof={proof} key={proof.id}/>)}</div><EmptyWhen items={proofs} title="No published proofs yet"/></div></section>
  </main>;
}

export function HowItWorksPage() {
  return <main id="main-content"><PageHero eyebrow="How it works" title="Publish real work. It's public the moment you submit it." text="No pending review queue — a complete proof goes live immediately, and stays accountable to platform moderation afterward."/><section className="page-section compact"><div className="container flow-grid"><FlowCard icon={UploadCloud} title="Showcase flow" badge="Verified" text="Upload existing work, describe your contribution, and publish instantly." steps={["Add project details and skills", "Attach evidence — files or links", "Submit to publish immediately", "Keep editing it any time"]}/><FlowCard dark icon={ShieldCheck} title="Trust and moderation" badge="Admin reviewed" text="Publishing is instant, but not unaccountable — an admin can take down a proof that doesn't hold up." steps={["Proofs are public on submit", "Anyone can inspect the evidence", "Admins can take down bad-faith proofs", "A taken-down proof can be reinstated"]}/></div></section><CTA/></main>;
}

export function ProofsPage() {
  const [items, setItems] = useState<PublicProofDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    listPublicProofs(query.trim().length >= 2 ? { q: query.trim() } : {})
      .then((page) => { if (!cancelled) setItems(page.items); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query]);

  return <main id="main-content"><PageHero eyebrow="Public proof directory" title="Search the work, not the claims." text="Every result is verified, inspectable, and linked to a public profile."/><section className="page-section compact"><div className="container"><FilterRow query={query} setQuery={setQuery}/>{!loading && <p className="subtle">Showing {items.length} verified proofs</p>}<div className="grid grid-3">{items.map((proof) => <RealProofCard proof={proof} key={proof.id}/>)}</div>{!loading && <EmptyWhen items={items} title="No verified proofs yet"/>}</div></section></main>;
}

export function ProofDetailPage({ slug }: { slug: string }) {
  const [proof, setProof] = useState<PublicProofDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getPublicProofBySlug(slug)
      .then((result) => {
        if (cancelled) return;
        setProof(result);
        recordProofView(slug);
      })
      .catch(() => { if (!cancelled) setProof(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) return <main id="main-content" className="container page-section"><LoadingSkeleton/></main>;
  if (!proof) return <NotFoundCard/>;
  return <main id="main-content"><section className="page-section compact"><div className="container detail-grid"><article><div className="eyebrow">{proof.skills[0]?.name ?? "Proof"}</div><h1 className="page-title">{proof.title}</h1><p className="lede">{proof.summary}</p><div className="actions"><VerificationBadge value={proof.status}/>{proof.verifiedAt && <span className="tiny">Verified {new Date(proof.verifiedAt).toLocaleDateString()}</span>}</div><Panel title="About this work">
    {proof.contentBlocks && proof.contentBlocks.length > 0 ? (
      <div className="proof-blocks stack" style={{ marginBottom: 24 }}>
        {proof.contentBlocks.map((block: ProofContentBlock) => (
          <div key={block.id} className="proof-block">
            {block.type === "heading" && <h3 style={{ marginTop: 24 }}>{block.value}</h3>}
            {block.type === "text" && <p style={{ whiteSpace: "pre-wrap" }} className="subtle">{block.value}</p>}
            {block.type === "image" && (
              <figure style={{ margin: 0, marginTop: 16, marginBottom: 16 }}>
                <img src={block.url} alt={block.caption || "Image"} style={{ maxWidth: "100%", borderRadius: "var(--radius)" }} />
                {block.caption && <figcaption className="tiny subtle" style={{ marginTop: 8, textAlign: "center" }}>{block.caption}</figcaption>}
              </figure>
            )}
          </div>
        ))}
      </div>
    ) : (
      <p className="subtle">{proof.description}</p>
    )}
  <div className="tag-row">{proof.skills.map((skill) => <span className="tag" key={skill.id}>{skill.name}</span>)}</div><div className="actions" style={{ marginTop: 18 }}><button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(location.href)}><Copy size={15}/> Copy link</button></div></Panel><Panel title="Files and links"><div className="stack">{proof.files.map((file) => <FileRow key={file.id} name={file.label || (file.kind === "LINK" ? "Link" : "File")} meta={file.kind} href={file.objectId ? undefined : undefined}/>)}</div><EmptyWhen items={proof.files} title="No files attached"/></Panel></article><aside className="stack"><div className="card card-pad"><div className="person"><span className="avatar avatar-lg">{(proof.owner.username || "?").slice(0, 2).toUpperCase()}</span><div><strong>{proof.owner.username || "Anonymous builder"}</strong><div className="tiny">Proof Builder</div></div></div><Link className="btn btn-secondary" style={{ width: "100%", marginTop: 16 }} href={`/builders/${proof.owner.username || ""}`}>View profile</Link></div><div className="card card-pad"><VerificationBadge value={proof.status}/><h3 style={{ marginTop: 14 }}>Review summary</h3><p className="subtle" style={{ fontSize: 13 }}>This proof was approved through a structured review and linked to the builder profile.</p></div><div className="card card-pad"><div className="metric-top"><span>Public activity</span><Eye size={16}/></div><div className="list"><InfoRow icon={Eye} label={`${proof.metrics.views.toLocaleString()} views`}/><InfoRow icon={Heart} label={`${proof.metrics.bookmarks} bookmarks`}/></div></div></aside></div></section></main>;
}

export function BuilderPage({ username }: { username: string }) {
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null);
  const [work, setWork] = useState<PublicProofDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPublicBuilderProfile(username), getPublicBuilderProofs(username)])
      .then(([profileResult, proofsResult]) => {
        if (cancelled) return;
        setProfile(profileResult);
        setWork(proofsResult);
      })
      .catch(() => { if (!cancelled) setProfile(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [username]);

  if (loading) return <main id="main-content" className="container page-section"><LoadingSkeleton/></main>;
  if (!profile) return <NotFoundCard/>;
  return <main id="main-content"><section className="hero"><div className="container"><div className="card card-pad" style={{ padding: 34 }}><div className="person" style={{ alignItems: "start" }}><span className="avatar avatar-lg">{profile.username.slice(0, 2).toUpperCase()}</span><div style={{ flex: 1 }}><div className="eyebrow">Public Proof Builder profile</div><h1 className="page-title" style={{ marginTop: 7 }}>@{profile.username}</h1><p className="lede">{profile.headline}</p><div className="actions"><span className="badge"><MapPin size={12}/>{profile.location}</span><button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(window.location.href)}><Copy size={14}/> Share profile</button></div></div></div><div className="tag-row" style={{ marginTop: 24 }}>{profile.skills.map((skill) => <span className="tag" key={skill.slug}>{skill.name} ({skill.verifiedProofCount})</span>)}</div></div><StatsStrip items={[["Verified proofs", work.length], ["Core skills", profile.skills.length], ["Experience", profile.experience.length]]}/></div></section><section className="page-section compact"><div className="container detail-grid"><div><div className="section-head"><div><div className="eyebrow">Portfolio</div><h2>Selected work</h2></div><span className="tiny">{work.length} public projects</span></div><div className="stack">{work.map((proof) => <RealProofCard proof={proof} key={proof.id}/>)}</div><EmptyWhen items={work} title="No verified proofs yet"/></div><aside className="stack"><div className="card card-pad"><h3>About</h3><p className="subtle">{profile.bio}</p><div className="list" style={{ marginTop: 18 }}>{profile.email && <InfoRow icon={Mail} label={profile.email}/>} {profile.phone && <InfoRow icon={Phone} label={profile.phone}/>}</div>{profile.socialLinks.length > 0 && <div className="actions" style={{ marginTop: 18 }}>{profile.socialLinks.map((link) => <a className="btn btn-secondary btn-sm" href={link.url} target="_blank" rel="noreferrer" key={link.id}><ExternalLink size={13}/>{link.label}</a>)}</div>}</div><ProfileList title="Experience" items={profile.experience.map((item) => ({ title: item.role, meta: `${item.company} - ${new Date(item.startDate).getFullYear()}${item.isCurrent ? " - present" : item.endDate ? ` - ${new Date(item.endDate).getFullYear()}` : ""}`, detail: item.description ?? undefined }))}/><ProfileList title="Education" items={profile.education.map((item) => ({ title: item.degree ?? item.institution, meta: item.institution, detail: item.description ?? undefined }))}/></aside></div></section></main>;
}

function RealProofCard({ proof }: { proof: PublicProofDto }) {
  return <article className="card card-pad">
    <div className="program-card-top"><div><div className="eyebrow">{proof.skills[0]?.name ?? "Proof"}</div><h2>{proof.title}</h2></div><VerificationBadge value={proof.status}/></div>
    <p className="subtle">{proof.summary}</p>
    <div className="tag-row">{proof.skills.slice(0, 4).map((skill) => <span className="tag" key={skill.id}>{skill.name}</span>)}</div>
    <div className="proof-meta" style={{ marginTop: 20 }}>
      <span className="tiny"><Eye size={13}/> {proof.metrics.views.toLocaleString()} views</span>
      <Link className="btn btn-secondary btn-sm" href={`/proofs/${proof.slug}`}>Open full proof</Link>
    </div>
  </article>;
}

export function AudienceLandingPage({ audience }: { audience: "companies" }) {
  const content = {
    companies: { eyebrow: "For companies", title: "Discover people through work you can inspect.", text: "Search by skill, profile, and published, verified evidence — not just resumes.", icon: BriefcaseBusiness, cta: "Open company workspace", href: roleAppHref("company") },
  }[audience];
  const Icon = content.icon;
  return <main id="main-content"><PageHero eyebrow={content.eyebrow} title={content.title} text={content.text}><div className="actions" style={{ marginTop: 25 }}><Link className="btn btn-accent" href={content.href}>{content.cta}</Link><Link className="btn btn-secondary" href="/contact">Talk to the team</Link></div></PageHero><section className="page-section"><div className="container grid grid-3"><Feature icon={Icon} title="Real evidence" text="Every candidate profile links to proofs that are published and inspectable."/><Feature icon={BarChart3} title="Skill-based search" text="Filter people by the skills and categories their published work actually demonstrates."/><Feature icon={ShieldCheck} title="Trusted proof" text="Proofs go live the moment a builder publishes them, and stay accountable to an admin."/></div></section></main>;
}

export function ContactPage() {
  const [audience, setAudience] = useState("Proof Builder");
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = encodeURIComponent(`From: ${form.get("name")} <${form.get("email")}>\nI am a: ${audience}\n\n${form.get("message")}`);
    window.location.href = `mailto:support@buildtheproof.example?subject=${encodeURIComponent("Contact from " + form.get("name"))}&body=${body}`;
  }
  return <main id="main-content"><PageHero eyebrow="Contact" title="Tell us what you want to prove." text="Choose the context that fits and send us a note."/><section className="page-section compact"><div className="container detail-grid"><form className="card card-pad form-grid" onSubmit={handleSubmit}><Field label="Name" id="name" placeholder="Your name"/><Field label="Work email" id="email" type="email" placeholder="you@company.com"/><div className="field field-full"><label htmlFor="audience">I am a...</label><select id="audience" name="audience" className="input" value={audience} onChange={(event) => setAudience(event.target.value)}><option>Proof Builder</option><option>Company</option></select></div><div className="field field-full"><label htmlFor="message">How can we help?</label><textarea id="message" name="message" className="textarea" required minLength={20} placeholder="Share a little context"/></div><div className="field-full actions"><button className="btn" type="submit"><Check size={13}/> Send message</button></div></form><aside className="stack"><div className="card card-pad"><h3>Builder support</h3><p className="subtle">Questions about proof requirements or account access.</p><strong>support@buildtheproof.example</strong></div><div className="card card-pad"><h3>For companies</h3><p className="subtle">Bring your hiring workflow to Build The Proof.</p><strong>partners@buildtheproof.example</strong></div></aside></div></section></main>;
}

export function LoginPage() {
  const roles = [
    { label: "Proof Builder", role: "user" as const, icon: FileCheck2, text: "Manage your proofs and applications." },
    { label: "Company", role: "company" as const, icon: BriefcaseBusiness, text: "Manage roles, applications, and your team." },
  ];
  return <main id="main-content" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}><section className="page-section" style={{ width: "100%" }}><div className="container" style={{ maxWidth: 720 }}><div style={{ textAlign: "center", marginBottom: 28 }}><div className="eyebrow">Sign in</div><h1 className="page-title">Which workspace do you want to open?</h1><p className="subtle">You&apos;ll sign in with your email and password on the next screen.</p></div><div className="grid grid-2">{roles.map(({ label, role, icon: Icon, text }) => <a className="card card-pad card-hover" style={{ textAlign: "left" }} key={role} href={roleAppHref(role)}><div className="program-card-top"><span className="icon-box"><Icon size={19}/></span><ArrowRight size={18}/></div><h3 style={{ fontSize: 20, marginTop: 16 }}>{label}</h3><p className="subtle" style={{ marginBottom: 0 }}>{text}</p></a>)}</div><p className="subtle" style={{ textAlign: "center", marginTop: 24 }}>New here? <Link href="/signup">Create an account</Link></p></div></section></main>;
}

function PageHero({ eyebrow, title, text, children }: { eyebrow: string; title: string; text: string; children?: React.ReactNode }) { return <section className="hero"><div className="container"><div className="eyebrow">{eyebrow}</div><h1 className="page-title">{title}</h1><p className="lede">{text}</p>{children}</div></section>; }
function Feature({ icon: Icon, title, text }: { icon: typeof FileText; title: string; text: string }) { return <div className="card card-pad"><span className="icon-box"><Icon size={19}/></span><h3 style={{ fontSize: 20, marginTop: 18 }}>{title}</h3><p className="subtle" style={{ marginBottom: 0 }}>{text}</p></div>; }
function FlowCard({ dark, icon: Icon, title, badge, text, steps }: { dark?: boolean; icon: typeof FileText; title: string; badge: string; text: string; steps: string[] }) { return <div className={`card flow-card ${dark ? "dark" : ""}`}><span className="icon-box"><Icon size={20}/></span><h3 style={{ fontSize: 26, margin: "18px 0 8px" }}>{title}</h3><VerificationBadge value={badge}/><p className="subtle">{text}</p><div className="step-list">{steps.map((step, index) => <div className="step" key={step}><span className="step-number">{index + 1}</span><span>{step}</span></div>)}</div></div>; }
function FilterRow({ query, setQuery, children }: { query: string; setQuery: (value: string) => void; children?: React.ReactNode }) { return <div className="filters"><div className="search-wrap"><Search size={17}/><input className="input" placeholder="Search by title, skill, provider" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search"/></div>{children}</div>; }
function Panel({ title, children }: { title: string; children: React.ReactNode }) { return <section className="card card-pad" style={{ marginTop: 18 }}><div className="panel-head"><h2>{title}</h2></div>{children}</section>; }
function ProfileList({ title, items }: { title: string; items: { title: string; meta: string; detail?: string }[] }) { if (!items.length) return null; return <div className="card card-pad"><h3>{title}</h3><div className="stack" style={{ marginTop: 16 }}>{items.map((item) => <div className="list-row" key={`${item.title}-${item.meta}`}><div><strong>{item.title}</strong><div className="tiny">{item.meta}</div>{item.detail && <p className="subtle" style={{ fontSize: 13, margin: "6px 0 0" }}>{item.detail}</p>}</div></div>)}</div></div>; }
function InfoRow({ icon: Icon, label }: { icon: typeof FileText; label: string }) { return <div className="list-row"><span className="person"><Icon size={16}/><span>{label}</span></span></div>; }
function FileRow({ name, meta, href }: { name: string; meta: string; href?: string }) {
  const content = <><span className="icon-box"><FileText size={18}/></span><div style={{ flex: 1 }}><strong>{name}</strong><div className="tiny">{meta}</div></div><Eye size={16}/></>;
  if (href) return <a className="file-card" href={href} target="_blank" rel="noreferrer">{content}</a>;
  return <div className="file-card">{content}</div>;
}
function Field({ label, id, placeholder, type = "text" }: { label: string; id: string; placeholder: string; type?: string }) { return <div className="field"><label htmlFor={id}>{label}</label><input id={id} name={id} type={type} className="input" required placeholder={placeholder}/></div>; }
function StatsStrip({ items }: { items: [string, string | number][] }) { return <div className="trust-strip">{items.map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>; }
function EmptyWhen<T>({ items, title }: { items: T[]; title: string }) { return items.length ? null : <div className="card empty"><div><Search size={32}/><h3>{title}</h3></div></div>; }
function NotFoundCard({ title = "We could not find that record" }: { title?: string }) { return <main id="main-content" className="container page-section"><div className="card empty"><div><Search size={38}/><h1>{title}</h1><p className="subtle">Try another route or return to the directory.</p><Link className="btn" href="/">Return home</Link></div></div></main>; }
function CTA() { return <section className="page-section"><div className="container"><div className="cta-panel"><div><div className="eyebrow" style={{ color: "#ddff62" }}>Build the evidence</div><h2 style={{ fontSize: 34, margin: "10px 0" }}>Ready to make your work verifiable?</h2><p style={{ color: "#b9cac4", margin: 0 }}>Publish real work and let it speak for itself.</p></div><div className="actions"><Link className="btn btn-accent" href="/signup">Get started</Link><Link className="btn btn-secondary" href="/proofs">Browse proofs</Link></div></div></div></section>; }
