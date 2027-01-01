"use client";
/** /builders/:username: the shared profile page, for anyone with the link. Visitors are not signed in here. */
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, MessageSquare, Plus, Share2 } from "lucide-react";
import { BuilderProfileView } from "@/components/builder-profile-view";
import { LoadingSkeleton } from "@/components/common";
import { LostPage } from "@/components/common/lost-page";
import { ThemeRoot } from "@/components/layout/theme-root";
import { getPublicBuilderProfile, getPublicBuilderProofs } from "@/lib/api/public-data";
import { roleAppHref } from "@/lib/role-apps";
import type { PublicBuilderProfileDto, PublicProofDto } from "@/types";

/** Builders write from the builder app and companies from theirs, so Message asks who the visitor is. */
function MessageButton({ profile }: { profile: PublicBuilderProfileDto }) {
  const options = [
    ...(profile.allowBuilderMessages ? [{ label: "Message as a builder", href: roleAppHref("user", `/builders/${encodeURIComponent(profile.username)}?message=1`) }] : []),
    ...(profile.allowMessages && profile.builderId ? [{ label: "Message as a company", href: roleAppHref("company", `/builders/${profile.builderId}`) }] : []),
  ];
  if (!options.length) return null;
  return <DropdownMenu alignment="end" items={options} renderTrigger={props => <button type="button" {...props} className="btn btn-secondary"><MessageSquare size={16} aria-hidden="true" /> Message</button>} />;
}

export function BuilderPage({ username }: { username: string }) {
  const [profile, setProfile] = useState<PublicBuilderProfileDto | null>(null), [isLoading, setLoading] = useState(true), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  const [proofs, setProofs] = useState<PublicProofDto[]>([]), [cursor, setCursor] = useState<string | null>(null), [isBusy, setBusy] = useState(false), [moreError, setMoreError] = useState("");
  const [isCopied, setCopied] = useState(false), shown = useRef(0);

  useEffect(() => {
    const visit = ++shown.current;
    setLoading(true); setError(""); setMoreError(""); setBusy(false);
    Promise.all([getPublicBuilderProfile(username), getPublicBuilderProofs(username)])
      .then(([nextProfile, page]) => { if (visit === shown.current) { setProfile(nextProfile); setProofs(page.items); setCursor(page.nextCursor); } })
      .catch(reason => { if (visit === shown.current) { setProfile(null); if (reason?.status !== 404) setError("Could not load this profile. Please try again."); } })
      .finally(() => { if (visit === shown.current) setLoading(false); });
  }, [username, retry]);

  async function more() {
    if (!cursor || isBusy) return;
    const visit = shown.current;
    setBusy(true); setMoreError("");
    try {
      const page = await getPublicBuilderProofs(username, cursor);
      if (visit !== shown.current) return;
      setProofs(old => [...old, ...page.items.filter(proof => !old.some(item => item.id === proof.id))]); setCursor(page.nextCursor);
    } catch { if (visit === shown.current) setMoreError("Could not load more proofs. Please try again."); }
    finally { if (visit === shown.current) setBusy(false); }
  }
  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard blocked: the button stays as it was. */ }
  }

  if (isLoading) return <main id="main-content" className="container page-section"><LoadingSkeleton /></main>;
  if (error) return <main id="main-content" className="container page-section"><p role="alert">{error}</p><button type="button" className="btn" onClick={() => setRetry(count => count + 1)}>Try again</button></main>;
  if (!profile) return <MissingProfile />;
  return (
    <ThemeRoot>
      <main id="main-content" className="profile-page">
        <BuilderProfileView
          profile={profile}
          actions={<>
            <Link className="btn" href={roleAppHref("user", `/builders/${encodeURIComponent(profile.username)}?follow=1`)}><Plus size={16} aria-hidden="true" /> Follow</Link>
            <MessageButton profile={profile} />
            <button type="button" className="btn btn-secondary" onClick={() => void share()}>{isCopied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />} {isCopied ? "Link copied" : "Share"}</button>
          </>}
          work={{
            items: proofs.map(proof => ({ id: proof.id, title: proof.title, href: `/proofs/${encodeURIComponent(proof.slug)}`, picture: proof.thumbnailUrl, category: proof.skillCategory?.name, views: proof.metrics.views })),
            isLoading: false, error: moreError, hasMore: Boolean(cursor), isBusy, onMore: () => void more(),
          }}
        />
      </main>
    </ThemeRoot>
  );
}

const MissingProfile = () => <LostPage title="This profile isn't available" text="The builder may have made their profile private, or the link is wrong."><Link className="btn" href="/proofs">Explore proofs</Link><Link className="btn btn-secondary" href="/">Go to home</Link></LostPage>;
