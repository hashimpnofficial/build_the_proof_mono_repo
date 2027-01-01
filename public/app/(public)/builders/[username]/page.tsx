import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuilderPage } from "@/components/public/builder-page";
import { excerpt, lookupPublic } from "@/lib/server-api";

type Params = { params: Promise<{ username: string }> };
interface PublicBuilder { username: string; displayName?: string | null; headline: string | null; bio: string | null }

const lookup = (username: string) => lookupPublic<PublicBuilder>(`/public/builders/${encodeURIComponent(username)}`);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username } = await params;
  const result = await lookup(username);
  if (result.status === "not-found") return { title: "Builder not found", robots: { index: false } };
  if (result.status !== "ok") return {};
  const title = `${result.data.displayName || result.data.username}${result.data.headline ? `: ${result.data.headline}` : ""}`;
  const description = excerpt(result.data.bio) ?? excerpt(result.data.headline) ?? "A Proof Builder portfolio on Build The Proof.";
  const url = `/builders/${username}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "profile", title, description, url },
    twitter: { card: "summary", title, description },
  };
}

export default async function Page({ params }: Params) {
  const { username } = await params;
  if ((await lookup(username)).status === "not-found") notFound();
  return <BuilderPage username={username} />;
}
