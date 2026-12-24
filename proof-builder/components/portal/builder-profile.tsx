/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/** /user/profile and /user/builders/:username: a wide header with who they are and four facts, then their work. */
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft, Award, BriefcaseBusiness, Check, Clock, Eye, FileText, Grid3x3, LayoutGrid, Link2,
  Lock, MapPin, Medal, MessageSquare, PenLine, Plus, Share2, Star, Trophy,
} from "lucide-react";
import { apiClient, ApiError } from "@/lib/api/client";
import { profileFacts, profileTabs, type FactKey, type ProfileTab } from "@/lib/profile-view";
import { publicAppHref } from "@/lib/role-apps";
import { formatEnumLabel } from "@/lib/utils";
import { EmptyState } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import { GridSkeleton } from "./ui/cards";
import type { ProofDto, PublicBadgeDto, PublicBuilderProfileDto, PublicProofDto, User } from "@/types";
import { More, State, useCollection } from "./collections";
import { Avatar } from "./social-pages";
import { useDirectChat } from "./use-direct-chat";
import { useFollow } from "./use-follow";

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const FACT_ICON: Record<FactKey, typeof MapPin> = { category: LayoutGrid, role: BriefcaseBusiness, location: MapPin, availability: Clock };
const BADGE_ICON: Record<PublicBadgeDto["type"], typeof Trophy> = { CHALLENGE_WINNER: Trophy, CHALLENGE_FINALIST: Medal, CHALLENGE_PARTICIPANT: Star };
const yearSpan = (start: string | null, end: string | null, current: boolean) => {
  const y = (d: string | null) => (d ? new Date(d).getFullYear() : "");
  return [y(start), current ? "Present" : y(end)].filter(Boolean).join(" – ");
};

/** One proof in the grid: the whole picture in a 3:2 frame, then its title, category and views. */
function WorkCard({ title, href, picture, category, views, isLocked = false, linkLabel = title }: {
  title: string; href: string; picture?: string | null; category?: string | null; views?: number; isLocked?: boolean; linkLabel?: string;
}) {
  return <li className="sp-work" data-testid="work-card">
    {/* The title is the link people hear and tab to; the picture is a larger place to click. */}
    <Link href={href} tabIndex={-1} aria-hidden="true" className="sp-work-picture">
      {picture ? <img src={picture} alt="" loading="lazy" /> : <FileText size={30} />}
    </Link>
    {isLocked && <span className="sp-work-lock"><Lock size={13} aria-hidden="true" /> Not public</span>}
    <div className="sp-work-line">
      <h2 className="type-card-title"><Link href={href} aria-label={linkLabel}>{title}</Link></h2>
      {views !== undefined && <span className="sp-work-views"><Eye size={14} aria-hidden="true" /> {compact(views)}<span className="visually-hidden"> views</span></span>}
    </div>
    {category && <p>{category}</p>}
  </li>;
}

