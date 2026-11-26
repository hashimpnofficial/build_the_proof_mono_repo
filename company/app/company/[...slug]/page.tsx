import type { Metadata } from "next";
import { PortalPage } from "@/components/portal/portal-pages";
import { portalTitle } from "@/lib/page-title";

type Params = { params: Promise<{ slug: string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return { title: portalTitle(slug) };
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  return <PortalPage segments={slug}/>;
}
