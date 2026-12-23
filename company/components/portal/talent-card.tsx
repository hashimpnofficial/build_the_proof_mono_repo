/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { ArrowRight, Bookmark, Briefcase, FileText, MapPin, MessageSquare } from "@/lib/icons";
import { AVAILABILITY_LABEL, proofFromSaved } from "@/lib/talent-filters";
import type { TalentCandidate } from "@/lib/workspace-api";
import { shortDay } from "./opportunities-page";

/** A saved builder as a full-width row: a piece of their work, who they are, and when they were saved. */
export function TalentRow({ candidate: c, selected, toggleSelected, onRemove, canSave, busy, onMessage }: {
  candidate: TalentCandidate; selected: boolean; toggleSelected: () => void; onRemove: () => void; canSave: boolean; busy: boolean; onMessage: () => void;
}) {
  const className = "talent-row" + (selected ? " selected" : "");
  if (c.unavailable) return (
    <article className={className + " unavailable"}>
      <div className="talent-body"><label className="check-line"><input type="checkbox" checked={selected} onChange={toggleSelected} /> Select unavailable profile</label><h3>Unavailable profile</h3><p className="subtle">This profile is now private or no longer eligible for discovery.</p>{canSave && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onRemove}>Remove from saved talent</button>}</div>
    </article>
  );
  const href = "/company/builders/" + c.id, cover = c.proofs.find(p => p.thumbnailUrl) ?? c.proofs[0];
  const noMessages = c.allowMessages === false;
  return (
    <article className={className}>
      <div className="talent-cover">
        {cover && <Link href={proofFromSaved(c.id, cover.id)} aria-label={"View proof: " + cover.title}>{cover.thumbnailUrl ? <img src={cover.thumbnailUrl} alt="" loading="lazy" /> : <span className="talent-cover-empty"><FileText size={28} /><span>{cover.title}</span></span>}</Link>}
        <input type="checkbox" className="talent-select" aria-label={"Select " + c.name} checked={selected} onChange={toggleSelected} />
      </div>
      <div className="talent-body">
        <div className="talent-person">
          <span className="avatar candidate-avatar">{c.avatarUrl ? <img src={c.avatarUrl} alt="" /> : c.name.split(" ").map(n => n[0]).slice(0, 2).join("")}</span>
          <div><h3><Link href={href}>{c.name}</Link></h3><p>{c.headline ?? "Proof builder"}</p></div>
        </div>
        {c.topProof && <p className="talent-line"><strong>{c.topProof.title}</strong>{c.topProof.line && ": " + c.topProof.line}</p>}
        {c.skills.length > 0 && <div className="tag-row">{c.skills.slice(0, 5).map(s => <span className="skill-tag" key={s.slug}>{s.name}</span>)}</div>}
        <p className="talent-facts">
          <span><FileText size={14} />{c.proofCount} {c.proofCount === 1 ? "proof" : "proofs"}</span>
          {c.location && <span><MapPin size={14} />{c.location}</span>}
          {c.years > 0 && <span><Briefcase size={14} />{c.years}+ years</span>}
          {c.availability && <span>{AVAILABILITY_LABEL[c.availability]}</span>}
          {c.savedTag && <span>{c.savedTag.startsWith("From:") ? c.savedTag : "From: " + c.savedTag}</span>}
        </p>
      </div>
      <div className="talent-side">
        {c.savedAt && <span className="talent-saved-on">Saved on {shortDay(c.savedAt)}</span>}
        {canSave && <button type="button" className="talent-save" aria-label={"Unsave " + c.name} aria-pressed onClick={onRemove} disabled={busy}><Bookmark size={20} weight="fill" /></button>}
      </div>
      <div className="talent-actions">
        {canSave && <button type="button" className="icon-button" onClick={onMessage} disabled={noMessages} title={noMessages ? "This builder is not accepting messages" : undefined} aria-label={noMessages ? c.name + " is not accepting messages" : "Message " + c.name}><MessageSquare size={18} /></button>}
        <Link className="btn btn-secondary btn-sm" href={href} aria-label={"View profile: " + c.name}>View profile <ArrowRight size={15} /></Link>
      </div>
    </article>
  );
}
