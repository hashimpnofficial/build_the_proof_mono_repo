"use client";
import { Text } from "@astryxdesign/core/Text";
import { Bookmark, ExternalLink } from "lucide-react";
import Link from "next/link";
import { ThemeRoot } from "@/components/layout/theme-root";
import { ProofShowcase, type ShowcaseAction } from "@/components/proof-showcase";
import { publicAppHref } from "@/lib/role-apps";
import { canRecruit } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import { useBuilderReview, profileHref, type PortfolioProof } from "./portfolio-data";
import { Empty, Feedback, Skeleton } from "./ui";

export function BuilderProofPage({ builderId, proofId }: { builderId: string; proofId: string }) {
  const review = useBuilderReview(builderId), { profile: p, context } = review;
  const result = useResource<{ data: PortfolioProof }>(review.snapshot ? null : review.base + "/proofs/" + proofId);
  const proof = review.snapshot ? context?.proofs.find(item => item.id === proofId) : result.data?.data;
  if (review.result.loading || review.shared.loading || result.loading) return <Skeleton />;
  const back = profileHref(builderId, review.query);
  if (!proof) return <Empty title="Proof unavailable" description={result.error || review.shared.error || "This proof is private, no longer available, or was not shared in this review."} action={<Link className="btn btn-secondary" href={back}>Back to profile</Link>} />;
  // Only people who can recruit may message a builder or save them; everyone may share.
  const recruit = Boolean(p && canRecruit(review.company));
  const actions: ShowcaseAction[] = [
    ...(recruit && p ? [{ key: "save", label: p.saved ? "Saved talent" : "Save talent", icon: Bookmark, primary: true, pressed: p.saved, busy: review.busy, endName: p.saved ? "Remove from saved talent" : "Save this builder", onPress: () => void review.save() }] : []),
    ...(!review.snapshot && p?.visibility === "PUBLIC" && proof.slug ? [{ key: "portfolio", label: "Portfolio", name: "View on portfolio", icon: ExternalLink, href: publicAppHref("/proofs/" + proof.slug), external: true }] : []),
  ];
  return (
    <ThemeRoot>
      <ProofShowcase
        proof={proof}
        owner={{ name: p?.name ?? context?.name ?? "Builder", username: p?.username ?? context?.profile?.username, avatarUrl: p?.avatarUrl, headline: p?.headline ?? context?.profile?.headline, href: back }}
        back={{ href: back, label: "Back to profile" }}
        notice={<>
          <Feedback error message={review.error} />
          {review.snapshot && <Text as="p" className="proof-snapshot-notice">Submitted proof snapshot · This is the version shared with your company.</Text>}
        </>}
        message={recruit ? { busy: review.busy, onPress: () => void review.message() } : undefined}
        actions={actions}
        share
      />
    </ThemeRoot>
  );
}
