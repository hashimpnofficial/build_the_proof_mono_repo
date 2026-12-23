/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/**
 * The social side of the builder workspace: Explore (every builder's published proofs), a proof
 * opened from Explore, and builder profiles (your own and other builders'), laid out like a
 * portfolio feed: avatar, stats, achievement highlights and a grid of work.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Award, Bookmark, Check, Eye, FileText, Grid3x3, Link2,
  Lock, MapPin, Medal, MessageSquare, PenLine, Plus, Search, Share2, Sparkles, Star, Trophy, UserRound,
} from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { apiClient, ApiError } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { readProofFilters } from "@/lib/proof-filters";
import { formatEnumLabel } from "@/lib/utils";
import { ProofShowcase } from "@/components/proof-showcase";
import { useFollow } from "./use-follow";
import { useDirectChat } from "./use-direct-chat";
import { DetailSkeleton, ListSkeleton } from "@/components/common/skeleton";
import { EmptyState } from "@/components/common";
import { More, State, useBookmarks, useCollection, useDebounced } from "./collections";
import { ExploreCard } from "./explore-card";
import { GridSkeleton } from "./ui/cards";
import { matAt } from "./ui/cover";
import { PageHero } from "./ui/hero";
import { ProofFiltersButton, useProofFilters } from "./ui/proof-filters";
import { WavesArt } from "./ui/art";
import type { AppData } from "@/lib/data";
import type { ProofDto, PublicBadgeDto, PublicBuilderProfileDto, PublicProofDto, User } from "@/types";

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?";
const profileHref = (username: string | null | undefined) => (username ? "/user/builders/" + encodeURIComponent(username) : null);

/** Round photo with an initials fallback, in a few fixed sizes. */
export function Avatar({ url, name, size = "sm" }: { url?: string | null; name: string; size?: "xs" | "sm" | "md" | "xl" }) {
  return <span className={"sp-avatar sp-avatar-" + size} aria-hidden="true">{url ? <img src={url} alt="" /> : initialsOf(name)}</span>;
}

/** /user/explore: every published, public proof on the platform. */
export function ExplorePage({ data }: { data: AppData }) {
  const address = useSearchParams();
  const [q, setQ] = useState(""), { filters, setFilters, query, clear } = useProofFilters(readProofFilters(address)), [sort, setSort] = useState<"publishedAt" | "views">("publishedAt");
  const search = useDebounced(q.trim());
  const { category } = filters, params = new URLSearchParams([["limit", "24"], ["sort", sort], ...new URLSearchParams(query)]);
  // Keep the filters in the address, so a refresh or Back from a proof returns to the same list.
  useEffect(() => { window.history.replaceState(null, "", "/user/explore" + (query && "?" + query)); }, [query]);
  const pickCategory = (slug: string) => setFilters(old => ({ ...old, category: slug }));
  if (search.length >= 2) params.set("q", search);
  const result = useCollection<PublicProofDto>("/public/proofs?" + params);
  return <div className="live-workspace explore-page">
    <PageHero wash="wash-hero" eyebrow="Community" art={<WavesArt className="absolute inset-y-0 end-[-16px] h-full w-[560px] max-w-none" />} title="Explore proofs" text="See what other builders are shipping. Open a project to study the work, or a builder to see everything they have made." />
    <div className="live-toolbar">
      <label className="live-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Search proofs" placeholder="Search projects, skills or tools…" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select aria-label="Sort proofs" className="input" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
        <option value="publishedAt">Latest</option>
        <option value="views">Most viewed</option>
      </select>
      <ProofFiltersButton data={data} filters={filters} onChange={setFilters} />
    </div>
    {data.skillCategories.length > 0 && <div className="explore-chips" role="group" aria-label="Filter by category">
      <button type="button" aria-pressed={!category} onClick={() => pickCategory("")}>All</button>
      {data.skillCategories.map(c => <button type="button" key={c.id} aria-pressed={category === c.slug} onClick={() => pickCategory(category === c.slug ? "" : c.slug)}>{c.name}</button>)}
    </div>}
    {result.loading ? <ListSkeleton label="Loading proofs" />
      : result.error ? <State loading={false} error={result.error} empty={false} onRetry={result.reload} />
      : !result.items.length ? <div className="live-state"><Sparkles size={32} aria-hidden="true" /><h2>No proofs match yet</h2><p>{search || query ? "Try another search or fewer filters." : "Published proofs from builders will appear here."}</p>{query && <button type="button" className="btn btn-secondary" onClick={clear}>Clear filters</button>}</div>
      : <div className="explore-grid">{result.items.map(p => <ExploreCard proof={p} key={p.id} />)}</div>}
    <More collection={result} />
  </div>;
}

