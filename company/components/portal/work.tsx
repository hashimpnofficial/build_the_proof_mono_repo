/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
/** Shared parts of the "Work First" pages: the company cover, fact tiles, a stage bar and work on a coloured mat. */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "@/lib/icons";
import { reviewSteps } from "@/lib/review";
import { listItems } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import type { CompanyApplicationDto } from "@/types";

export function RoleCover({ coverUrl, coverAlt = "", logoUrl, companyName, backHref, backLabel, title, by, actions }: {
  coverUrl: string | null | undefined; coverAlt?: string; logoUrl: string | null; companyName: string; backHref: string; backLabel: string; title: string; by: string; actions?: ReactNode;
}) {
  return (
    <header>
      <div className="wf-cover-photo">{coverUrl && <img src={coverUrl} alt={coverAlt} />}<Link href={backHref} className="wf-back"><ArrowLeft size={16} /> {backLabel}</Link></div>
      <div className="wf-cover-main">
        <div className="wf-cover-name">
          <span className="wf-logo" aria-hidden="true">{logoUrl ? <img src={logoUrl} alt="" /> : companyName.slice(0, 1)}</span>
          <h1 className="wf-title">{title}</h1><p className="wf-by">{by}</p>
        </div>
        {actions && <div className="wf-actions">{actions}</div>}
      </div>
    </header>
  );
}

export type Fact = { icon: ReactNode; value: string; label: string };
export function FactTiles({ items, label }: { items: Fact[]; label: string }) {
  return <ul className="wf-facts" aria-label={label}>{items.map(f => <li key={f.label}>{f.icon}<strong>{f.value}</strong><span>{f.label}</span></li>)}</ul>;
}

/** Text someone typed. Several lines read as a list. */
export function Written({ title, text, asList = false }: { title: string; text: string | null; asList?: boolean }) {
  const lines = asList ? listItems(text) : [];
  if (!text?.trim()) return null;
  return <div className="wf-stack"><h3>{title}</h3>{lines.length > 1 ? <ul className="wf-list">{lines.map((line, i) => <li key={i}>{line}</li>)}</ul> : <p className="wf-prose">{text}</p>}</div>;
}

export function StageBar({ steps, label }: { steps: { label: string; state: string }[]; label: string }) {
  return <ol className="wf-stages" aria-label={label}>{steps.map(s => <li key={s.label} data-state={s.state} aria-current={s.state === "current" ? "step" : undefined}>{s.label}</li>)}</ol>;
}
export const ApplicationStages = ({ application }: { application: CompanyApplicationDto }) => <StageBar label="Application progress" steps={reviewSteps(application)} />;

export const matClass = (index: number) => "wf-mat wf-mat-" + (index % 5);
/** A proof's picture; its title takes the picture's place when there is none. Always name the proof in text beside it. */
export function WorkArt({ src, title, index = 0 }: { src: string | null | undefined; title: string; index?: number }) {
  return <span className={matClass(index)} aria-hidden="true"><span className="wf-art">{src ? <img src={src} alt="" loading="lazy" /> : <span className="wf-art-title">{title}</span>}</span></span>;
}

export function Photo({ name, url, large = false }: { name: string; url: string | null | undefined; large?: boolean }) {
  return <span className={"wf-photo" + (large ? " large" : "")} aria-hidden="true">{url ? <img src={url} alt="" /> : name.split(" ").map(n => n[0]).slice(0, 2).join("")}</span>;
}

export const reviewHref = (app: Pick<CompanyApplicationDto, "id" | "opportunityId">) => `/company/applications?job=${app.opportunityId}&candidate=${app.id}`;
/** One candidate, led by the first proof they sent. */
export function CandidateWork({ application: app, index, detail }: { application: CompanyApplicationDto; index: number; detail?: string }) {
  const first = app.proofs[0];
  return (
    <li className="wf-work" data-testid="candidate-work">
      <WorkArt src={first?.thumbnailUrl} title={first?.snapshotTitle ?? "No proof attached"} index={index} />
      <div className="wf-person">
        <Photo name={app.applicant.displayName} url={app.applicant.avatarUrl} />
        <div><h3><Link id={"application-review-" + app.id} href={reviewHref(app)}><span className="visually-hidden">Review </span>{app.applicant.displayName}{first && <span className="visually-hidden">: {first.snapshotTitle}</span>}</Link></h3><p>{detail ?? formatEnumLabel(app.stage)}</p></div>
      </div>
    </li>
  );
}
