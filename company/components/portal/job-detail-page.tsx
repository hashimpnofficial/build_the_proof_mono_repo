"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Clock, Copy, Layers, MapPin, Money, User, Users } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import { archiveOpportunity, closeOpportunity, duplicateOpportunity, publishOpportunity, restoreOpportunity } from "@/lib/data";
import { jobActions, jobStatusLabel, type JobAction } from "@/lib/jobs";
import { dayText, deadlineFact, placeFact } from "@/lib/review";
import { listItems, payFact } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { useResource, type CompanyMedia, type PageResult } from "@/lib/workspace-api";
import type { CompanyApplicationDto, OpportunityDto } from "@/types";
import { JobEditor } from "./job-page";
import type { DataProfileProps } from "./shared";
import { Empty, Feedback } from "./ui";
import { CandidateWork, FactTiles, RoleCover, type Fact } from "./work";

const LABEL: Record<JobAction, string> = { edit: "Edit", publish: "Publish", close: "Close job", archive: "Archive", restore: "Restore", duplicate: "Duplicate" };
const RUN = { publish: publishOpportunity, close: closeOpportunity, archive: archiveOpportunity, restore: restoreOpportunity, duplicate: duplicateOpportunity };

function facts(job: OpportunityDto): Fact[] {
  const pay = payFact(job.compensation), place = placeFact(job), deadline = deadlineFact(job.applicationDeadline);
  return [
    { icon: <Money size={22} />, value: pay?.value ?? "Not shown", label: pay?.label ?? "Pay" },
    { icon: <MapPin size={22} />, ...place },
    { icon: <Users size={22} />, value: job.headcount === 1 ? "1 person" : job.headcount + " people", label: "Openings" },
    { icon: <Clock size={22} />, ...deadline },
    { icon: <Layers size={22} />, value: formatEnumLabel(job.experienceLevel), label: "Experience" },
    { icon: <User size={22} />, value: job.hiringManager?.displayName ?? "Not chosen", label: "Hiring manager" },
  ];
}

function CandidateWorks({ job }: { job: OpportunityDto }) {
  const sent = useResource<PageResult<CompanyApplicationDto>>(job.applicationCount ? `/companies/${job.companyId}/applications?limit=5&opportunityId=${job.id}` : null);
  const all = "/company/applications?job=" + job.id, items = sent.data?.data ?? [], count = job.applicationCount;
  if (!count) return (
    <section aria-label="Candidates" className="wf-empty">
      <h2>No one has applied yet</h2>
      <p>{job.status === "DRAFT" ? "Publish this job so builders can find it and send their work." : job.status === "PUBLISHED" ? "Work that candidates send appears here. You can also find builders yourself and invite them." : "This job is not taking applications."}</p>
      {job.status === "PUBLISHED" && <Link className="btn btn-secondary" href="/company/talent">Find talent</Link>}
    </section>
  );
  return (
    <section aria-labelledby="candidate-work-heading">
      <div className="wf-head"><h2 id="candidate-work-heading">{count === 1 ? "Work sent by your candidate" : `Work sent by your ${count} candidates`}</h2><Link className="text-link" href={all}>See all {count}</Link></div>
      <Feedback error message={sent.error} />
      {sent.loading ? <DetailSkeleton label="Loading candidate work" /> : <ul className={"wf-works" + (items.length >= 5 ? " lead" : "")}>{items.map((app, i) => <CandidateWork key={app.id} application={app} index={i} />)}</ul>}
    </section>
  );
}

function Written({ title, text, asList = false }: { title: string; text: string | null; asList?: boolean }) {
  const lines = asList ? listItems(text) : [];
  if (!text?.trim()) return null;
  return <div className="wf-stack"><h3>{title}</h3>{lines.length > 1 ? <ul className="wf-list">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul> : <p className="wf-prose">{text}</p>}</div>;
}

export function OpportunityDetailPage({ id, data, profile }: { id: string } & DataProfileProps) {
  const company = data.company!, { capabilities } = useWorkspace(), router = useRouter();
  const result = useResource<{ data: OpportunityDto }>("/opportunities/" + id), job = result.data?.data;
  const media = useResource<{ data: CompanyMedia }>(capabilities.media ? "/companies/" + company.id + "/media" : null);
  const wantsEdit = useSearchParams().get("edit") === "1";
  const [editing, setEditing] = useState(wantsEdit), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => { setEditing(wantsEdit); setError(""); }, [id, wantsEdit]);

  if (result.loading) return <DetailSkeleton label="Loading opportunity" />;
  if (!job) return <Empty title="This job could not be opened" description={result.error || "It may have been removed."} action={<Link className="btn" href="/company/opportunities">Back to jobs</Link>} />;

  const recruit = canRecruit(company), manage = recruit || (company.yourRole === "HIRING_MANAGER" && job.hiringManager?.id === profile.id);
  const actions = jobActions(job.status, { manage, recruit }), isEditing = editing && actions.includes("edit");
  async function choose(action: JobAction) {
    if (action === "edit") return setEditing(true);
    setBusy(true); setError("");
    try {
      const updated = await RUN[action](job!.id);
      if (updated.id === job!.id) result.setData({ data: updated }); else router.push("/company/opportunities/" + updated.id);
    } catch (e) { setError(e instanceof Error ? e.message : "This did not work. Please try again."); }
    finally { setBusy(false); }
  }
  const when = job.publishedAt ? "posted " + dayText(job.publishedAt) : "created " + dayText(job.createdAt);

  return (
    <div className="wf-page">
      <RoleCover coverUrl={media.data?.data.coverUrl} logoUrl={company.logoUrl} companyName={company.displayName} backHref="/company/opportunities" backLabel="Jobs" title={job.title} by={`${formatEnumLabel(job.type)}, ${when}`}
        actions={<>
          <StatusBadge value={jobStatusLabel(job.status)} />
          {!isEditing && [...actions].reverse().map(a => <button key={a} type="button" className={a === "publish" ? "btn" : "btn btn-secondary"} disabled={busy} onClick={() => void choose(a)}>{a === "duplicate" && <Copy size={17} />}{LABEL[a]}</button>)}
          {!isEditing && job.status !== "DRAFT" && <Link className="btn" href={"/company/applications?job=" + job.id}><Users size={17} /> View applications</Link>}
          {isEditing && <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>}
        </>} />
      <Feedback error message={error} />
      {isEditing ? <JobEditor initial={job} onSaved={updated => { result.setData({ data: updated }); setEditing(false); }} /> : <>
        <FactTiles label="About this job" items={facts(job)} />
        <CandidateWorks job={job} />
        <section className="wf-stack" aria-labelledby="job-text-heading" style={{ gap: 20 }}>
          <h2 id="job-text-heading">What candidates read</h2>
          <p className="wf-prose">{job.description || "No description yet."}</p>
          <Written title="What they will do" text={job.responsibilities} asList />
          <Written title="What they need" text={job.requirements} asList />
          <Written title="Education" text={job.educationRequirement ?? null} />
          {job.skills.length > 0 && <div className="tag-row" role="group" aria-label="Skills">{job.skills.map(s => <span className="skill-tag" key={s.skill.id}>{s.skill.name}</span>)}</div>}
        </section>
      </>}
    </div>
  );
}
