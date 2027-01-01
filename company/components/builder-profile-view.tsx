/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/**
 * A builder's profile, the same for everyone who opens it: a wide header with who they are and four
 * facts, then their work. Copies live in proof-builder, public and company, with app/profile.css and
 * lib/profile-view.ts; keep them identical (proof-builder/tests/showcase-copies.test.cjs). Each app
 * passes in what differs: the buttons, its notices, and where a proof opens.
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Award, BriefcaseBusiness, Clock, Eye, FileText, Grid3x3, LayoutGrid, Link2, Lock, Mail, MapPin, Medal, PenLine, Phone, Star, Trophy } from "lucide-react";
import { profileFacts, profileTabs, type FactKey, type ProfileData, type ProfileTab } from "@/lib/profile-view";

/** One proof in the grid. `linkLabel` is what screen readers hear when the title alone does not say what opens. */
export type WorkItem = { id: string; title: string; href: string; picture?: string | null; category?: string | null; views?: number; isLocked?: boolean; linkLabel?: string };
export type WorkList = { items: WorkItem[]; isLoading: boolean; error: string; hasMore: boolean; isBusy: boolean; onMore: () => void; onRetry?: () => void };

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]!.toUpperCase()).join("") || "?";
const sentence = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");
const FACT_ICON: Record<FactKey, typeof MapPin> = { category: LayoutGrid, role: BriefcaseBusiness, location: MapPin, availability: Clock };
const BADGE_ICON: Record<string, typeof Trophy> = { CHALLENGE_WINNER: Trophy, CHALLENGE_FINALIST: Medal, CHALLENGE_PARTICIPANT: Star };
const yearSpan = (start: string | null, end: string | null, isCurrent: boolean) => {
  const year = (date: string | null) => (date ? new Date(date).getFullYear() : "");
  return [year(start), isCurrent ? "Present" : year(end)].filter(Boolean).join(" – ");
};

/** The whole picture in a 3:2 frame, then the title, category and views. */
function WorkCard({ title, href, picture, category, views, isLocked, linkLabel = title }: WorkItem) {
  return <li className="sp-work" data-testid="work-card">
    {/* The title is the link people hear and tab to; the picture is a larger place to click. */}
    <Link href={href} tabIndex={-1} aria-hidden="true" className="sp-work-picture">
      {picture ? <img src={picture} alt="" loading="lazy" /> : <FileText size={30} />}
    </Link>
    {isLocked && <span className="sp-work-lock"><Lock size={13} aria-hidden="true" /> Not public</span>}
    <div className="sp-work-line">
      <h2><Link href={href} aria-label={linkLabel}>{title}</Link></h2>
      {views !== undefined && <span className="sp-work-views"><Eye size={14} aria-hidden="true" /> {compact(views)}<span className="sp-hidden"> views</span></span>}
    </div>
    {category && <p>{category}</p>}
  </li>;
}

export function WorkGrid({ items }: { items: WorkItem[] }) {
  return <ul className="sp-work-grid">{items.map(item => <WorkCard key={item.id} {...item} />)}</ul>;
}

function WorkPanel({ list, label, empty }: { list: WorkList; label: string; empty: ReactNode }) {
  if (list.isLoading) return <div role="status" aria-label={label} className="sp-work-grid">{Array.from({ length: 6 }, (_, index) => <span key={index} className="sp-work-wait" />)}</div>;
  if (list.error && !list.items.length) return <div className="sp-empty" role="alert"><h2>Could not load this work</h2><p>{list.error}</p>{list.onRetry && <button type="button" className="btn btn-secondary" onClick={list.onRetry}>Try again</button>}</div>;
  if (!list.items.length) return empty;
  return <>
    <WorkGrid items={list.items} />
    {list.error && <p role="alert" className="sp-more">{list.error}</p>}
    {list.hasMore && <div className="sp-more"><button type="button" className="btn btn-secondary" disabled={list.isBusy} onClick={list.onMore}>{list.isBusy ? "Loading…" : "Load more"}</button></div>}
  </>;
}

/**
 * The owner also gets prompts for what is missing, and a Drafts tab. `work` is null when only part of
 * the profile may be seen: a company keeps what was sent to it after a profile turns private.
 */