/** The owner gets Edit, Share, prompts for what is missing, and a Drafts tab. Everyone else gets Follow and Message. */
export function BuilderProfilePage({ username, viewer }: { username: string; viewer: User }) {
  const isOwner = username === viewer.username;
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null), [error, setError] = useState(""), [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<ProfileTab>("work"), [copied, setCopied] = useState(false), [bioOpen, setBioOpen] = useState(false);
  const follow = useFollow(!isOwner && profile ? profile.username : null, profile ?? undefined);
  const chat = useDirectChat();
  // Follow and Message on the public site send a visitor here after sign-in, to confirm.
  const [askMessage, setAskMessage] = useState(false), [askFollow, setAskFollow] = useState(false);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    setAskMessage(!isOwner && asked.get("message") === "1"); setAskFollow(!isOwner && asked.get("follow") === "1");
  }, [isOwner, username]);
  useEffect(() => {
    let live = true;
    setProfile(null); setError(""); setNotFound(false); setTab("work"); setBioOpen(false);
    apiClient("/public/builders/" + encodeURIComponent(username))
      .then((r: { data: PublicBuilderProfileDto }) => { if (live) setProfile(r.data); })
      .catch(e => { if (!live) return; if (e instanceof ApiError && e.status === 404) setNotFound(true); else setError(e instanceof Error ? e.message : "Could not load this profile."); });
    return () => { live = false; };
  }, [username]);

  // Owners see every published proof they own, even when the profile or a proof is not public.
  const published = useCollection<ProofDto | PublicProofDto>(isOwner ? "/proofs?status=PUBLISHED&status=FEATURED&sort=updatedAt&limit=24" : "/public/builders/" + encodeURIComponent(username) + "/proofs?limit=24");
  const drafts = useCollection<ProofDto>(isOwner ? "/proofs?status=DRAFT&sort=updatedAt&limit=24" : "");

  if (notFound) return <EmptyState title="This profile isn't available" description="The builder may have made their profile private, or the link is wrong." action={<Link className="btn btn-secondary" href="/user/explore"><ArrowLeft size={16} /> Back to Explore</Link>} />;
  if (error) return <EmptyState title="Could not load this profile" description={error} action={<button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>Try again</button>} />;
  if (!profile) return <DetailSkeleton />;

  const name = profile.displayName || profile.username;
  const facts = profileFacts(profile, isOwner), tabs = profileTabs(profile, isOwner);
  const longBio = (profile.bio?.length ?? 0) > 220;
  const followers = isOwner ? profile.followers ?? 0 : follow.followers;
  const following = <><strong>{compact(profile.following ?? 0)}</strong> following</>;
  async function share() {
    try { await navigator.clipboard.writeText(publicAppHref("/builders/" + profile!.username)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard blocked: the button stays as it was. */ }
  }
  async function confirmFollow() {
    if (!follow.followed) await follow.toggle();
    setAskFollow(false); window.history.replaceState(null, "", window.location.pathname);
  }

  return <div className="sp-profile">
    <header className="sp-head wash-panel bleed" data-testid="profile-header">
      <div className="sp-head-top">
        <Avatar url={profile.avatarUrl} name={name} size="xl" />
        <div className="sp-head-info">
          <h1>{name}</h1>
          {profile.bio && <p className={"sp-bio" + (longBio && !bioOpen ? " sp-clamp" : "")}>{profile.bio}</p>}
          {longBio && <button type="button" className="sp-more-btn" aria-expanded={bioOpen} onClick={() => setBioOpen(o => !o)}>{bioOpen ? "Show less" : "Show more"}</button>}
          <ul className="sp-stats">
            <li><strong>{compact(profile.stats.totalViews)}</strong> {profile.stats.totalViews === 1 ? "view" : "views"}</li>
            <li><strong>{compact(followers)}</strong> {followers === 1 ? "follower" : "followers"}</li>
            <li>{isOwner ? <Link href="/user/following">{following}</Link> : following}</li>
          </ul>
        </div>
        <div className="sp-head-buttons">
          {isOwner ? <>
            <Link className="btn btn-secondary" href="/user/settings?section=profile"><PenLine size={16} aria-hidden="true" /> Edit profile</Link>
            <button type="button" className="btn btn-secondary" onClick={() => void share()}>{copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />} {copied ? "Link copied" : "Share profile"}</button>
          </> : <>
            <button type="button" className={`btn ${follow.followed ? "btn-secondary" : "btn-primary"}`} aria-pressed={follow.followed} disabled={follow.busy} onClick={() => void follow.toggle()}>{follow.followed ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />} {follow.followed ? "Following" : "Follow"}</button>
            {profile.allowBuilderMessages !== false && <button type="button" className="btn btn-secondary" disabled={chat.busy} onClick={() => void chat.start(profile.username)}><MessageSquare size={16} aria-hidden="true" /> Message</button>}
          </>}
        </div>
      </div>
      {facts.length > 0 && <ul className="sp-facts" aria-label="Profile details">{facts.map(fact => {
        const Icon = FACT_ICON[fact.key];
        return <li key={fact.key}>
          <span className="sp-fact-icon" aria-hidden="true"><Icon size={18} /></span>
          <div><span>{fact.label}</span>{fact.value ? <strong className={profile.availability === "OPEN_TO_WORK" && fact.key === "availability" ? "sp-open" : undefined}>{fact.value}</strong> : <Link href={fact.addHref}>Add {fact.label.toLowerCase()}</Link>}</div>
        </li>;
      })}</ul>}
    </header>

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
    {isOwner && profile.visibility !== "PUBLIC" && <p className="sp-private-note" role="status"><Lock size={16} aria-hidden="true" /> Your profile is {profile.visibility === "PRIVATE" ? "private, so only you can see it" : "visible to companies only, so other builders can't see it"}. <Link href="/user/settings?section=privacy">Change visibility</Link></p>}

    {(isOwner || profile.skills.length > 0) && <section className="sp-skills" aria-labelledby="profile-skills" data-testid="profile-skills">
      <h2 id="profile-skills">Skills</h2>
      {profile.skills.length ? <ul>{profile.skills.map(s => <li key={s.slug}>{s.name}</li>)}</ul> : <Link href="/user/settings?section=profile">Add skills</Link>}
    </section>}

    <div className="sp-tabs" role="tablist" aria-label="Profile sections">
      {tabs.map(t => <button key={t.key} type="button" role="tab" id={"tab-" + t.key} aria-controls={"panel-" + t.key} aria-selected={tab === t.key} onClick={() => setTab(t.key)}>{t.label}</button>)}
    </div>

    <div role="tabpanel" id={"panel-" + tab} aria-labelledby={"tab-" + tab}>
      {tab === "work" && (published.loading ? <GridSkeleton label="Loading proofs" cards={6} height={210} gridClass="sp-work-grid" />
        : published.error ? <State loading={false} error={published.error} empty={false} onRetry={published.reload} />
        : !published.items.length ? <div className="sp-empty"><Grid3x3 size={34} aria-hidden="true" /><h2>No proofs yet</h2><p>{isOwner ? "Publish a proof and it will show up here." : name + " hasn't published a proof yet."}</p>{isOwner && <Link className="btn" href="/user/proofs/new"><Plus size={16} aria-hidden="true" /> Create proof</Link>}</div>
        : <><ul className="sp-work-grid">{published.items.map(p => "owner" in p
            ? <WorkCard key={p.id} title={p.title} href={"/user/explore/" + encodeURIComponent(p.slug)} picture={p.thumbnailUrl} category={p.skillCategory?.name} views={p.metrics.views} />
            : <WorkCard key={p.id} title={p.title} href={"/user/proofs/" + p.id} picture={p.thumbnailUrl} category={p.skillCategory?.name} views={p.views} isLocked={p.visibility !== "PUBLIC"} />)}</ul><More collection={published} /></>)}

      {tab === "achievements" && <div className="sp-achievements">
        {profile.badges.length > 0 && <section><h2>Badges</h2><ul className="sp-badge-list">{profile.badges.map(b => { const Icon = BADGE_ICON[b.type] ?? Award; return <li key={b.id}>
          <span className={"sp-badge-icon sp-badge-" + b.type.toLowerCase()}><Icon size={20} aria-hidden="true" /></span>
          <div><strong>{b.label}</strong><small>{b.challenge ? b.challenge.title + " · " + b.challenge.company.displayName + " · " : ""}{new Date(b.awardedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</small></div>
        </li>; })}</ul></section>}
        {profile.challengeHistory.length > 0 && <section><h2>Challenge history</h2><ul className="sp-badge-list">{profile.challengeHistory.map(c => <li key={c.id}>
          <span className="sp-badge-icon"><Trophy size={20} aria-hidden="true" /></span>
          <div><strong>{c.challenge.title}</strong><small>{c.challenge.company.displayName} · {c.proofTitle}{c.winnerRank ? " · Rank #" + c.winnerRank : ""} · {formatEnumLabel(c.status)}</small></div>
        </li>)}</ul></section>}
      </div>}

      {tab === "about" && <div className="sp-about">
        <section><h2>Experience</h2>{profile.experience.length ? <ul className="sp-timeline">{profile.experience.map(x => <li key={x.id}><strong>{x.role}</strong><span>{x.company}</span><small>{yearSpan(x.startDate, x.endDate, x.isCurrent)}</small>{x.description && <p>{x.description}</p>}</li>)}</ul> : <p className="sp-muted">No experience listed yet.</p>}</section>
        <section><h2>Education</h2>{profile.education.length ? <ul className="sp-timeline">{profile.education.map(x => <li key={x.id}><strong>{x.institution}</strong><span>{[x.degree, x.field].filter(Boolean).join(", ")}</span><small>{yearSpan(x.startDate, x.endDate, x.isCurrent)}</small></li>)}</ul> : <p className="sp-muted">No education listed yet.</p>}</section>
        {profile.socialLinks.length > 0 && <section><h2>Links</h2><div className="sp-links">{profile.socialLinks.map(l => <a key={l.id} href={l.url} target="_blank" rel="noreferrer"><Link2 size={14} aria-hidden="true" /> {l.label}</a>)}</div></section>}
      </div>}

      {tab === "drafts" && isOwner && (drafts.loading ? <GridSkeleton label="Loading drafts" cards={6} height={210} gridClass="sp-work-grid" />
        : drafts.error ? <State loading={false} error={drafts.error} empty={false} onRetry={drafts.reload} />
        : !drafts.items.length ? <div className="sp-empty"><PenLine size={34} aria-hidden="true" /><h2>No drafts</h2><p>Proofs you save without publishing wait here.</p></div>
        : <><ul className="sp-work-grid">{drafts.items.map(d => <WorkCard key={d.id} title={d.title || "Untitled"} linkLabel={"Continue " + (d.title || "Untitled")} href={"/user/proofs/" + d.id + "?edit=1"} picture={d.thumbnailUrl} category={d.skillCategory?.name} />)}</ul><More collection={drafts} /></>)}
    </div>
  </div>;
}
