"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Search } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { CardGridSkeleton } from "@/components/common/skeleton";
import { getStageCounts, getStageCountsByRole } from "@/lib/data";
import { jobStatusLabel } from "@/lib/jobs";
import { dayText, STAGES } from "@/lib/review";
import { formatEnumLabel } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { usePagedCollection, useResource, type PageResult } from "@/lib/workspace-api";
import type { ApplicationStageValue, CompanyApplicationDto, OpportunityDto, StageCounts } from "@/types";
import { CandidateReview } from "./candidate-review";
import { PageHero, TalentArt } from "./hero";
import { JobIcon } from "./opportunities-page";
import { Empty, Feedback } from "./ui";
import { CandidateWork } from "./work";

const total = (c: StageCounts | null | undefined) => c ? STAGES.reduce((sum, s) => sum + (c[s] ?? 0), 0) : 0;
const searchParam = (q: string) => q.trim().length >= 2 ? "&q=" + encodeURIComponent(q.trim()) : "";

function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="search-wrap"><Search size={18} /><input aria-label={label} className="input" value={value} onChange={e => onChange(e.target.value)} placeholder={label + "…"} /></div>;
}

/** How a role's candidates are spread over the stages: a bar for the eye, the numbers for reading. */
function StageMix({ title, counts }: { title: string; counts: StageCounts | undefined }) {
  const parts: [string, number][] = [["Applied", counts?.APPLIED ?? 0], ["Under review", counts?.UNDER_REVIEW ?? 0], ["Shortlisted", counts?.SHORTLISTED ?? 0], ["Interview", counts?.INTERVIEW ?? 0], ["Result", (counts?.HIRED ?? 0) + (counts?.REJECTED ?? 0)]];
  return <>
    <div className="wf-mix" aria-hidden="true">{parts.some(p => p[1]) ? parts.map(([label, n], i) => n > 0 && <i key={label} className={"wf-mix-" + i} style={{ flexGrow: n }} />) : <i className="wf-mix-none" />}</div>
    <ul className="wf-mix-key" aria-label={"Candidates by stage for " + title}>{parts.map(([label, n], i) => <li key={label}><i className={"wf-mix-" + i} aria-hidden="true" /><strong>{n}</strong> {label}</li>)}</ul>
  </>;
}

function Roles({ companyId }: { companyId: string }) {
  const [query, setQuery] = useState(""), [counts, setCounts] = useState<Record<string, StageCounts>>({});
  const roles = usePagedCollection<OpportunityDto>(`/companies/${companyId}/opportunities?limit=25${searchParam(query)}`);
  const newest = useResource<PageResult<CompanyApplicationDto>>(`/companies/${companyId}/applications?limit=4`), latest = newest.data?.data ?? [];
  // The numbers are an extra: without them the cards still open.
  useEffect(() => { let live = true; getStageCountsByRole(companyId).then(c => { if (live) setCounts(c); }).catch(() => {}); return () => { live = false; }; }, [companyId]);
  const roleOf = (app: CompanyApplicationDto) => roles.items.find(o => o.id === app.opportunityId)?.title;
  return (
    <div className="wf-page">
      <PageHero eyebrow="Applications" title="See the work first" text="Every candidate sends proof of what they can do. Open a role to look through it." art={<TalentArt />} />
      {latest.length > 0 && !query && <section aria-labelledby="newest-heading">
        <div className="wf-head"><h2 id="newest-heading">Newest work</h2></div>
        <ul className="wf-works four">{latest.map((app, i) => <CandidateWork key={app.id} application={app} index={i} detail={roleOf(app)} />)}</ul>
      </section>}
      <section aria-labelledby="roles-heading">
        <div className="wf-head"><h2 id="roles-heading">Your roles</h2><SearchBox label="Search roles" value={query} onChange={setQuery} /></div>
        <Feedback error message={roles.error} />
        {roles.loading && !roles.items.length ? <CardGridSkeleton cards={3} label="Loading roles" /> : <div className="position-grid">{roles.items.map(o => (
          <article key={o.id} className="position-card">
            <div className="position-head"><JobIcon text={o.title} /><div><h3>{o.title}</h3><p>{formatEnumLabel(o.type)}, {formatEnumLabel(o.workMode).toLowerCase()}</p><StatusBadge value={jobStatusLabel(o.status)} /></div><strong>{o.applicationCount}<small>{o.applicationCount === 1 ? "candidate" : "candidates"}</small></strong></div>
            <StageMix title={o.title} counts={counts[o.id]} />
            <Link className="btn btn-accent" href={"/company/applications?job=" + o.id}>View applications<span className="visually-hidden"> for {o.title}</span></Link>
          </article>
        ))}</div>}
        {roles.cursor && <button type="button" className="btn btn-secondary load-more" disabled={roles.busy} onClick={roles.more}>Load more roles</button>}
        {!roles.loading && !roles.error && !roles.items.length && <Empty title={query ? "No roles match" : "No roles yet"} description={query ? "Try another word." : "Post a job and the work candidates send appears here."} />}
      </section>
    </div>
  );
}