/** /user/explore/:slug: a published proof, read inside the workspace. */
export function ExploreProofPage({ slug, viewer }: { slug: string; viewer: User }) {
  const [proof, setProof] = useState<PublicProofDto | null>(null), [error, setError] = useState(""), [more, setMore] = useState<PublicProofDto[]>([]);
  const bookmarks = useBookmarks("proof");
  const counted = useRef("");
  const mine = proof?.owner.username === viewer.username;
  const follow = useFollow(proof && !mine ? proof.owner.username : null, proof?.owner);
  const chat = useDirectChat();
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
  const by = profileHref(proof.owner.username);
  const saved = bookmarks.items.some(b => b.id === proof.id), problem = bookmarks.error || follow.error || chat.error;
  const ownerName = proof.owner.username;
  return <ProofShowcase
    proof={proof}
    owner={{ name: proof.owner.displayName, username: proof.owner.username, avatarUrl: proof.owner.avatarUrl, href: by }}
    back={{ href: "/user/explore", label: "Explore" }}
    notice={problem ? <p role="alert" className="notice notice-danger">{problem}</p> : undefined}
    // A first message to a builder is a request they accept; the owner can turn these off.
    message={!mine && ownerName && proof.owner.allowBuilderMessages !== false ? { busy: chat.busy, onPress: () => void chat.start(ownerName) } : undefined}
    follow={!mine && proof.owner.username ? { followed: follow.followed, followers: follow.followers, busy: follow.busy, onPress: () => void follow.toggle() } : undefined}
    actions={mine ? [] : [{
      key: "save", label: saved ? "Saved" : "Save", icon: Bookmark, primary: true, pressed: saved, busy: bookmarks.busy === proof.id,
      endName: saved ? "Remove this proof from saved" : "Save this proof",
      onPress: () => void bookmarks.toggle(proof.id, "/user/explore/" + proof.slug),
    }]}
    share={publicAppHref("/proofs/" + proof.slug)}
    moreWork={more.map(p => ({ key: p.id, title: p.title, href: "/user/explore/" + encodeURIComponent(p.slug), imageUrl: p.thumbnailUrl }))}
  />;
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
  const follow = useFollow(!isOwner && profile ? profile.username : null, profile ?? undefined);
  const chat = useDirectChat();
  // Message on the public site sends a builder here after sign-in, to confirm.
  const [askMessage, setAskMessage] = useState(false);
  useEffect(() => { setAskMessage(!isOwner && new URLSearchParams(window.location.search).get("message") === "1"); }, [isOwner, username]);
  // Follow on the public site sends a visitor here after sign-in, to confirm.
  const [askFollow, setAskFollow] = useState(false);
  useEffect(() => { setAskFollow(!isOwner && new URLSearchParams(window.location.search).get("follow") === "1"); }, [isOwner, username]);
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

  const followers = isOwner ? profile.followers ?? 0 : follow.followers;
  async function confirmFollow() {
    if (!follow.followed) await follow.toggle();
    setAskFollow(false); window.history.replaceState(null, "", window.location.pathname);
  }

  return <div className="sp-profile">
    {askFollow && !follow.followed && <div className="notice" role="status">
      <span>Follow {name}?</span>{" "}
      <button type="button" className="btn btn-primary" disabled={follow.busy} onClick={() => void confirmFollow()}>Follow</button>{" "}
      <button type="button" className="btn btn-secondary" onClick={() => setAskFollow(false)}>Not now</button>
    </div>}
    {askMessage && profile.allowBuilderMessages !== false && <div className="notice" role="status">
      <span>Message {name}? Your first message is sent as a request.</span>{" "}
      <button type="button" className="btn btn-primary" disabled={chat.busy} onClick={() => void chat.start(profile.username)}>Write a message</button>{" "}
      <button type="button" className="btn btn-secondary" onClick={() => setAskMessage(false)}>Not now</button>
    </div>}
    {(follow.error || chat.error) && <p role="alert" className="notice notice-danger">{follow.error || chat.error}</p>}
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
            </> : <>
              <button type="button" className={`btn ${follow.followed ? "btn-secondary" : "btn-primary"}`} aria-pressed={follow.followed} disabled={follow.busy} onClick={() => void follow.toggle()}>{follow.followed ? <Check size={16} /> : <Plus size={16} />} {follow.followed ? "Following" : "Follow"}</button>
              {profile.allowBuilderMessages !== false && <button type="button" className="btn btn-secondary" disabled={chat.busy} onClick={() => void chat.start(profile.username)}><MessageSquare size={16} /> Message</button>}
              <a className="btn btn-secondary" href={publicAppHref("/builders/" + profile.username)} target="_blank" rel="noreferrer"><Link2 size={16} /> View public page</a>
            </>}
          </div>
        </div>
        <ul className="sp-profile-stats">
          <li><strong>{profile.stats.proofCount.toLocaleString()}</strong> {profile.stats.proofCount === 1 ? "proof" : "proofs"}</li>
          <li><strong>{compact(profile.stats.totalViews)}</strong> views</li>
          <li><strong>{compact(followers)}</strong> {followers === 1 ? "follower" : "followers"}</li>
          {isOwner && <li><Link href="/user/following"><strong>{compact(profile.following ?? 0)}</strong> following</Link></li>}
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
        ? <div className="sp-empty"><Award size={34} aria-hidden="true" /><h2>No achievements yet</h2><p>Badges from challenges will appear here.</p></div>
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

