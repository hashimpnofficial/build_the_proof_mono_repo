"use client";
/** Everyone who applied to one role: stage tabs, search, filters and a table. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Briefcase, ChevronDown, ExternalLink, FileText, Funnel, MapPin, Search, Trophy } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { ListSkeleton } from "@/components/common/skeleton";
import { getStageCounts } from "@/lib/data";
import { jobStatusLabel } from "@/lib/jobs";
import { pageNumbers, placeFact, isFinal, STAGE_LABEL, totalCount } from "@/lib/review";
import { formatEnumLabel } from "@/lib/utils";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { useResource } from "@/lib/workspace-api";
import type { ApplicationStageValue, CompanyApplicationDto, OpportunityDto, StageCounts } from "@/types";
import { CandidateReview } from "./candidate-review";
import { JobIcon, shortDay } from "./opportunities-page";
import { ActionMenu, Empty, Feedback, Pop, type MenuItem } from "./ui";
import { UpdateStatusDialog } from "./update-status-dialog";
import { Photo, reviewHref } from "./work";

const PAGE = 10;
const TABS: (ApplicationStageValue | "")[] = ["", "APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW", "HIRED"];
type Page = { data: CompanyApplicationDto[]; meta: { total: number } };
type Filters = { proofs: boolean; days: number; /** Fixed when chosen, so the list does not reload by itself. */ after: string; withdrawn: boolean };
const NO_FILTERS: Filters = { proofs: false, days: 0, after: "", withdrawn: false };

export function StagePill({ application: a }: { application: Pick<CompanyApplicationDto, "stage" | "withdrawnAt"> }) {
  return <span className={"stage-pill stage-" + (a.withdrawnAt ? "withdrawn" : a.stage.toLowerCase())}>{a.withdrawnAt ? "Withdrawn" : STAGE_LABEL[a.stage]}</span>;
}

function FilterMenu({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const active = Number(filters.proofs) + Number(filters.days > 0) + Number(filters.withdrawn);
  return (
    <Pop className="filter-pop" summary={<><Funnel size={19} /> Filter{active > 0 && <b>{active}<span className="visually-hidden"> active</span></b>}<ChevronDown size={16} /></>}>
      <fieldset><legend>Applied</legend>{([[0, "Any time"], [7, "Last 7 days"], [30, "Last 30 days"]] as const).map(([days, text]) => <label key={days}><input type="radio" name="applied-within" checked={filters.days === days} onChange={() => onChange({ ...filters, days, after: days ? new Date(Date.now() - days * 864e5).toISOString() : "" })} /> {text}</label>)}</fieldset>
      <fieldset><legend>Show</legend>
        <label><input type="checkbox" checked={filters.proofs} onChange={e => onChange({ ...filters, proofs: e.target.checked })} /> Only with proofs</label>
        <label><input type="checkbox" checked={filters.withdrawn} onChange={e => onChange({ ...filters, withdrawn: e.target.checked })} /> Also withdrawn</label>
      </fieldset>
      {active > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(NO_FILTERS)}>Clear filters</button>}
    </Pop>
  );
}

function RoleHead({ job }: { job: OpportunityDto | undefined }) {
  const place = job && placeFact(job);
  return (
    <header className="ra-head">
      <Link className="ra-back" href="/company/applications"><ArrowLeft size={18} /> Back to Manage Applications</Link>
      <div className="ra-role">
        <span className="ra-icon"><JobIcon text={job?.title ?? ""} size={52} /></span>
        <div className="ra-copy">
          <div className="ra-title"><h1>{job?.title ?? "Candidates"}</h1>{job && <StatusBadge value={jobStatusLabel(job.status)} />}</div>
          {job && place && <p className="ra-facts"><span><Briefcase size={17} /> {formatEnumLabel(job.type)}</span><span><MapPin size={17} /> {place.label === "Where" ? place.value : `${place.value}, ${place.label}`}</span></p>}
          {job?.description && <p className="ra-text">{job.description}</p>}
        </div>
        {job && <Link className="btn btn-secondary" href={"/company/opportunities/" + job.id}>View Job Details <ExternalLink size={18} /></Link>}
      </div>
    </header>
  );
}

