import type { MetadataRoute } from "next";
import { lookupList, SITE_URL } from "@/lib/server-api";

// Rebuilt at most hourly; if the API is down the static pages are still listed.
export const revalidate = 3600;

// /about renders the same page as /how-it-works and points its canonical there, so it is left out.
const STATIC_PATHS = ["", "/proofs", "/company-directory", "/companies", "/how-it-works", "/contact", "/terms", "/privacy"];

interface ProofItem { slug: string; publishedAt: string | null; owner?: { username?: string | null } }
interface CompanyItem { slug: string }

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: path === "" ? "daily" : "weekly" }));

  const [proofs, companies] = await Promise.all([
    lookupList<ProofItem>("/public/proofs"),
    lookupList<CompanyItem>("/public/companies"),
  ]);

  const builders = new Set<string>();
  if (proofs) {
    for (const proof of proofs) {
      entries.push({ url: `${SITE_URL}/proofs/${encodeURIComponent(proof.slug)}`, lastModified: proof.publishedAt ?? undefined, changeFrequency: "weekly" });
      if (proof.owner?.username) builders.add(proof.owner.username);
    }
  }
  for (const username of builders) entries.push({ url: `${SITE_URL}/builders/${encodeURIComponent(username)}`, changeFrequency: "weekly" });
  if (companies) {
    for (const company of companies) entries.push({ url: `${SITE_URL}/companies/${encodeURIComponent(company.slug)}`, changeFrequency: "weekly" });
  }
  return entries;
}
