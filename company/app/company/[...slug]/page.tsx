import { PortalPage } from "@/components/portal/portal-pages";

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <PortalPage segments={slug}/>;
}