function Pages({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE)), first = (page - 1) * PAGE + 1;
  return (
    <div className="ap-foot">
      <p role="status">Showing {first}–{Math.min(page * PAGE, total)} of {total} {total === 1 ? "candidate" : "candidates"}</p>
      {pages > 1 && <nav aria-label="Pages">
        <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><ArrowLeft size={16} /></button>
        {pageNumbers(page, pages).map((n, i) => n ? <button key={i} type="button" aria-label={"Page " + n} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>{n}</button> : <span key={i} aria-hidden="true">…</span>)}
        <button type="button" aria-label="Next page" disabled={page === pages} onClick={() => onPage(page + 1)}><ArrowRight size={16} /></button>
      </nav>}
    </div>
  );
}

export function RoleApplications({ companyId, jobId, candidateId }: { companyId: string; jobId: string; candidateId: string | null }) {
  const { data, auth, capabilities } = useWorkspace(), recruit = canRecruit(data.company!);
  const [stage, setStage] = useState<ApplicationStageValue | "">(""), [typed, setTyped] = useState(""), [q, setQ] = useState(""), [filters, setFilters] = useState(NO_FILTERS), [page, setPage] = useState(1);
  const [counts, setCounts] = useState<StageCounts | null>(null), [countsVersion, setCountsVersion] = useState(0);
  const [updating, setUpdating] = useState<string | null>(null), [message, setMessage] = useState("");
  const job = useResource<{ data: OpportunityDto }>("/opportunities/" + jobId), role = job.data?.data;
  const query = new URLSearchParams({ opportunityId: jobId, limit: String(PAGE), page: String(page), ...(stage && { stage }), ...(q && { q }), ...(filters.proofs && { hasProofs: "true" }), ...(filters.after && { appliedAfter: filters.after }), ...(filters.withdrawn && { includeWithdrawn: "true" }) });
  const list = useResource<Page>(`/companies/${companyId}/applications?${query}`);
  // The last page stays on screen while the next one loads, so the table does not jump.
  const last = useRef<Page | null>(null);
  if (list.data) last.current = list.data;
  const shown = list.data ?? (list.loading ? last.current : null), rows = shown?.data ?? [], total = shown?.meta.total ?? 0;

  useEffect(() => { const timer = setTimeout(() => { const next = typed.trim().length >= 2 ? typed.trim() : ""; setQ(old => { if (old !== next) setPage(1); return next; }); }, 250); return () => clearTimeout(timer); }, [typed]);
  useEffect(() => { let live = true; getStageCounts(companyId, { opportunityId: jobId }).then(c => { if (live) setCounts(c); }).catch(() => { if (live) setCounts(null); }); return () => { live = false; }; }, [companyId, jobId, countsVersion]);
  // After a review changed something the list loads again, but not while the review is open: its "next candidate" order must hold still.
  const changed = useRef(false), reload = list.reload;
  useEffect(() => { if (!candidateId && changed.current) { changed.current = false; reload(); } }, [candidateId, reload]);
  // The last candidate of the last page moved to another tab.
  useEffect(() => { if (list.data && !list.data.data.length && page > 1) setPage(1); }, [list.data, page]);

  if (candidateId) return <CandidateReview key={candidateId} id={candidateId} jobTitle={role?.title} hiringManagerId={role?.hiringManager?.id} order={rows.map(a => a.id)} offset={(page - 1) * PAGE} total={total} onNextPage={() => setPage(p => p + 1)} onChanged={() => { changed.current = true; setCountsVersion(n => n + 1); }} />;
  if (job.error) return <Empty title="This role could not be opened" description={job.error} action={<Link className="btn" href="/company/applications">All roles</Link>} />;

  const canManage = recruit || (data.company!.yourRole === "HIRING_MANAGER" && role?.hiringManager?.id === auth.profile?.id);
  const isFiltered = Boolean(stage || q || filters.proofs || filters.days || filters.withdrawn), app = rows.find(a => a.id === updating);
  const menuFor = (a: CompanyApplicationDto): MenuItem[] => [
    ...(canManage && !isFinal(a.stage) && !a.withdrawnAt ? [{ label: "Update status", onClick: () => { setMessage(""); setUpdating(a.id); } }] : []),
    ...(recruit && capabilities.messages ? [{ label: "Message", href: "/company/messages?builderId=" + a.builderId }] : []),
    { label: "View portfolio", href: `/company/builders/${a.builderId}?applicationId=${a.id}` },
  ];
  return (
    <div className="wf-page ra-page">
      <RoleHead job={role} />
      <div className="ra-tabs" role="group" aria-label="Filter by stage">
        {[...TABS, ...(counts?.REJECTED || stage === "REJECTED" ? ["REJECTED" as const] : [])].map(s => (
          <button key={s} type="button" aria-pressed={stage === s} className={"ra-tab stage-" + (s || "all").toLowerCase()} onClick={() => { setStage(s); setPage(1); }}>
            <span aria-hidden="true">{s === "" ? <FileText size={24} /> : s === "HIRED" ? <Trophy size={24} weight="fill" /> : <i />}</span>
            <span>{s ? STAGE_LABEL[s] : "All"}{counts && <small>({s ? counts[s] ?? 0 : totalCount(counts)})</small>}</span>
          </button>
        ))}
      </div>
      <div className="ra-tools">
        <div className="search-wrap"><Search size={20} /><input aria-label="Search applicants" className="input" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Search applicants…" title="Search by name or skill" /></div>
        <FilterMenu filters={filters} onChange={next => { setFilters(next); setPage(1); }} />
      </div>
      <Feedback error message={list.error} />{list.error && <button type="button" className="btn btn-secondary load-more" onClick={reload}>Try again</button>}<Feedback message={message} />
      {list.loading && !shown ? <ListSkeleton rows={6} label="Loading candidates" /> : rows.length > 0 ? (
        <div className="ap-card" aria-busy={list.loading || undefined}>
          {/* The roles keep it a table for screen readers on phones, where each row is drawn as a card. */}
          <table role="table" className="ap-table" aria-label={"Candidates for " + (role?.title ?? "this role")}>
            <thead role="rowgroup"><tr role="row">{["Candidate", "Skills", "Applied On", "Status", "Action"].map(h => <th key={h} role="columnheader" scope="col">{h}</th>)}</tr></thead>
            <tbody role="rowgroup">{rows.map((a, i) => (
              <tr key={a.id} role="row" data-testid="candidate-row">
                <td role="cell" className="ap-who"><div><Photo name={a.applicant.displayName} url={a.applicant.avatarUrl} /><strong>{a.applicant.displayName}</strong></div></td>
                <td role="cell" className="ap-skills">{a.applicant.skills.slice(0, 3).map(s => <span className="skill-tag" key={s.id}>{s.name}</span>)}{a.applicant.skills.length > 3 && <span className="subtle">+{a.applicant.skills.length - 3}<span className="visually-hidden"> more</span></span>}{!a.applicant.skills.length && <span className="subtle">None added</span>}</td>
                <td role="cell" className="ap-date"><span className="ap-label" aria-hidden="true">Applied on </span>{shortDay(a.createdAt)}</td>
                <td role="cell" className="ap-status"><StagePill application={a} /></td>
                <td role="cell" className="ap-action"><div><Link id={"application-review-" + a.id} className="btn btn-secondary" href={reviewHref(a)}>View Profile<span className="visually-hidden">: {a.applicant.displayName}</span></Link><ActionMenu label={"Actions for " + a.applicant.displayName} items={menuFor(a)} isUp={rows.length > 3 && i >= rows.length - 2} /></div></td>
              </tr>
            ))}</tbody>
          </table>
          <Pages page={page} total={total} onPage={setPage} />
        </div>
      ) : !list.error && <section className="wf-empty"><h2>{isFiltered ? "No candidates match" : "No one has applied yet"}</h2><p>{isFiltered ? "Try another stage, search or filter." : "Candidates appear here as soon as they apply."}</p></section>}
      {app && <UpdateStatusDialog app={app} onClose={() => setUpdating(null)} onDone={(next, done) => {
        list.setData(old => old && { ...old, data: old.data.map(a => a.id === next.id ? next : a) });
        if (done) { setMessage(`${next.applicant.displayName}: ${done}`); setCountsVersion(n => n + 1); reload(); }
      }} />}
    </div>
  );
}
