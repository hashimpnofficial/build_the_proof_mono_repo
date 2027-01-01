"use client";
/** /company/builders/:id: the shared profile page, with Save talent, Message and the work a builder sent to this company. */
import Link from "next/link";
import { Bookmark, MessageSquare } from "lucide-react";
import { BuilderProfileView, WorkGrid, type WorkItem } from "@/components/builder-profile-view";
import { isImage } from "@/components/media-gallery";
import type { ProfileData } from "@/lib/profile-view";
import { canRecruit } from "@/lib/workspace";
import { usePagedCollection } from "@/lib/workspace-api";
import { proofHref, useBuilderReview, type PortfolioProof, type ReviewContext } from "./portfolio-data";
import { Empty, Feedback, Skeleton } from "./ui";

/** What may still be shown of a builder whose profile is no longer open to companies: what came with their application. */
const profileFrom = ({ name, profile }: ReviewContext): ProfileData => ({
  username: profile?.username ?? name, displayName: name, headline: profile?.headline ?? null, bio: profile?.bio ?? null, location: profile?.location ?? null,
  skills: [], badges: [], challengeHistory: [], experience: [], education: [], socialLinks: [],
});

export function BuilderProfilePage({ builderId }: { builderId: string }) {
  const review = useBuilderReview(builderId), { profile, context } = review;
  const proofs = usePagedCollection<PortfolioProof>(review.base + "/proofs?limit=24", Boolean(profile));
  if (review.result.loading || review.shared.loading) return <Skeleton />;
  if (!profile && !context) return <Empty title="Builder profile unavailable" description={review.shared.error || review.result.error || "This profile is private or no longer available."} action={<Link className="btn btn-secondary" href="/company/talent">Back to talent</Link>} />;

  const workItem = (proof: PortfolioProof, isSnapshot = false): WorkItem => ({
    id: proof.id, title: proof.title, href: proofHref(builderId, proof.id, review.query, isSnapshot), category: proof.skillCategory?.name, views: isSnapshot ? undefined : proof.metrics?.views,
    picture: proof.thumbnailUrl ?? proof.files.find(isImage)?.url,
  });
  return <BuilderProfileView
    profile={profile ?? profileFrom(context!)}
    actions={profile && canRecruit(review.company) && <>
      <button type="button" className={profile.saved ? "btn btn-secondary" : "btn"} disabled={review.busy} aria-pressed={profile.saved} onClick={() => void review.save()}><Bookmark size={16} aria-hidden="true" /> {profile.saved ? "Saved talent" : "Save talent"}</button>
      <button type="button" className="btn btn-secondary" disabled={review.busy} onClick={() => void review.message()}><MessageSquare size={16} aria-hidden="true" /> Message</button>
    </>}
    notices={<>
      <Feedback error message={review.error} />
      {!profile && <p className="sp-private-note" role="status">This profile is not open to companies now. You can still see the work that was shared with yours.</p>}
    </>}
    sharedWork={context && <section className="sp-shared" aria-labelledby="shared-work">
      <div className="sp-shared-head">
        <div><h2 id="shared-work">Submitted proof snapshots</h2><p>Work shared with your company at submission time.</p></div>
        <Link className="btn btn-secondary" href={context.sourceHref}>Back to review</Link>
      </div>
      <WorkGrid items={context.proofs.map(proof => workItem(proof, true))} />
    </section>}
    work={profile ? { items: proofs.items.map(proof => workItem(proof)), isLoading: proofs.loading, error: proofs.error, hasMore: Boolean(proofs.cursor), isBusy: proofs.busy, onMore: () => void proofs.more() } : null}
  />;
}
