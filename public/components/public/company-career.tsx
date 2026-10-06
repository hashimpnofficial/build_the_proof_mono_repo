/* eslint-disable @next/next/no-img-element -- Company media uses expiring signed URLs. */
"use client";
import "./company-career.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { publicApiClient } from "@/lib/api/client";
import { roleAppHref } from "@/lib/role-apps";

type Profile = {
  displayName: string; slug: string; description: string | null;
  careerHeadline: string | null; careerAbout: string | null; website: string | null;
  industry: string | null; sizeBand: string | null; logoUrl: string | null; coverUrl: string | null;
  gallery: { objectId: string; url: string | null }[];
  socialLinks: { label: string; url: string }[];
  opportunities: { id: string; title: string; slug: string; type: string; workMode: string }[];
  challenges: { id: string; title: string; status: string }[];
};

export function CompanyCareer({ slug }: { slug: string }) {
  const [company, setCompany] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    publicApiClient("/public/companies/" + encodeURIComponent(slug))
      .then(r => { if (active) setCompany(r.data); })
      .catch(() => { if (active) setError("This company career page is unavailable."); });
    return () => { active = false; };
  }, [slug]);
  if (error) return <main className="container company-career" style={{ paddingBlock: 80 }}>
    <h1>Company page unavailable</h1><p>{error}</p><Link href="/companies">Browse companies</Link>
  </main>;
  if (!company) return <main className="container company-career" style={{ paddingBlock: 80 }} role="status">Loading company…</main>;
  return <main className="container company-career" style={{ paddingBlock: 48, maxWidth: 1100 }}>
    {company.coverUrl && <img src={company.coverUrl} alt={company.displayName + " workplace"} style={{ width: "100%", height: 280, objectFit: "cover", borderRadius: 20 }} />}
    <header style={{ paddingBlock: 28 }}>
      {company.logoUrl && <img src={company.logoUrl} alt={company.displayName + " logo"} width={72} height={72} />}
      <p>{company.industry?.replaceAll("_", " ")} · {company.sizeBand?.replace("SIZE_", "").replaceAll("_", "–")} employees</p>
      <h1>{company.careerHeadline || company.displayName}</h1>
      <p style={{ whiteSpace: "pre-wrap", maxWidth: 760 }}>{company.careerAbout || company.description}</p>
      {company.website && <a href={company.website} rel="noreferrer" target="_blank">Visit website ↗</a>}
    </header>
    <section><h2>Open roles</h2>
      {company.opportunities.map(o => <article key={o.id} style={{ paddingBlock: 20, borderBottom: "1px solid #e1e8f0" }}>
        <h3>{o.title}</h3><p>{o.type.replaceAll("_", " ")} · {o.workMode.replaceAll("_", " ")}</p>
        <a href={roleAppHref("user", "/opportunities/" + company.slug + "/" + o.slug)}>View role →</a>
      </article>)}
      {!company.opportunities.length && <p>No open roles right now.</p>}
    </section>
    <section style={{ paddingBlock: 32 }}><h2>Challenges</h2>
      {company.challenges.map(c => <p key={c.id}><a href={roleAppHref("user", "/challenges/" + c.id)}>{c.title} →</a> · {c.status}</p>)}
      {!company.challenges.length && <p>No published challenges.</p>}
    </section>
    <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 20 }}>
      {company.gallery.map(g => g.url && <img key={g.objectId} src={g.url} alt={company.displayName + " team and workplace"} style={{ width: "100%", borderRadius: 16 }} />)}
    </section>
    <footer style={{ paddingBlock: 32, display: "flex", gap: 20 }}>
      {company.socialLinks.map(s => <a key={s.url} href={s.url} rel="noreferrer" target="_blank">{s.label} ↗</a>)}
    </footer>
  </main>;
}
