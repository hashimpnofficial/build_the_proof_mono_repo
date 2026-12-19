"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Briefcase, Calendar, ChartBar, Code2, Megaphone, MoreVertical, Palette, Plus, Search, Users, type LucideIcon } from "@/lib/icons";
import { ListSkeleton } from "@/components/common/skeleton";
import { StatusBadge } from "@/components/common";
import { archiveOpportunity, closeOpportunity, duplicateOpportunity, publishOpportunity, restoreOpportunity } from "@/lib/data";
import { JOB_STATUSES, jobActions, jobListQuery, jobLook, jobStatusLabel, type JobAction, type JobLook } from "@/lib/jobs";
import { canRecruit } from "@/lib/workspace";
import { usePagedCollection } from "@/lib/workspace-api";
import type { OpportunityDto } from "@/types";
import { BriefcaseArt, PageHero } from "./hero";
import type { DataProfileProps } from "./shared";
import { Empty, Feedback } from "./ui";

const ICONS: Record<JobLook["icon"], LucideIcon> = { code: Code2, megaphone: Megaphone, chart: ChartBar, palette: Palette, briefcase: Briefcase };
export const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const applicants = (n: number) => n + (n === 1 ? " applicant" : " applicants");

export function JobIcon({ text }: { text: string }) {
  const look = jobLook(text), Icon = ICONS[look.icon];
  return <span className={"job-icon job-icon-" + look.tone} aria-hidden="true"><Icon size={26} weight="duotone" /></span>;
}

const LABEL: Record<JobAction, string> = { edit: "Edit", publish: "Publish", close: "Close", archive: "Archive", restore: "Restore", duplicate: "Duplicate" };
const RUN = { publish: publishOpportunity, close: closeOpportunity, archive: archiveOpportunity, restore: restoreOpportunity, duplicate: duplicateOpportunity };
const DONE = { publish: "is now active", close: "is closed", archive: "is archived", restore: "is restored" };

/** The three-dot menu on a job card. Closes on Escape, on a click elsewhere and after a choice. */
function JobMenu({ title, actions, busy, onChoose }: { title: string; actions: JobAction[]; busy: boolean; onChoose: (action: JobAction) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  if (!actions.length) return null;
  return (
    <div className="job-menu" ref={box}>
      <button type="button" ref={button} className="job-menu-button" aria-label={"Actions for " + title} aria-expanded={open} disabled={busy} onClick={() => setOpen(v => !v)}><MoreVertical size={20} weight="bold" /></button>
      {open && <div className="job-menu-list">{actions.map(a => <button type="button" key={a} onClick={() => { setOpen(false); onChoose(a); }}>{LABEL[a]}</button>)}</div>}
    </div>
  );
}

export function OpportunitiesPage({ data, profile }: DataProfileProps) {
  const company = data.company!, recruit = canRecruit(company), router = useRouter();
  const [typed, setTyped] = useState(""), [q, setQ] = useState(""), [status, setStatus] = useState(""), [sort, setSort] = useState("createdAt");
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { const timer = setTimeout(() => setQ(typed), 250); return () => clearTimeout(timer); }, [typed]);
  const jobs = usePagedCollection<OpportunityDto>("/companies/" + company.id + "/opportunities?" + jobListQuery({ q, status, sort }));
  const filtered = Boolean(status || q.trim().length >= 2);

  async function choose(job: OpportunityDto, action: JobAction) {
    if (action === "edit") return router.push("/company/opportunities/" + job.id + "?edit=1");
    setBusy(job.id); setError(""); setMessage("");
    try {
      const updated = await RUN[action](job.id);
      if (action === "duplicate") return router.push("/company/opportunities/" + updated.id);
      jobs.setItems(old => old.map(j => j.id === job.id ? updated : j).filter(j => !status || j.status === status));
      setMessage(job.title + " " + DONE[action] + ".");
    } catch (e) { setError(e instanceof Error ? e.message : "That did not work. Please try again."); }
    finally { setBusy(""); }
  }

  return (
    <div className="page-stack">
      <PageHero eyebrow="Hiring" title="Job Opportunities" text="Find and manage your latest hiring opportunities." art={<BriefcaseArt />} />
      <div className="job-toolbar">
        <div className="search-wrap"><Search size={19} /><input type="search" className="input" aria-label="Search jobs" placeholder="Search job titles…" value={typed} onChange={e => setTyped(e.target.value)} /></div>
        <select className="input" aria-label="Opportunity status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{JOB_STATUSES.map(s => <option key={s} value={s}>{jobStatusLabel(s)}</option>)}</select>
        <select className="input" aria-label="Sort jobs" value={sort} onChange={e => setSort(e.target.value)}><option value="createdAt">Newest first</option><option value="title">Title A–Z</option></select>
        {recruit && <Link className="btn" href="/company/opportunities/new"><Plus size={17} /> Post a Job</Link>}
      </div>
      <Feedback error message={error || jobs.error} /><Feedback message={message} />
      {jobs.loading ? <ListSkeleton label="Loading opportunities" /> : !jobs.items.length && !jobs.error
        ? <Empty title={filtered ? "No jobs match" : "Start your first hiring search"} description={filtered ? "Try another search or status." : "Create a role to receive and review applications."} action={filtered ? <button type="button" className="btn btn-secondary" onClick={() => { setTyped(""); setQ(""); setStatus(""); }}>Clear filters</button> : undefined} />
        : <ul className="job-grid" aria-label="Jobs">{jobs.items.map(job => {
          const category = data.skillCategories.find(c => c.id === job.skillCategoryId)?.name, href = "/company/opportunities/" + job.id;
          const manage = recruit || (company.yourRole === "HIRING_MANAGER" && job.hiringManager?.id === profile.id);
          return (
            <li key={job.id} className="job-card">
              <div className="job-card-head">
                <JobIcon text={(category ?? "") + " " + job.title} />
                <div className="job-card-name"><h2><Link href={href}>{job.title}</Link></h2><p>{category ?? "No category"}</p></div>
                <StatusBadge value={jobStatusLabel(job.status)} />
                <JobMenu title={job.title} actions={jobActions(job.status, { manage, recruit })} busy={busy === job.id} onChoose={a => void choose(job, a)} />
              </div>
              <p className="job-facts"><span><Calendar size={15} />{shortDay(job.createdAt)}</span><span><Users size={15} />{applicants(job.applicationCount)}</span></p>
              <p className="job-card-text">{job.description || "No description yet."}</p>
              <Link className="text-link" href={href} aria-label={"View details: " + job.title}>View Details <ArrowRight size={15} /></Link>
            </li>
          );
        })}</ul>}
      {jobs.cursor && !jobs.loading && <button type="button" className="btn btn-secondary load-more" disabled={jobs.busy} onClick={jobs.more}>{jobs.busy ? "Loading…" : "Load more opportunities"}</button>}
    </div>
  );
}
