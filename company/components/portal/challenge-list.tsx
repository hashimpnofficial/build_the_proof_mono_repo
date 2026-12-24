"use client";
import Link from "next/link";
import { useState } from "react";
import { Lock, Plus } from "@/lib/icons";
import { StatusBadge } from "@/components/common";
import { CardGridSkeleton } from "@/components/common/skeleton";
import { stageOf, type ChallengeStage } from "@/lib/challenge";
import { deadlineFact } from "@/lib/review";
import { canRecruit, useWorkspace } from "@/lib/workspace";
import { usePagedCollection, type ChallengeDto } from "@/lib/workspace-api";
import { ChallengeArt, PageHero } from "./hero";
import { Feedback } from "./ui";
import { WorkArt } from "./work";

const TABS: [ChallengeStage | "", string, string][] = [
  ["", "All", ""], ["DRAFT", "Draft", "Drafts your team is still writing appear here."], ["UPCOMING", "Upcoming", "Published challenges that have not opened yet appear here."],
  ["LIVE", "Live", "Challenges builders can submit to appear here."], ["JUDGING", "Judging", "Challenges waiting for you to choose winners appear here."], ["RESULTS", "Completed", "Challenges with published results appear here."],
];

function detail(c: ChallengeDto): string {
  const joined = c._count?.participants ?? 0, sent = c._count?.submissions ?? 0, open = stageOf(c.status) === "LIVE" || stageOf(c.status) === "UPCOMING";
  return [`${joined} joined`, sent === 1 ? "1 submission" : sent + " submissions", ...(open && c.deadline ? [deadlineFact(c.deadline).label.toLowerCase()] : [])].join(", ");
}

export function ChallengeList() {
  const { data } = useWorkspace(), company = data.company!, recruit = canRecruit(company), [tab, setTab] = useState<ChallengeStage | "">("");
  const list = usePagedCollection<ChallengeDto>(`/companies/${company.id}/challenges?limit=50`), shown = list.items.filter(c => !tab || stageOf(c.status) === tab);
  const create = recruit && <Link className="btn" href="/company/challenges/new"><Plus size={17} /> Create challenge</Link>;
  return (
    <div className="wf-page">
      <PageHero eyebrow="Challenges" title="See how people really work" text="Set a practical task. Builders answer it with proof, and you choose the best." art={<ChallengeArt />} />
      <section aria-label="Your challenges">
        <div className="wf-head">
          <div className="wf-tabs" role="group" aria-label="Filter by stage">{TABS.map(([value, label]) => <button key={label} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{label} <span>{list.items.filter(c => !value || stageOf(c.status) === value).length}</span></button>)}</div>
          {create}
        </div>
        <Feedback error message={list.error} />
        {list.loading ? <CardGridSkeleton cards={6} label="Loading challenges" /> : shown.length > 0 ? <ul className="wf-works wide challenges">{shown.map((c, i) => (
          <li key={c.id} className="wf-work" data-testid="challenge-card">
            <WorkArt src={c.coverUrl} title={c.title} index={i} />
            <div className="wf-person"><div><h3><Link href={"/company/challenges/" + c.id}>{c.title}</Link></h3><p>{c.visibility === "PRIVATE" && <><Lock size={14} aria-hidden="true" /> By invitation. </>}{detail(c)}</p></div><StatusBadge value={stageOf(c.status)} /></div>
          </li>
        ))}</ul> : !list.error && <section className="wf-empty"><h2>{tab ? "Nothing here now" : "Create your first challenge"}</h2><p>{tab ? TABS.find(t => t[0] === tab)![2] : "Ask builders to show what they can do on a small, real task."}</p>{!tab && create}</section>}
        {list.cursor && <button type="button" className="btn btn-secondary load-more" disabled={list.busy} onClick={list.more}>Load more</button>}
      </section>
    </div>
  );
}
