"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Calendar, CheckCircle2, ChevronDown, Clock3, FileText, Funnel, Search, Trophy, type LucideIcon } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { CardGridSkeleton } from "@/components/common/skeleton";
import { getStageCounts, getStageCountsByRole } from "@/lib/data";
import { jobListQuery, jobStatusLabel } from "@/lib/jobs";
import { STAGE_KEYS, stageCount, totalCount, type StageKey } from "@/lib/review";
import { formatEnumLabel } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { usePagedCollection } from "@/lib/workspace-api";
import type { OpportunityDto, StageCounts } from "@/types";
import { ApplicationsArt, PageHero } from "./hero";
import { JobIcon } from "./opportunities-page";
import { RoleApplications } from "./role-applications";
import { Empty, Feedback, Pop } from "./ui";

const STAGE_ICON: Record<StageKey, LucideIcon> = { APPLIED: FileText, UNDER_REVIEW: Clock3, SHORTLISTED: CheckCircle2, INTERVIEW: Calendar, RESULT: Trophy };
const JOB_FILTERS: [string, string][] = [["PUBLISHED", "Active roles"], ["CLOSED", "Closed roles"], ["ARCHIVED", "Archived roles"], ["", "All roles"]];

function RoleCard({ role: o, counts }: { role: OpportunityDto; counts: StageCounts | undefined }) {
  const people = counts ? totalCount(counts) : o.applicationCount;
  return (
    <article className="position-card mp-card">
      <div className="position-head">
        <JobIcon text={o.title} size={32} />
        <div><h3>{o.title}</h3><p>{formatEnumLabel(o.type)} • {formatEnumLabel(o.workMode)}</p>{o.status !== "PUBLISHED" && <StatusBadge value={jobStatusLabel(o.status)} />}</div>
        <strong>{people}<small>{people === 1 ? "Applicant" : "Applicants"}</small></strong>
      </div>
      <ul className="mp-stages" aria-label={"Candidates by stage for " + o.title}>{STAGE_KEYS.map(([key, label]) => <li key={key} className={"stage-" + key.toLowerCase()}><i aria-hidden="true" /><strong>{stageCount(counts, key)}</strong><span>{label}</span></li>)}</ul>
      <Link className="mp-open" href={"/company/applications?job=" + o.id}>View Applications<span className="visually-hidden"> for {o.title}</span> <ArrowRight size={18} /></Link>
    </article>
  );
}

function ManageApplications({ companyId }: { companyId: string }) {
  const [typed, setTyped] = useState(""), [q, setQ] = useState(""), [status, setStatus] = useState("PUBLISHED"), [stage, setStage] = useState<StageKey | null>(null);
  const [all, setAll] = useState<StageCounts | null>(null), [byRole, setByRole] = useState<Record<string, StageCounts> | null>(null);
  useEffect(() => { const timer = setTimeout(() => setQ(typed), 250); return () => clearTimeout(timer); }, [typed]);
  const roles = usePagedCollection<OpportunityDto>(`/companies/${companyId}/opportunities?` + jobListQuery({ q, status, sort: "createdAt" }));
  // The numbers are an extra: without them the cards still open.
  useEffect(() => { let live = true; setAll(null); getStageCounts(companyId, { jobStatus: status }).then(c => { if (live) setAll(c); }).catch(() => {}); return () => { live = false; }; }, [companyId, status]);
  useEffect(() => { let live = true; getStageCountsByRole(companyId).then(c => { if (live) setByRole(c); }).catch(() => {}); return () => { live = false; }; }, [companyId]);

  const isPicking = stage !== null && byRole !== null, shown = isPicking ? roles.items.filter(o => stageCount(byRole[o.id], stage) > 0) : roles.items;
  // A stage has to look through every role, not only the ones loaded so far.
  const { cursor, busy, error, more } = roles, isLoadingRest = isPicking && Boolean(cursor) && !error;
  useEffect(() => { if (isLoadingRest && !busy) void more(); }, [isLoadingRest, busy, more]);

  const stageName = STAGE_KEYS.find(([key]) => key === stage)?.[1], isSearching = q.trim().length >= 2;
  const nothing: [string, string] = isPicking ? [`No roles with candidates in ${stageName}`, "Choose another stage, or click it again to see every role."]
    : isSearching ? ["No roles match", "Try another word."] : status === "PUBLISHED" ? ["No active roles", "Post a job, and the people who apply appear here."] : ["No roles here", "Choose other roles in the filter."];
  return (
    <div className="wf-page mp-page">
      <PageHero eyebrow="Applications" title={<>Manage <span>Applications</span></>} text="Track applications for all your open roles in one place." art={<ApplicationsArt />} action={<a className="btn mp-jump" href="#open-positions">Applications</a>} />
      <div className="mp-boxes" role="group" aria-label="Show roles by stage">{STAGE_KEYS.map(([key, label]) => {
        const Icon = STAGE_ICON[key];
        return <button key={key} type="button" className={"mp-box stage-" + key.toLowerCase()} aria-pressed={stage === key} disabled={!byRole} onClick={() => setStage(old => old === key ? null : key)}><Icon size={28} weight="fill" aria-hidden="true" /><span>{label}</span><b>{all ? stageCount(all, key) : "–"}</b></button>;
      })}</div>
      <section id="open-positions" aria-labelledby="roles-heading">
        <div className="mp-head">
          <div><h2 id="roles-heading">{status === "PUBLISHED" ? "Open Positions" : JOB_FILTERS.find(([value]) => value === status)![1]}</h2><p>View and manage applications for each role. Click a role to see candidates.</p></div>
          <div className="search-wrap"><Search size={19} /><input aria-label="Search roles" className="input" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Search roles…" /></div>
          <Pop className="filter-pop" summary={<><Funnel size={19} /> Filter<ChevronDown size={16} /></>}><fieldset><legend>Roles to show</legend>{JOB_FILTERS.map(([value, text]) => <label key={text}><input type="radio" name="role-status" checked={status === value} onChange={() => setStatus(value)} /> {text}</label>)}</fieldset></Pop>
        </div>
        <Feedback error message={error} />
        {(roles.loading && !roles.items.length) || (isLoadingRest && !shown.length) ? <CardGridSkeleton cards={6} label="Loading roles" /> : <div className="position-grid">{shown.map(o => <RoleCard key={o.id} role={o} counts={byRole?.[o.id]} />)}</div>}
        {cursor && !isPicking && <button type="button" className="btn btn-secondary load-more" disabled={busy} onClick={more}>Load more roles</button>}
        {!roles.loading && !error && !shown.length && !isLoadingRest && <Empty title={nothing[0]} description={nothing[1]} />}
      </section>
    </div>
  );
}

/** Roles, then a role's candidates, then one candidate. Each has its own address, so Back and shared links work. */
export function ApplicationsWorkspace() {
  const { data } = useWorkspace(), params = useSearchParams(), company = data.company!, job = params.get("job"), candidate = params.get("candidate");
  return job ? <RoleApplications key={job} companyId={company.id} jobId={job} candidateId={candidate} /> : <ManageApplications companyId={company.id} />;
}
