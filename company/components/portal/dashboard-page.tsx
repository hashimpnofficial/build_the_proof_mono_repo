"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bookmark, Briefcase, Building2, FileText, Search, Zap, type LucideIcon } from "@/lib/icons";
import { useWorkspace, canRecruit } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import { changeText, companyShortcuts, type Change } from "@/lib/dashboard";
import { Feedback, Panel, Skeleton, Empty } from "./ui";
import { StatusBadge } from "@/components/common";

type Summary = { applications: number; shortlisted: number; interviews: number; hired: number; opportunities: number; change?: { applications: Change; shortlisted: Change; interviews: Change; hired: Change }; recent: { id: string; title: string; status: string; createdAt: string; _count: { applications: number } }[] };
const ICONS: Record<string, LucideIcon> = { job: Briefcase, challenge: Zap, talent: Search, applications: FileText, saved: Bookmark, profile: Building2 };

export function DashboardPage() {
  const { data, capabilities } = useWorkspace(), company = data.company!;
  const router = useRouter();
  const [q, setQ] = useState("");
  const result = useResource<{ data: Summary }>("/companies/" + company.id + "/dashboard-summary");
  const stats = result.data?.data;
  const recruit = canRecruit(company);
  const metrics = stats ? [
    { label: "Applications", value: stats.applications, change: stats.change?.applications },
    { label: "Shortlisted", value: stats.shortlisted, change: stats.change?.shortlisted },
    { label: "Interviews", value: stats.interviews, change: stats.change?.interviews },
    { label: "Hired", value: stats.hired, change: stats.change?.hired },
  ] : [];
  return (
    <div className="home">
      <section className="hero" aria-labelledby="home-title">
        <p className="hero-kicker">Welcome back, {company.displayName}</p>
        <h1 id="home-title" className="hero-title">Who will you hire next?</h1>
        <form className="hero-search" role="search" onSubmit={e => { e.preventDefault(); router.push("/company/talent?q=" + encodeURIComponent(q.trim())); }}>
          <Search size={20} aria-hidden="true" />
          <input type="search" aria-label="Search talent" placeholder="Search talent, skills, or keywords" value={q} onChange={e => setQ(e.target.value)} />
        </form>
        <ul className="shortcuts">
          {companyShortcuts(capabilities, recruit).map(s => {
            const Icon = ICONS[s.key] ?? Briefcase;
            return <li key={s.key}><Link className="shortcut" href={s.href}><span className={"shortcut-circle tone-" + s.tone}><Icon size={22} weight="bold" /></span><span className="shortcut-label">{s.label}</span></Link></li>;
          })}
        </ul>
      </section>
      <Feedback message={result.error} error />
      {result.loading ? <Skeleton /> : stats && (
        <section aria-labelledby="numbers-title">
          <div className="home-head"><h2 id="numbers-title">Hiring this month</h2><Link href="/company/applications">Open applications</Link></div>
          <dl className="stat-strip">
            {metrics.map(m => (
              <div key={m.label} aria-label={m.label + ": " + m.value + (m.change ? ", " + m.change.thisMonth + " this month" : "")}>
                <dt>{m.label}</dt>
                <dd>{m.value.toLocaleString()}</dd>
                {m.change && <dd className={"stat-change" + (m.change.thisMonth > m.change.lastMonth ? " up" : m.change.thisMonth < m.change.lastMonth ? " down" : "")}>{changeText(m.change)}</dd>}
              </div>
            ))}
          </dl>
        </section>
      )}
      <Panel title="Recent opportunities" description="Your latest roles and their hiring activity." action={<Link className="text-link" href="/company/opportunities">View all <ArrowRight size={16} /></Link>}>
        {stats?.recent.length
          ? <div className="opportunity-rows">{stats.recent.map(o => <Link href={"/company/opportunities/" + o.id} className="opportunity-row" key={o.id}><span className="icon-box"><Briefcase size={20} /></span><div><strong>{o.title}</strong><small>{new Date(o.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small></div><StatusBadge value={o.status} /><span>{o._count.applications} applicants</span><ArrowRight size={18} /></Link>)}</div>
          : !result.loading && <Empty title="Start your first hiring search" description="Create a role to receive and review applications." action={recruit && <Link className="btn" href="/company/opportunities/new">Post a job</Link>} />}
      </Panel>
    </div>
  );
}
