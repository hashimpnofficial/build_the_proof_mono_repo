import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyCareer } from "@/components/public/company-career";
import { excerpt, lookupPublic } from "@/lib/server-api";

type Params = { params: Promise<{ slug: string }> };
interface PublicCompany { displayName: string; description: string | null; careerHeadline: string | null; careerAbout: string | null }

const lookup = (slug: string) => lookupPublic<PublicCompany>(`/public/companies/${encodeURIComponent(slug)}`);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookup(slug);
  if (result.status === "not-found") return { title: "Company page not found", robots: { index: false } };
  if (result.status !== "ok") return {};
  const title = `${result.data.displayName}: careers`;
  const description = excerpt(result.data.careerHeadline) ?? excerpt(result.data.careerAbout) ?? excerpt(result.data.description);
  const url = `/companies/${slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", title, description, url },
    twitter: { card: "summary", title, description },
  };
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  if ((await lookup(slug)).status === "not-found") notFound();
  return <CompanyCareer slug={slug} />;
}
