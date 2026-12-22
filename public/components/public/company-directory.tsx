/* eslint-disable @next/next/no-img-element -- Company logos use expiring signed URLs. */
"use client";
import { CardGridSkeleton } from "@/components/common/skeleton";
import "./company-directory.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { publicApiClient } from "@/lib/api/client";

type DirectoryCompany = {
  id: string; slug: string; displayName: string; industry: string | null; sizeBand: string | null;
  summary: string | null; logoUrl: string | null; coverUrl?: string | null; followers: number; openJobs: number; openChallenges: number;
};
type Page = { data: DirectoryCompany[]; meta: { nextCursor: string | null; hasMore: boolean } };

const INDUSTRIES = ["TECHNOLOGY", "FINANCE", "HEALTHCARE", "EDUCATION", "RETAIL", "MANUFACTURING", "MEDIA", "CONSULTING", "NONPROFIT", "GOVERNMENT", "HOSPITALITY", "TRANSPORT", "ENERGY", "REAL_ESTATE", "OTHER"];
const label = (value: string) => value.toLowerCase().split("_").map(w => w[0]!.toUpperCase() + w.slice(1)).join(" ");
const SIZES: Record<string, string> = { SIZE_1_10: "1–10 people", SIZE_11_50: "11–50 people", SIZE_51_200: "51–200 people", SIZE_201_500: "201–500 people", SIZE_501_1000: "501–1,000 people", SIZE_1001_5000: "1,001–5,000 people", SIZE_5000_PLUS: "5,000+ people" };
/** A steady colour for a company without a cover photo. */
const tone = (name: string) => [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 5;
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function CompanyDirectory() {
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("");
  const [items, setItems] = useState<DirectoryCompany[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const search = () => {
    const params = new URLSearchParams({ limit: "12" });
    if (query.trim().length >= 2) params.set("q", query.trim());
    if (industry) params.set("industry", industry);
    return params;
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      publicApiClient("/public/companies?" + search())
        .then((page: Page) => { if (active) { setItems(page.data); setCursor(page.meta.nextCursor); } })
        .catch(() => { if (active) { setItems([]); setCursor(null); setError("Could not load companies. Please try again."); } })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, industry, retry]);

  async function more() {
    if (!cursor || busy) return;
    setBusy(true);
    try {
      const params = search();
      params.set("cursor", cursor);
      const page: Page = await publicApiClient("/public/companies?" + params);
      setItems(old => [...old, ...page.data]);
      setCursor(page.meta.nextCursor);
    } catch {
      setError("Could not load more companies.");
    } finally {
      setBusy(false);
    }
  }

  const filtered = query.trim().length >= 2 || Boolean(industry);
  return (
    <main id="main-content" className="company-directory">
      <header className="directory-hero">
        <div className="container">
          <h1>Find companies</h1>
          <p className="directory-lead">Browse teams that hire from real work. Open a company to see its jobs, live challenges and how it works with builders.</p>
          <div className="directory-toolbar">
            <label className="directory-search"><Search size={20} aria-hidden="true" /><input type="search" aria-label="Search companies" placeholder="Search by company name…" value={query} onChange={e => setQuery(e.target.value)} /></label>
            <select aria-label="Industry" value={industry} onChange={e => setIndustry(e.target.value)}>
              <option value="">All industries</option>
              {INDUSTRIES.map(value => <option key={value} value={value}>{label(value)}</option>)}
            </select>
          </div>
        </div>
      </header>
      <div className="container directory-results">
        {loading && <CardGridSkeleton label="Loading companies" />}
        {!loading && error && (
          <div className="directory-state" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-pill" onClick={() => setRetry(v => v + 1)}>Try again</button>
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="directory-state">
            <span className="directory-none" aria-hidden="true"><i /><i /><i /></span>
            <h2>{filtered ? "No companies match your search yet." : "The first company pages are on their way"}</h2>
            <p>{filtered ? "Try a shorter name or another industry." : "Hiring? Set up your company page and builders will find it here."}</p>
            {filtered
              ? <button type="button" className="btn btn-secondary btn-pill" onClick={() => { setQuery(""); setIndustry(""); }}>Show all companies</button>
              : <Link className="btn btn-pill" href="/companies">See how it works for companies</Link>}
          </div>
        )}
        {!loading && items.length > 0 && (
          <div className="directory-grid">
            {items.map(company => (
              <article className="directory-card" key={company.id}>
                <div className={`directory-cover tone-${tone(company.displayName)}`}>{company.coverUrl && <img src={company.coverUrl} alt="" loading="lazy" />}</div>
                <span className="directory-logo" aria-hidden="true">{company.logoUrl ? <img src={company.logoUrl} alt="" /> : company.displayName.charAt(0).toUpperCase()}</span>
                <h2><Link href={`/companies/${company.slug}`}>{company.displayName}</Link></h2>
                <span className="directory-meta">{[company.industry && label(company.industry), company.sizeBand && (SIZES[company.sizeBand] ?? label(company.sizeBand))].filter(Boolean).join(", ") || "Company"}</span>
                <p className="directory-summary">{company.summary ?? "This company has not added a description yet."}</p>
                <ul className="directory-stats">
                  <li className={company.openJobs ? "is-open" : ""}>{plural(company.openJobs, "open job")}</li>
                  {company.openChallenges > 0 && <li>{plural(company.openChallenges, "challenge")}</li>}
                  <li>{plural(company.followers, "follower")}</li>
                </ul>
              </article>
            ))}
          </div>
        )}
        {!loading && cursor && <button type="button" className="btn btn-secondary btn-pill directory-more" disabled={busy} onClick={more}>{busy ? "Loading…" : "Load more"}</button>}
      </div>
    </main>
  );
}
