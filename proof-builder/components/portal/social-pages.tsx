/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/**
 * The social side of the builder workspace: Explore (every builder's published proofs), a proof
 * opened from Explore, and builder profiles (your own and other builders'), laid out like a
 * portfolio feed: avatar, stats, achievement highlights and a grid of work.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Award, Bookmark, BookmarkCheck, BriefcaseBusiness, Check, Eye, FileText, Grid3x3, Link2,
  Lock, MapPin, Medal, PenLine, Plus, Search, Share2, Sparkles, Star, Trophy, UserRound,
} from "lucide-react";
import { apiClient, ApiError } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { formatEnumLabel } from "@/lib/utils";
import { MediaGallery } from "@/components/media-gallery";
import { DetailSkeleton, ListSkeleton } from "@/components/common/skeleton";
import { EmptyState } from "@/components/common";
import { Banner, More, State, useBookmarks, useCollection } from "./live-pages";
import type { AppData } from "@/lib/data";
import type { ProofDto, PublicBadgeDto, PublicBuilderProfileDto, PublicProofDto, User } from "@/types";

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?";
const profileHref = (username: string | null | undefined) => (username ? "/user/builders/" + encodeURIComponent(username) : null);

/** Round photo with an initials fallback, in a few fixed sizes. */
export function Avatar({ url, name, size = "sm" }: { url?: string | null; name: string; size?: "xs" | "sm" | "md" | "xl" }) {
  return <span className={"sp-avatar sp-avatar-" + size} aria-hidden="true">{url ? <img src={url} alt="" /> : initialsOf(name)}</span>;
}

/** A proof as it appears in Explore: cover first, then who made it, then the title. */
export function ExploreCard({ proof }: { proof: PublicProofDto }) {
  const href = "/user/explore/" + encodeURIComponent(proof.slug), by = profileHref(proof.owner.username);
  const owner = <><Avatar url={proof.owner.avatarUrl} name={proof.owner.displayName} size="xs" /><span>{proof.owner.displayName}</span></>;
  return <article className="explore-card">
    <Link className="explore-cover" href={href} aria-label={proof.title}>
      {proof.thumbnailUrl ? <img src={proof.thumbnailUrl} alt="" loading="lazy" /> : <span className="explore-cover-empty"><FileText size={32} aria-hidden="true" /></span>}
      <span className="explore-cover-shade" aria-hidden="true"><Eye size={16} /> {compact(proof.metrics.views)}</span>
    </Link>
    <div className="explore-card-row">
      {by ? <Link className="explore-owner" href={by}>{owner}</Link> : <span className="explore-owner">{owner}</span>}
      <span className="explore-views" title={proof.metrics.views + " views"}><Eye size={14} aria-hidden="true" />{compact(proof.metrics.views)}<span className="visually-hidden"> views</span></span>
    </div>
    <h3 className="explore-title"><Link href={href}>{proof.title}</Link></h3>
    {proof.skillCategory && <span className="explore-category">{proof.skillCategory.name}</span>}
  </article>;
}

/** The home-page strip of other builders' latest work. Hidden when there is nothing to show. */
export function ExploreStrip({ username }: { username: string }) {
  const [items, setItems] = useState<PublicProofDto[]>([]);
  useEffect(() => {
    let live = true;
    apiClient("/public/proofs?limit=12&sort=publishedAt")
      .then((r: { data: PublicProofDto[] }) => { if (live) setItems(r.data.filter(p => p.owner.username !== username).slice(0, 8)); })
      .catch(() => { if (live) setItems([]); });
    return () => { live = false; };
  }, [username]);
  if (!items.length) return null;
  return <section aria-labelledby="explore-title">
    <div className="home-head"><h2 id="explore-title">Explore proofs</h2><Link href="/user/explore">See all</Link></div>
    <div className="explore-grid explore-grid-strip">{items.map(p => <ExploreCard proof={p} key={p.id} />)}</div>
  </section>;
}

function useDebounced(value: string) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), 300); return () => clearTimeout(t); }, [value]);
  return v;
}

