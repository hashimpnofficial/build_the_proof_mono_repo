import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProofDetailPage } from "@/components/public/public-pages";
import { excerpt, lookupPublic } from "@/lib/server-api";

type Params = { params: Promise<{ slug: string }> };
interface PublicProof { title: string; summary: string | null; description: string | null; owner?: { username?: string | null } }

const lookup = (slug: string) => lookupPublic<PublicProof>(`/public/proofs/${encodeURIComponent(slug)}`);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookup(slug);
  if (result.status === "not-found") return { title: "Proof not found", robots: { index: false } };
  if (result.status !== "ok") return {};
  const title = result.data.title;
  const description = excerpt(result.data.summary) ?? excerpt(result.data.description);
  const url = `/proofs/${slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", title, description, url },
    twitter: { card: "summary", title, description },
  };
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  // Only a definite "does not exist" is a 404; if the API is briefly unreachable the page still renders.
  if ((await lookup(slug)).status === "not-found") notFound();
  return <ProofDetailPage slug={slug} />;
}
