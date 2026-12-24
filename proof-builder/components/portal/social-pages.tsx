/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/**
 * The social side of the builder workspace: Explore (every builder's published proofs), a proof
 * opened from Explore, and the builders you follow. Profiles are in builder-profile.tsx.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bookmark, Search, Sparkles } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { apiClient, ApiError } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { readProofFilters } from "@/lib/proof-filters";
import { ProofShowcase } from "@/components/proof-showcase";
import { useFollow } from "./use-follow";
import { useDirectChat } from "./use-direct-chat";
import { DetailSkeleton } from "@/components/common/skeleton";
import { EmptyState } from "@/components/common";
import { More, State, useBookmarks, useCollection, useDebounced } from "./collections";
import { ExploreCard } from "./explore-card";
import { GridSkeleton } from "./ui/cards";
import { matAt } from "./ui/cover";
import { PageHero } from "./ui/hero";
import { ProofFiltersButton, useProofFilters } from "./ui/proof-filters";
import { WavesArt } from "./ui/art";
import type { AppData } from "@/lib/data";
import type { PublicProofDto, User } from "@/types";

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
    {result.loading ? <GridSkeleton label="Loading proofs" height={210} gridClass="explore-grid" />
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
          .then((m: { data: PublicProofDto[] }) => { if (live) setMore(m.data.filter(p => p.slug !== slug).slice(0, 4)); }).catch(() => {});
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