function Candidates({ companyId, jobId, candidateId }: { companyId: string; jobId: string; candidateId: string | null }) {
  const [stage, setStage] = useState<ApplicationStageValue | "">(""), [query, setQuery] = useState("");
  const [counts, setCounts] = useState<StageCounts | null>(null), [countsVersion, setCountsVersion] = useState(0);
  const job = useResource<{ data: OpportunityDto }>("/opportunities/" + jobId);
  // The version makes the list load again after a review changed something, but not while the review is open: its "next candidate" order must hold still.
  const [listVersion, setListVersion] = useState(0), changed = useRef(false);
  const list = usePagedCollection<CompanyApplicationDto>(`/companies/${companyId}/applications?limit=25&opportunityId=${jobId}${stage ? "&stage=" + stage : ""}${searchParam(query)}`, true, listVersion);
  useEffect(() => { let live = true; getStageCounts(companyId, jobId).then(c => { if (live) setCounts(c); }).catch(() => { if (live) setCounts(null); }); return () => { live = false; }; }, [companyId, jobId, countsVersion]);
  useEffect(() => { if (!candidateId && changed.current) { changed.current = false; setListVersion(n => n + 1); } }, [candidateId]);

  if (candidateId) return <CandidateReview key={candidateId} id={candidateId} jobTitle={job.data?.data.title} hiringManagerId={job.data?.data.hiringManager?.id} order={list.items.map(a => a.id)} hasMore={Boolean(list.cursor)} onChanged={() => { changed.current = true; setCountsVersion(n => n + 1); }} />;
  if (job.error) return <Empty title="This role could not be opened" description={job.error} action={<Link className="btn" href="/company/applications">All roles</Link>} />;
  return (
    <div className="wf-page">
      <header className="wf-stack"><div><Link className="text-link" href="/company/applications"><ArrowLeft size={16} /> All roles</Link></div>
        <div className="wf-head" style={{ marginBottom: 0 }}><div><h1 className="wf-title">{job.data?.data.title ?? "Candidates"}</h1><p className="wf-by">{counts ? (total(counts) === 1 ? "1 candidate" : total(counts) + " candidates") : "Candidates and the work they sent"}</p></div><Link className="btn btn-secondary" href={"/company/opportunities/" + jobId}>View job</Link></div>
      </header>
      <div className="wf-head" style={{ marginBottom: 0 }}>
        <div className="wf-tabs" role="group" aria-label="Filter by stage">{(["", ...STAGES] as const).map(s => <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}>{s ? formatEnumLabel(s) : "All"} {counts && <span>{s ? counts[s] ?? 0 : total(counts)}</span>}</button>)}</div>
        <SearchBox label="Search candidates" value={query} onChange={setQuery} />
      </div>
      <Feedback error message={list.error} />
      {list.loading ? <div className="proof-skeleton"><CardGridSkeleton cards={6} label="Loading candidates" /></div> : list.items.length > 0 ? <ul className="wf-works">{list.items.map((app, i) => <CandidateWork key={app.id} application={app} index={i} detail={app.stage === "APPLIED" ? "Applied " + dayText(app.createdAt) : `${formatEnumLabel(app.stage)}, applied ${dayText(app.createdAt)}`} />)}</ul>
        : !list.error && <section className="wf-empty"><h2>{stage || query ? "No candidates match" : "No one has applied yet"}</h2><p>{stage || query ? "Try another stage or search." : "Work that candidates send appears here."}</p></section>}
      {list.cursor && <button type="button" className="btn btn-secondary load-more" disabled={list.busy} onClick={list.more}>Load more</button>}
    </div>
  );
}

/** Roles, then a role's candidates, then one candidate. Each has its own address, so Back and shared links work. */
export function ApplicationsWorkspace() {
  const { data } = useWorkspace(), params = useSearchParams(), company = data.company!, job = params.get("job"), candidate = params.get("candidate");
  return job ? <Candidates key={job} companyId={company.id} jobId={job} candidateId={candidate} /> : <Roles companyId={company.id} />;
}