/** /user/explore: every published, public proof on the platform. */
export function ExplorePage({ data }: { data: AppData }) {
  const [q, setQ] = useState(""), [category, setCategory] = useState(""), [sort, setSort] = useState<"publishedAt" | "views">("publishedAt");
  const search = useDebounced(q.trim());
  const params = new URLSearchParams({ limit: "24", sort });
  if (search.length >= 2) params.set("q", search);
  if (category) params.set("skillCategorySlug", category);
  const result = useCollection<PublicProofDto>("/public/proofs?" + params);
  return <div className="live-workspace explore-page">
    <Banner eyebrow="Community" title="Explore proofs" text="See what other builders are shipping. Open a project to study the work, or a builder to see everything they have made." />
    <div className="live-toolbar">
      <label className="live-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Search proofs" placeholder="Search projects, skills or tools…" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select aria-label="Sort proofs" className="input" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
        <option value="publishedAt">Latest</option>
        <option value="views">Most viewed</option>
      </select>
    </div>
    {data.skillCategories.length > 0 && <div className="explore-chips" role="group" aria-label="Filter by category">
      <button type="button" aria-pressed={!category} onClick={() => setCategory("")}>All</button>
      {data.skillCategories.map(c => <button type="button" key={c.id} aria-pressed={category === c.slug} onClick={() => setCategory(category === c.slug ? "" : c.slug)}>{c.name}</button>)}
    </div>}
    {result.loading ? <ListSkeleton label="Loading proofs" />
      : result.error ? <State loading={false} error={result.error} empty={false} onRetry={result.reload} />
      : !result.items.length ? <div className="live-state"><Sparkles size={32} aria-hidden="true" /><h2>No proofs match yet</h2><p>{search || category ? "Try another search or category." : "Published proofs from builders will appear here."}</p></div>
      : <div className="explore-grid">{result.items.map(p => <ExploreCard proof={p} key={p.id} />)}</div>}
    <More collection={result} />
  </div>;
}

function Story({ title, text }: { title: string; text: string | null | undefined }) {
  if (!text?.trim()) return null;
  return <section className="sp-story"><h2>{title}</h2><p>{text}</p></section>;
}