export function BuilderProfileView({ profile, isOwner = false, followers = profile.followers, followingHref, actions, notices, sharedWork, work, drafts, createHref }: {
  profile: ProfileData; isOwner?: boolean; followers?: number; followingHref?: string; actions?: ReactNode;
  /** Between the header and the skills. */
  notices?: ReactNode;
  /** Between the skills and the tabs. */
  sharedWork?: ReactNode;
  work: WorkList | null; drafts?: WorkList; createHref?: string;
}) {
  const [tab, setTab] = useState<ProfileTab>("work"), [isBioOpen, setBioOpen] = useState(false);
  useEffect(() => { setTab("work"); setBioOpen(false); }, [profile.username]);
  const name = profile.displayName || profile.username, facts = profileFacts(profile, isOwner), tabs = profileTabs(profile, isOwner);
  const isLongBio = (profile.bio?.length ?? 0) > 220, links = profile.socialLinks.filter(link => /^https?:\/\//i.test(link.url));
  const following = <><strong>{compact(profile.following ?? 0)}</strong> following</>;
  const views = profile.stats?.totalViews;

  return <div className="sp-profile">
    <header className="sp-head" data-testid="profile-header">
      <div className="sp-head-top">
        <span className="sp-head-avatar" aria-hidden="true">{profile.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initialsOf(name)}</span>
        <div className="sp-head-info">
          <h1>{name}</h1>
          {profile.bio && <p className={"sp-bio" + (isLongBio && !isBioOpen ? " sp-clamp" : "")}>{profile.bio}</p>}
          {isLongBio && <button type="button" className="sp-more-btn" aria-expanded={isBioOpen} onClick={() => setBioOpen(open => !open)}>{isBioOpen ? "Show less" : "Show more"}</button>}
          {views !== undefined && <ul className="sp-stats">
            <li><strong>{compact(views)}</strong> {views === 1 ? "view" : "views"}</li>
            <li><strong>{compact(followers ?? 0)}</strong> {followers === 1 ? "follower" : "followers"}</li>
            <li>{followingHref ? <Link href={followingHref}>{following}</Link> : following}</li>
          </ul>}
        </div>
        {actions && <div className="sp-head-buttons">{actions}</div>}
      </div>
      {facts.length > 0 && <ul className="sp-facts" aria-label="Profile details">{facts.map(fact => {
        const Icon = FACT_ICON[fact.key];
        return <li key={fact.key}>
          <span className="sp-fact-icon" aria-hidden="true"><Icon size={18} /></span>
          <div><span>{fact.label}</span>{fact.value ? <strong className={profile.availability === "OPEN_TO_WORK" && fact.key === "availability" ? "sp-open" : undefined}>{fact.value}</strong> : <Link href={fact.addHref}>Add {fact.label.toLowerCase()}</Link>}</div>
        </li>;
      })}</ul>}
    </header>

    {notices}

    {(isOwner || profile.skills.length > 0) && <section className="sp-skills" aria-labelledby="profile-skills" data-testid="profile-skills">
      <h2 id="profile-skills">Skills</h2>
      {profile.skills.length ? <ul>{profile.skills.map(skill => <li key={skill.slug}>{skill.name}</li>)}</ul> : <Link href="/user/settings?section=profile">Add skills</Link>}
    </section>}

    {sharedWork}

    {work && <>
      <div className="sp-tabs" role="tablist" aria-label="Profile sections">
        {tabs.map(item => <button key={item.key} type="button" role="tab" id={"tab-" + item.key} aria-controls={"panel-" + item.key} aria-selected={tab === item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}
      </div>

      <div role="tabpanel" id={"panel-" + tab} aria-labelledby={"tab-" + tab}>
        {tab === "work" && <WorkPanel list={work} label="Loading proofs" empty={<div className="sp-empty">
          <Grid3x3 size={34} aria-hidden="true" /><h2>No proofs yet</h2><p>{isOwner ? "Publish a proof and it will show up here." : name + " hasn't published a proof yet."}</p>
          {createHref && <Link className="btn" href={createHref}>Create proof</Link>}
        </div>} />}

        {tab === "achievements" && <div className="sp-achievements">
          {profile.badges.length > 0 && <section><h2>Badges</h2><ul className="sp-badge-list">{profile.badges.map(badge => {
            const Icon = BADGE_ICON[badge.type] ?? Award;
            return <li key={badge.id}>
              <span className={"sp-badge-icon sp-badge-" + badge.type.toLowerCase()}><Icon size={20} aria-hidden="true" /></span>
              <div><strong>{badge.label}</strong><small>{badge.challenge ? badge.challenge.title + " · " + badge.challenge.company.displayName + " · " : ""}{new Date(badge.awardedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</small></div>
            </li>;
          })}</ul></section>}
          {profile.challengeHistory.length > 0 && <section><h2>Challenge history</h2><ul className="sp-badge-list">{profile.challengeHistory.map(entry => <li key={entry.id}>
            <span className="sp-badge-icon"><Trophy size={20} aria-hidden="true" /></span>
            <div><strong>{entry.challenge.title}</strong><small>{entry.challenge.company.displayName} · {entry.proofTitle}{entry.winnerRank ? " · Rank #" + entry.winnerRank : ""} · {sentence(entry.status)}</small></div>
          </li>)}</ul></section>}
        </div>}

        {tab === "about" && <div className="sp-about">
          <section><h2>Experience</h2>{profile.experience.length ? <ul className="sp-timeline">{profile.experience.map(entry => <li key={entry.id}><strong>{entry.role}</strong><span>{entry.company}</span><small>{yearSpan(entry.startDate, entry.endDate, entry.isCurrent)}</small>{entry.description && <p>{entry.description}</p>}</li>)}</ul> : <p className="sp-none">No experience listed yet.</p>}</section>
          <section><h2>Education</h2>{profile.education.length ? <ul className="sp-timeline">{profile.education.map(entry => <li key={entry.id}><strong>{entry.institution}</strong><span>{[entry.degree, entry.field].filter(Boolean).join(", ")}</span><small>{yearSpan(entry.startDate, entry.endDate, entry.isCurrent)}</small></li>)}</ul> : <p className="sp-none">No education listed yet.</p>}</section>
          {(profile.email || profile.phone) && <section><h2>Contact</h2><div className="sp-links">
            {profile.email && <a href={"mailto:" + profile.email}><Mail size={14} aria-hidden="true" /> {profile.email}</a>}
            {profile.phone && <a href={"tel:" + profile.phone.replace(/[^\d+]/g, "")}><Phone size={14} aria-hidden="true" /> {profile.phone}</a>}
          </div></section>}
          {links.length > 0 && <section><h2>Links</h2><div className="sp-links">{links.map(link => <a key={link.id} href={link.url} target="_blank" rel="noreferrer"><Link2 size={14} aria-hidden="true" /> {link.label}</a>)}</div></section>}
        </div>}

        {tab === "drafts" && drafts && <WorkPanel list={drafts} label="Loading drafts" empty={<div className="sp-empty"><PenLine size={34} aria-hidden="true" /><h2>No drafts</h2><p>Proofs you save without publishing wait here.</p></div>} />}
      </div>
    </>}
  </div>;
}
