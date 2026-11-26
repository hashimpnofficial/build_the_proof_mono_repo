/* eslint-disable @next/next/no-img-element -- Company media uses expiring signed URLs. */
"use client";
import { DetailSkeleton } from "@/components/common/skeleton";
import "./company-career.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, publicApiClient } from "@/lib/api/client";
import { roleAppHref } from "@/lib/role-apps";

type Profile = {
  id: string;
  displayName: string; slug: string; description: string | null;
  careerHeadline: string | null; careerAbout: string | null; website: string | null;
  industry: string | null; sizeBand: string | null; logoUrl: string | null; coverUrl: string | null;
  gallery: { objectId: string; url: string | null }[];
  socialLinks: { label: string; url: string }[];
  opportunities: { id: string; title: string; slug: string; type: string; workMode: string }[];
  challenges: { id: string; title: string; status: string }[];
  followers: number;
  followed: boolean;
};

type Tab = "jobs" | "challenges";

const builderAppUrl = (process.env.NEXT_PUBLIC_PROOF_BUILDER_APP_URL || "https://proof-builder.buildtheproof.in").replace(/\/$/, "");

async function getAccessToken(): Promise<string | null> {
  try {
    const response = await publicApiClient("/auth/refresh", { method: "POST", body: JSON.stringify({}) });
    return response.data?.accessToken ?? null;
  } catch {
    return null;
  }
}

function redirectToBuilderLogin() {
  const next = encodeURIComponent(window.location.href);
  window.location.assign(`${builderAppUrl}/login?next=${next}`);
}

export function CompanyCareer({ slug }: { slug: string }) {
  const [company, setCompany] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("jobs");
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const token = await getAccessToken();
      try {
        const response = await publicApiClient(
          "/public/companies/" + encodeURIComponent(slug),
          token ? { headers: { Authorization: `Bearer ${token}` } } : {},
        );
        if (!active) return;
        setCompany(response.data);
        setFollowing(Boolean(response.data.followed));
        setFollowers(Number(response.data.followers ?? 0));
      } catch {
        if (active) setError("This company career page is unavailable.");
      }
    }
    void load();
    return () => { active = false; };
  }, [slug]);

  async function toggleFollow() {
    if (!company || followBusy) return;
    setFollowBusy(true);
    setFollowError("");
    try {
      const token = await getAccessToken();
      if (!token) {
        redirectToBuilderLogin();
        return;
      }
      const response = await publicApiClient(`/companies/${company.id}/follow`, {
        method: following ? "DELETE" : "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      const nextFollowing = Boolean(response.data.followed);
      setFollowing(nextFollowing);
      setFollowers(count => Math.max(0, count + (nextFollowing ? 1 : -1)));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        redirectToBuilderLogin();
        return;
      }
      setFollowError(
        err instanceof ApiError && err.status === 403
          ? "Sign in with a builder account to follow companies."
          : "Could not update follow. Please try again.",
      );
    } finally {
      setFollowBusy(false);
    }
  }

  if (error) return <main id="main-content" className="container company-career" style={{ paddingBlock: 80 }}>
    <h1>Company page unavailable</h1><p>{error}</p><Link href="/company-directory">Browse companies</Link>
  </main>;
  if (!company) return <main id="main-content" className="container company-career" style={{ paddingBlock: 48 }}><DetailSkeleton label="Loading company" /></main>;

  const tabButton = (value: Tab, label: string, count: number) => (
    <button
      type="button"
      role="tab"
      id={`${value}-tab`}
      aria-selected={tab === value}
      aria-controls={`${value}-panel`}
      onClick={() => setTab(value)}
      style={{
        border: 0,
        borderBottom: tab === value ? "2px solid #0066e8" : "2px solid transparent",
        background: "transparent",
        color: tab === value ? "#0066e8" : "#60708a",
        padding: "12px 4px",
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      {label} ({count})
    </button>
  );

  return <main id="main-content" className="container company-career" style={{ paddingBlock: 48, maxWidth: 1100 }}>
    {company.coverUrl && <img src={company.coverUrl} alt={company.displayName + " workplace"} style={{ width: "100%", height: 280, objectFit: "cover", borderRadius: 20 }} />}
    <header style={{ paddingBlock: 28 }}>
      {company.logoUrl && <img src={company.logoUrl} alt={company.displayName + " logo"} width={72} height={72} />}
      <p>{company.industry?.replaceAll("_", " ")} · {company.sizeBand?.replace("SIZE_", "").replaceAll("_", " to ")} employees · {followers} {followers === 1 ? "follower" : "followers"}</p>
      <h1>{company.careerHeadline || company.displayName}</h1>
      <p style={{ whiteSpace: "pre-wrap", maxWidth: 760 }}>{company.careerAbout || company.description}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, marginTop: 16 }}>
        {company.website && <a href={company.website} rel="noreferrer" target="_blank">Visit website</a>}
        <button type="button" className="btn btn-secondary" disabled={followBusy} onClick={() => void toggleFollow()}>
          {followBusy ? "Saving..." : following ? "Following" : "Follow"}
        </button>
      </div>
      {followError && <p role="alert" style={{ color: "#b42318", fontSize: 14 }}>{followError}</p>}
    </header>
    <div role="tablist" aria-label="Company highlights" style={{ display: "flex", gap: 24, borderBottom: "1px solid #e1e8f0", marginBottom: 8 }}>
      {tabButton("jobs", "Jobs", company.opportunities.length)}
      {tabButton("challenges", "Challenges", company.challenges.length)}
    </div>
    <section
      id="jobs-panel"
      role="tabpanel"
      aria-labelledby="jobs-tab"
      hidden={tab !== "jobs"}
      style={{ paddingBlock: 24, minHeight: 180 }}
    >
      {company.opportunities.map(o => <article key={o.id} style={{ paddingBlock: 20, borderBottom: "1px solid #e1e8f0" }}>
        <h3>{o.title}</h3><p>{o.type.replaceAll("_", " ")} · {o.workMode.replaceAll("_", " ")}</p>
        <a href={roleAppHref("user", "/opportunities/" + company.slug + "/" + o.slug)}>View role</a>
      </article>)}
      {!company.opportunities.length && <p>No open roles right now.</p>}
    </section>
    <section
      id="challenges-panel"
      role="tabpanel"
      aria-labelledby="challenges-tab"
      hidden={tab !== "challenges"}
      style={{ paddingBlock: 24, minHeight: 180 }}
    >
      {company.challenges.map(c => <p key={c.id}><a href={roleAppHref("user", "/challenges/" + c.id)}>{c.title}</a> · {c.status.replaceAll("_", " ")}</p>)}
      {!company.challenges.length && <p>No published challenges.</p>}
    </section>
    <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 20 }}>
      {company.gallery.map(g => g.url && <img key={g.objectId} src={g.url} alt={company.displayName + " team and workplace"} style={{ width: "100%", borderRadius: 16 }} />)}
    </section>
    <footer style={{ paddingBlock: 32, display: "flex", gap: 20 }}>
      {company.socialLinks.map(s => <a key={s.url} href={s.url} rel="noreferrer" target="_blank">{s.label}</a>)}
    </footer>
  </main>;
}