/** /user/explore/:slug: a published proof, read inside the workspace. */
export function ExploreProofPage({ slug, viewer }: { slug: string; viewer: User }) {
  const [proof, setProof] = useState<PublicProofDto | null>(null), [error, setError] = useState(""), [more, setMore] = useState<PublicProofDto[]>([]);
  const bookmarks = useBookmarks("proof");
  const counted = useRef("");
  useEffect(() => {
    let live = true;
    setProof(null); setError(""); setMore([]);
    apiClient("/public/proofs/" + encodeURIComponent(slug))
      .then((r: { data: PublicProofDto }) => {
        if (!live) return;
        setProof(r.data);
        if (counted.current !== slug) { counted.current = slug; void apiClient("/public/proofs/" + encodeURIComponent(slug) + "/view", { method: "POST" }).catch(() => {}); }
        if (r.data.owner.username) apiClient("/public/builders/" + encodeURIComponent(r.data.owner.username) + "/proofs?limit=4")
          .then((m: { data: PublicProofDto[] }) => { if (live) setMore(m.data.filter(p => p.slug !== slug).slice(0, 3)); }).catch(() => {});
      })
      .catch(e => { if (live) setError(e instanceof ApiError && e.status === 404 ? "This proof isn't available. It may have been unpublished or made private." : e instanceof Error ? e.message : "Could not load this proof."); });
    return () => { live = false; };
  }, [slug]);
  if (error) return <EmptyState title="Proof unavailable" description={error} action={<Link className="btn btn-secondary" href="/user/explore"><ArrowLeft size={16} /> Back to Explore</Link>} />;
  if (!proof) return <DetailSkeleton />;
  const by = profileHref(proof.owner.username), mine = proof.owner.username === viewer.username;
  const saved = bookmarks.items.some(b => b.id === proof.id);
  const gallery = proof.files.filter(f => f.url || f.objectId);
  return <article className="sp-proof">
    <Link className="text-link sp-back" href="/user/explore"><ArrowLeft size={16} /> Explore</Link>
    <header className="sp-proof-head">
      <div className="sp-proof-owner">
        <Avatar url={proof.owner.avatarUrl} name={proof.owner.displayName} size="md" />
        <div>
          {by ? <Link href={by}><strong>{proof.owner.displayName}</strong></Link> : <strong>{proof.owner.displayName}</strong>}
          <small>{proof.owner.username ? "@" + proof.owner.username : ""}{proof.publishedAt ? " · " + new Date(proof.publishedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : ""}</small>
        </div>
      </div>
      <div className="sp-proof-actions">
        <span className="explore-views"><Eye size={16} aria-hidden="true" /> {proof.metrics.views.toLocaleString()} views</span>
        {!mine && <button type="button" className="btn btn-secondary" aria-pressed={saved} disabled={bookmarks.busy === proof.id} onClick={() => void bookmarks.toggle(proof.id, "/user/explore/" + proof.slug)}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {saved ? "Saved" : "Save"}</button>}
        {by && <Link className="btn btn-secondary" href={by}><UserRound size={16} /> View profile</Link>}
      </div>
    </header>
    {bookmarks.error && <p role="alert" className="notice notice-danger">{bookmarks.error}</p>}
    <div className="sp-proof-title">
      {proof.skillCategory && <span className="live-eyebrow">{proof.skillCategory.name}</span>}
      <h1>{proof.title}</h1>
      <p>{proof.summary}</p>
      <div className="sp-facts">
        {proof.roleTitle && <span><BriefcaseBusiness size={14} aria-hidden="true" /> {proof.roleTitle}</span>}
        {proof.durationText && <span>{proof.durationText}</span>}
        {proof.proofType && <span>{formatEnumLabel(proof.proofType)}</span>}
      </div>
    </div>
    {gallery.length > 0 && <MediaGallery files={gallery} />}
    <div className="sp-proof-body">
      <div>
        <Story title="Overview" text={proof.description} />
        <Story title="The challenge" text={proof.challenge} />
        <Story title="My contribution" text={proof.contribution} />
        <Story title="Approach" text={proof.approach} />
        <Story title="Solution" text={proof.solution} />
        <Story title="Key outcomes" text={proof.keyOutcomes ?? proof.outcome} />
      </div>
      <aside className="sp-proof-side">
        {proof.skills.length > 0 && <div><h2>Skills</h2><div className="tag-row">{proof.skills.map(s => <span className="tag" key={s.id}>{s.name}</span>)}</div></div>}
        {proof.tools.length > 0 && <div><h2>Tools</h2><div className="tag-row">{proof.tools.map(t => <span className="tag" key={t}>{t}</span>)}</div></div>}
      </aside>
    </div>
    {more.length > 0 && <section className="sp-more" aria-labelledby="more-title">
      <div className="home-head"><h2 id="more-title">More from {proof.owner.displayName}</h2>{by && <Link href={by}>View profile</Link>}</div>
      <div className="explore-grid">{more.map(p => <ExploreCard proof={p} key={p.id} />)}</div>
    </section>}
  </article>;
}

type GridItem = { id: string; title: string; href: string; thumbnailUrl: string | null; views: number | null; locked: boolean };
type Tab = "proofs" | "achievements" | "about" | "drafts";

const BADGE_ICON: Record<PublicBadgeDto["type"], typeof Trophy> = { CHALLENGE_WINNER: Trophy, CHALLENGE_FINALIST: Medal, CHALLENGE_PARTICIPANT: Star };
const yearSpan = (start: string | null, end: string | null, current: boolean) => {
  const y = (d: string | null) => (d ? new Date(d).getFullYear() : "");
  return [y(start), current ? "Present" : y(end)].filter(Boolean).join(" – ");
};

/** /user/profile and /user/builders/:username. The owner gets edit and share actions and a Drafts tab. */
export function BuilderProfilePage({ username, viewer }: { username: string; viewer: User }) {
  const isOwner = username === viewer.username;
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null), [error, setError] = useState(""), [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<Tab>("proofs"), [copied, setCopied] = useState(false), [bioOpen, setBioOpen] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    setProfile(null); setError(""); setNotFound(false); setTab("proofs");
    apiClient("/public/builders/" + encodeURIComponent(username))
      .then((r: { data: PublicBuilderProfileDto }) => { if (live) setProfile(r.data); })
      .catch(e => { if (!live) return; if (e instanceof ApiError && e.status === 404) setNotFound(true); else setError(e instanceof Error ? e.message : "Could not load this profile."); });
    return () => { live = false; };
  }, [username]);

  // Owners see every published proof they own, even when the profile or a proof is not public.
  const published = useCollection<ProofDto | PublicProofDto>(isOwner ? "/proofs?status=PUBLISHED&status=FEATURED&sort=updatedAt&limit=24" : "/public/builders/" + encodeURIComponent(username) + "/proofs?limit=24");
  const drafts = useCollection<ProofDto>(isOwner ? "/proofs?status=DRAFT&sort=updatedAt&limit=24" : "");
  const grid: GridItem[] = useMemo(() => published.items.map(p => "owner" in p
    ? { id: p.id, title: p.title, href: "/user/explore/" + encodeURIComponent(p.slug), thumbnailUrl: p.thumbnailUrl ?? null, views: p.metrics.views, locked: false }
    : { id: p.id, title: p.title, href: "/user/proofs/" + p.id, thumbnailUrl: p.thumbnailUrl ?? null, views: null, locked: p.visibility !== "PUBLIC" }), [published.items]);

  if (notFound) return <EmptyState title="This profile isn't available" description="The builder may have made their profile private, or the link is wrong." action={<Link className="btn btn-secondary" href="/user/explore"><ArrowLeft size={16} /> Back to Explore</Link>} />;
  if (error) return <EmptyState title="Could not load this profile" description={error} action={<button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>Try again</button>} />;
  if (!profile) return <DetailSkeleton />;

  const name = profile.displayName || profile.username;
  const highlights = profile.badges.length ? profile.badges : [];
  const openTab = (t: Tab) => { setTab(t); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  async function share() {
    try { await navigator.clipboard.writeText(publicAppHref("/builders/" + profile!.username)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard blocked: the button stays as it was. */ }
  }
  const tabs: { key: Tab; label: string; Icon: typeof Grid3x3 }[] = [
    { key: "proofs", label: "Proofs", Icon: Grid3x3 },
    { key: "achievements", label: "Achievements", Icon: Award },
    { key: "about", label: "About", Icon: UserRound },
    ...(isOwner ? [{ key: "drafts" as const, label: "Drafts", Icon: PenLine }] : []),
  ];
  const longBio = (profile.bio?.length ?? 0) > 220;

  return <div className="sp-profile">
    {isOwner && profile.visibility !== "PUBLIC" && <p className="sp-private-note" role="status"><Lock size={16} aria-hidden="true" /> Your profile is {profile.visibility === "PRIVATE" ? "private, so only you can see it" : "visible to companies only, so other builders can't see it"}. <Link href="/user/settings">Change visibility</Link></p>}
    <header className="sp-profile-head">
      <Avatar url={profile.avatarUrl} name={name} size="xl" />
      <div className="sp-profile-info">
        <div className="sp-profile-line">
          <h1>{profile.username}</h1>
          <div className="sp-profile-buttons">
            {isOwner ? <>
              <Link className="btn btn-secondary" href="/user/settings"><PenLine size={16} /> Edit profile</Link>
              <button type="button" className="btn btn-secondary" onClick={() => void share()}>{copied ? <Check size={16} /> : <Share2 size={16} />} {copied ? "Link copied" : "Share profile"}</button>
              <Link className="btn" href="/user/proofs/new"><Plus size={16} /> New proof</Link>
            </> : <a className="btn btn-secondary" href={publicAppHref("/builders/" + profile.username)} target="_blank" rel="noreferrer"><Link2 size={16} /> View public page</a>}
          </div>
        </div>
        <ul className="sp-profile-stats">
          <li><strong>{profile.stats.proofCount.toLocaleString()}</strong> {profile.stats.proofCount === 1 ? "proof" : "proofs"}</li>
          <li><strong>{compact(profile.stats.totalViews)}</strong> views</li>
          <li><button type="button" onClick={() => openTab("achievements")}><strong>{profile.stats.badgeCount}</strong> {profile.stats.badgeCount === 1 ? "badge" : "badges"}</button></li>
          {profile.stats.wins > 0 && <li><strong>{profile.stats.wins}</strong> {profile.stats.wins === 1 ? "win" : "wins"}</li>}
        </ul>
        <div className="sp-profile-bio">
          <strong>{name}</strong>
          {profile.headline && <span>{profile.headline}</span>}
          {(profile.domain || profile.location) && <span className="sp-muted">{profile.domain}{profile.domain && profile.location ? " · " : ""}{profile.location && <><MapPin size={13} aria-hidden="true" /> {profile.location}</>}</span>}
          {profile.bio && <p className={longBio && !bioOpen ? "sp-clamp" : undefined}>{profile.bio}</p>}
          {longBio && <button type="button" className="sp-more-btn" onClick={() => setBioOpen(o => !o)}>{bioOpen ? "less" : "more"}</button>}
          {profile.socialLinks.length > 0 && <div className="sp-links">{profile.socialLinks.map(l => <a key={l.id} href={l.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" /> {l.label}</a>)}</div>}
        </div>
      </div>
    </header>

    {highlights.length > 0 && <ul className="sp-highlights" aria-label="Achievements">
      {highlights.map(b => { const Icon = BADGE_ICON[b.type] ?? Award; return <li key={b.id}>
        <button type="button" onClick={() => openTab("achievements")} title={b.label + (b.challenge ? " · " + b.challenge.title : "")}>
          <span className={"sp-highlight-ring sp-highlight-" + b.type.toLowerCase()}><span><Icon size={26} aria-hidden="true" /></span></span>
          <span className="sp-highlight-label">{b.challenge?.title ?? b.label}</span>
        </button>
      </li>; })}
    </ul>}

    <div className="sp-tabs" role="tablist" aria-label="Profile sections" ref={tabsRef}>
      {tabs.map(t => <button key={t.key} type="button" role="tab" id={"tab-" + t.key} aria-controls={"panel-" + t.key} aria-selected={tab === t.key} onClick={() => setTab(t.key)}><t.Icon size={16} aria-hidden="true" /> {t.label}</button>)}
    </div>

    <div role="tabpanel" id={"panel-" + tab} aria-labelledby={"tab-" + tab} className="sp-panel">
      {tab === "proofs" && (published.loading ? <ListSkeleton label="Loading proofs" />
        : published.error ? <State loading={false} error={published.error} empty={false} onRetry={published.reload} />
        : !grid.length ? <div className="sp-empty"><Grid3x3 size={34} aria-hidden="true" /><h2>No proofs yet</h2><p>{isOwner ? "Publish a proof and it will show up here." : name + " hasn't published a proof yet."}</p>{isOwner && <Link className="btn" href="/user/proofs/new"><Plus size={16} /> Create proof</Link>}</div>
        : <><ul className="sp-grid">{grid.map(g => <li key={g.id}><Link href={g.href} aria-label={g.title}>
            {g.thumbnailUrl ? <img src={g.thumbnailUrl} alt="" loading="lazy" /> : <span className="sp-grid-empty"><FileText size={26} aria-hidden="true" /><span>{g.title}</span></span>}
            <span className="sp-grid-shade" aria-hidden="true"><strong>{g.title}</strong>{g.views !== null && <span><Eye size={15} /> {compact(g.views)}</span>}</span>
            {g.locked && <span className="sp-grid-lock" title="Not public"><Lock size={14} aria-hidden="true" /><span className="visually-hidden"> Not public</span></span>}
          </Link></li>)}</ul><More collection={published} /></>)}

      {tab === "achievements" && (profile.badges.length === 0 && profile.challengeHistory.length === 0
        ? <div className="sp-empty"><Award size={34} aria-hidden="true" /><h2>No achievements yet</h2><p>{isOwner ? "Take part in a challenge to earn badges." : "Badges from challenges will appear here."}</p>{isOwner && <Link className="btn" href="/user/challenges">Browse challenges</Link>}</div>
        : <div className="sp-achievements">
          {profile.badges.length > 0 && <section><h2>Badges</h2><ul className="sp-badge-list">{profile.badges.map(b => { const Icon = BADGE_ICON[b.type] ?? Award; return <li key={b.id}>
            <span className={"sp-badge-icon sp-highlight-" + b.type.toLowerCase()}><Icon size={20} aria-hidden="true" /></span>
            <div><strong>{b.label}</strong><small>{b.challenge ? b.challenge.title + " · " + b.challenge.company.displayName + " · " : ""}{new Date(b.awardedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</small></div>
          </li>; })}</ul></section>}
          {profile.challengeHistory.length > 0 && <section><h2>Challenge history</h2><ul className="sp-badge-list">{profile.challengeHistory.map(c => <li key={c.id}>
            <span className="sp-badge-icon"><Trophy size={20} aria-hidden="true" /></span>
            <div><strong>{c.challenge.title}</strong><small>{c.challenge.company.displayName} · {c.proofTitle}{c.winnerRank ? " · Rank #" + c.winnerRank : ""} · {formatEnumLabel(c.status)}</small></div>
          </li>)}</ul></section>}
        </div>)}

      {tab === "about" && <div className="sp-about">
        <section><h2>Skills</h2>{profile.skills.length ? <div className="tag-row">{profile.skills.map(s => <span className="tag" key={s.slug}>{s.name}{s.publishedProofCount > 0 && <b> · {s.publishedProofCount}</b>}</span>)}</div> : <p className="sp-muted">No skills listed yet.</p>}</section>
        <section><h2>Experience</h2>{profile.experience.length ? <ul className="sp-timeline">{profile.experience.map(x => <li key={x.id}><strong>{x.role}</strong><span>{x.company}</span><small>{yearSpan(x.startDate, x.endDate, x.isCurrent)}</small>{x.description && <p>{x.description}</p>}</li>)}</ul> : <p className="sp-muted">No experience listed yet.</p>}</section>
        <section><h2>Education</h2>{profile.education.length ? <ul className="sp-timeline">{profile.education.map(x => <li key={x.id}><strong>{x.institution}</strong><span>{[x.degree, x.field].filter(Boolean).join(", ")}</span><small>{yearSpan(x.startDate, x.endDate, x.isCurrent)}</small></li>)}</ul> : <p className="sp-muted">No education listed yet.</p>}</section>
        {isOwner && <Link className="text-link" href="/user/settings">Edit these details</Link>}
      </div>}

      {tab === "drafts" && isOwner && (drafts.loading ? <ListSkeleton label="Loading drafts" />
        : drafts.error ? <State loading={false} error={drafts.error} empty={false} onRetry={drafts.reload} />
        : !drafts.items.length ? <div className="sp-empty"><PenLine size={34} aria-hidden="true" /><h2>No drafts</h2><p>Proofs you save without publishing wait here.</p></div>
        : <><ul className="sp-grid">{drafts.items.map(d => <li key={d.id}><Link href={"/user/proofs/" + d.id + "?edit=1"} aria-label={"Continue " + d.title}>
            {d.thumbnailUrl ? <img src={d.thumbnailUrl} alt="" loading="lazy" /> : <span className="sp-grid-empty"><PenLine size={24} aria-hidden="true" /><span>{d.title || "Untitled"}</span></span>}
            <span className="sp-grid-shade" aria-hidden="true"><strong>{d.title || "Untitled"}</strong><span>Continue editing</span></span>
          </Link></li>)}</ul><More collection={drafts} /></>)}
    </div>
  </div>;
}
