"use client";
/** /user/profile and /user/builders/:username: the shared profile page, with the builder app's buttons and notices. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Lock, MessageSquare, PenLine, Plus, Share2 } from "lucide-react";
import { apiClient, ApiError } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { BuilderProfileView, type WorkItem, type WorkList } from "@/components/builder-profile-view";
import { EmptyState } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import type { ProofDto, PublicBuilderProfileDto, PublicProofDto, User } from "@/types";
import { useCollection } from "./collections";
import { useDirectChat } from "./use-direct-chat";
import { useFollow } from "./use-follow";

const listOf = <T,>(source: ReturnType<typeof useCollection<T>>, item: (value: T) => WorkItem): WorkList =>
  ({ items: source.items.map(item), isLoading: source.loading, error: source.error, hasMore: Boolean(source.cursor), isBusy: source.busy, onMore: () => void source.more(), onRetry: source.reload });
const workItem = (proof: ProofDto | PublicProofDto): WorkItem => ("owner" in proof
  ? { id: proof.id, title: proof.title, href: "/user/explore/" + encodeURIComponent(proof.slug), picture: proof.thumbnailUrl, category: proof.skillCategory?.name, views: proof.metrics.views }
  : { id: proof.id, title: proof.title, href: "/user/proofs/" + proof.id, picture: proof.thumbnailUrl, category: proof.skillCategory?.name, views: proof.views, isLocked: proof.visibility !== "PUBLIC" });
const draftItem = (draft: ProofDto): WorkItem =>
  ({ id: draft.id, title: draft.title || "Untitled", linkLabel: "Continue " + (draft.title || "Untitled"), href: "/user/proofs/" + draft.id + "?edit=1", picture: draft.thumbnailUrl, category: draft.skillCategory?.name });

/** The owner gets Edit, Share, prompts for what is missing, and a Drafts tab. Everyone else gets Follow and Message. */
export function BuilderProfilePage({ username, viewer }: { username: string; viewer: User }) {
  const isOwner = username === viewer.username;
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null), [error, setError] = useState(""), [notFound, setNotFound] = useState(false), [copied, setCopied] = useState(false);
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
    setProfile(null); setError(""); setNotFound(false);
    apiClient("/public/builders/" + encodeURIComponent(username))
      .then((r: { data: PublicBuilderProfileDto }) => { if (live) setProfile(r.data); })
      .catch(e => { if (!live) return; if (e instanceof ApiError && e.status === 404) setNotFound(true); else setError(e instanceof Error ? e.message : "Could not load this profile."); });
    return () => { live = false; };
  }, [username]);

  // Owners see every published proof they own, even when the profile or a proof is not public. Newest first, as visitors see it.
  const published = useCollection<ProofDto | PublicProofDto>(isOwner ? "/proofs?status=PUBLISHED&status=FEATURED&sort=publishedAt&limit=24" : "/public/builders/" + encodeURIComponent(username) + "/proofs?limit=24");
  const drafts = useCollection<ProofDto>(isOwner ? "/proofs?status=DRAFT&sort=updatedAt&limit=24" : "");

  if (notFound) return <EmptyState title="This profile isn't available" description="The builder may have made their profile private, or the link is wrong." action={<Link className="btn btn-secondary" href="/user/explore"><ArrowLeft size={16} /> Back to Explore</Link>} />;
  if (error) return <EmptyState title="Could not load this profile" description={error} action={<button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>Try again</button>} />;
  if (!profile) return <DetailSkeleton />;

  const name = profile.displayName || profile.username, canMessage = profile.allowBuilderMessages !== false;
  async function share() {
    try { await navigator.clipboard.writeText(publicAppHref("/builders/" + profile!.username)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard blocked: the button stays as it was. */ }
  }
  async function confirmFollow() {
    if (!follow.followed) await follow.toggle();
    setAskFollow(false); window.history.replaceState(null, "", window.location.pathname);
  }

  return <BuilderProfileView
    profile={profile}
    isOwner={isOwner}
    followers={isOwner ? profile.followers : follow.followers}
    followingHref={isOwner ? "/user/following" : undefined}
    createHref={isOwner ? "/user/proofs/new" : undefined}
    work={listOf(published, workItem)}
    drafts={isOwner ? listOf(drafts, draftItem) : undefined}
    actions={isOwner ? <>
      <Link className="btn btn-secondary" href="/user/settings?section=profile"><PenLine size={16} aria-hidden="true" /> Edit profile</Link>
      <button type="button" className="btn btn-secondary" onClick={() => void share()}>{copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />} {copied ? "Link copied" : "Share profile"}</button>
    </> : <>
      <button type="button" className={`btn ${follow.followed ? "btn-secondary" : "btn-primary"}`} aria-pressed={follow.followed} disabled={follow.busy} onClick={() => void follow.toggle()}>{follow.followed ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />} {follow.followed ? "Following" : "Follow"}</button>
      {canMessage && <button type="button" className="btn btn-secondary" disabled={chat.busy} onClick={() => void chat.start(profile.username)}><MessageSquare size={16} aria-hidden="true" /> Message</button>}
    </>}
    notices={<>
      {askFollow && !follow.followed && <div className="notice" role="status">
        <span>Follow {name}?</span>{" "}
        <button type="button" className="btn btn-primary" disabled={follow.busy} onClick={() => void confirmFollow()}>Follow</button>{" "}
        <button type="button" className="btn btn-secondary" onClick={() => setAskFollow(false)}>Not now</button>
      </div>}
      {askMessage && canMessage && <div className="notice" role="status">
        <span>Message {name}? Your first message is sent as a request.</span>{" "}
        <button type="button" className="btn btn-primary" disabled={chat.busy} onClick={() => void chat.start(profile.username)}>Write a message</button>{" "}
        <button type="button" className="btn btn-secondary" onClick={() => setAskMessage(false)}>Not now</button>
      </div>}
      {(follow.error || chat.error) && <p role="alert" className="notice notice-danger">{follow.error || chat.error}</p>}
      {isOwner && profile.visibility !== "PUBLIC" && <p className="sp-private-note" role="status"><Lock size={16} aria-hidden="true" /> Your profile is {profile.visibility === "PRIVATE" ? "private, so only you can see it" : "visible to companies only, so other builders can't see it"}. <Link href="/user/settings?section=privacy">Change visibility</Link></p>}
    </>}
  />;
}