type FollowedBuilder = { username: string; displayName: string; headline: string | null; avatarUrl: string | null; followedAt: string };

/** A builder you follow: photo on a coloured band, what they do, and the Follow switch. */
function FollowingCard({ builder, index }: { builder: FollowedBuilder; index: number }) {
  const follow = useFollow(builder.username, { followed: true });
  return <li className="sp-following-card">
    <span aria-hidden="true" className={"sp-following-band " + matAt(index)} />
    <Avatar url={builder.avatarUrl} name={builder.displayName} size="xl" />
    <h2 className="type-card-title"><Link href={profileHref(builder.username) ?? "#"}>{builder.displayName}</Link></h2>
    {builder.headline && <p>{builder.headline}</p>}
    <button type="button" className={`btn ${follow.followed ? "btn-secondary" : "btn-primary"}`} aria-pressed={follow.followed} aria-label={`${follow.followed ? "Following" : "Follow"} ${builder.displayName}`} disabled={follow.busy} onClick={() => void follow.toggle()}>{follow.followed ? "Following" : "Follow"}</button>
    {follow.error && <p role="alert" className="notice notice-danger">{follow.error}</p>}
  </li>;
}

/** /user/following: the builders you follow, newest first. */
export function FollowingPage() {
  const result = useCollection<FollowedBuilder>("/me/following?limit=24");
  return <div className="sp-following">
    <PageHero isPageTitle eyebrow="Following" title="Builders you follow" text="Open a profile to see their newest proofs." art={<WavesArt className="absolute inset-y-0 end-[-16px] h-full w-[560px] max-w-none" />} />
    {result.loading ? <GridSkeleton label="Loading the builders you follow" cards={8} height={230} />
      : result.error || !result.items.length ? <State loading={false} error={result.error} empty onRetry={result.reload} emptyTitle="You don’t follow anyone yet" emptyText="Open a proof in Explore and press Follow on its builder." emptyAction={<Button size="lg" variant="primary" label="Go to Explore" href="/user/explore" />} />
      : <ul className="sp-following-list">{result.items.map((b, i) => <FollowingCard key={b.username} builder={b} index={i} />)}</ul>}
    <More collection={result} />
  </div>;
}
