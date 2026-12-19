/* eslint-disable @next/next/no-img-element -- Private signed media URLs are served directly to preserve authorization and expiry. */
"use client";
import Link from "next/link";
import { ArrowRight, Bookmark, Briefcase, FileText, MapPin, MessageSquare } from "@/lib/icons";
import type { TalentCandidate } from "@/lib/workspace-api";
import { shortDay } from "./opportunities-page";

const AVAILABILITY_LABEL = { OPEN_TO_WORK: "Open to work", OPEN_TO_OFFERS: "Open to offers", NOT_AVAILABLE: "Not available" } as const;

/** A builder, work first: the cover of their newest proof, then who they are. "grid" is the Explore card, "list" a full-width row. */
export function TalentCard({ candidate: c, view, savedPage, selected, toggleSelected, onSave, canSave, busy, onMessage, onInvite }: {
  candidate: TalentCandidate; view: "grid" | "list"; savedPage: boolean; selected: boolean; toggleSelected: () => void; onSave: () => void; canSave: boolean; busy: boolean; onMessage: () => void; onInvite: () => void;
}) {
  const className = "talent-card " + view + (selected ? " selected" : "");
  if (c.unavailable) return (
    <article className={className + " unavailable"}>
      <div className="talent-body"><label className="check-line"><input type="checkbox" checked={selected} onChange={toggleSelected} /> Select unavailable profile</label><h3>Unavailable profile</h3><p className="subtle">This profile is now private or no longer eligible for discovery.</p>{canSave && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onSave}>Remove from saved talent</button>}</div>
    </article>
  );
  const href = "/company/builders/" + c.id, cover = c.proofs.find(p => p.thumbnailUrl) ?? c.proofs[0];
  const noMessages = c.allowMessages === false;
  return (
    <article className={className}>
      <div className="talent-cover">
        {/* Same destination as the name below, so it is left out of the tab order and the accessibility tree. */}
        <Link href={href} tabIndex={-1} aria-hidden="true">{cover?.thumbnailUrl ? <img src={cover.thumbnailUrl} alt="" loading="lazy" /> : <span className="talent-cover-empty"><FileText size={28} /><span>{cover?.title}</span></span>}</Link>
        {savedPage && <input type="checkbox" className="talent-select" aria-label={"Select " + c.name} checked={selected} onChange={toggleSelected} />}
        <span className="talent-count">{c.proofCount} {c.proofCount === 1 ? "proof" : "proofs"}</span>
      </div>
      <div className="talent-body">
        <div className="talent-person">
          <span className="avatar candidate-avatar">{c.avatarUrl ? <img src={c.avatarUrl} alt="" /> : c.name.split(" ").map(n => n[0]).slice(0, 2).join("")}</span>
          <div><h3><Link href={href}>{c.name}</Link></h3><p>{c.headline ?? "Proof builder"}</p></div>
        </div>
        {view === "list" && c.topProof && <p className="talent-line"><strong>{c.topProof.title}</strong>{c.topProof.line && ": " + c.topProof.line}</p>}
        {c.skills.length > 0 && <div className="tag-row">{c.skills.slice(0, view === "list" ? 5 : 3).map(s => <span className="skill-tag" key={s.slug}>{s.name}</span>)}</div>}
        <p className="talent-facts">
          {c.location && <span><MapPin size={14} />{c.location}</span>}
          {c.years > 0 && <span><Briefcase size={14} />{c.years}+ years</span>}
          {c.availability && <span>{AVAILABILITY_LABEL[c.availability]}</span>}
          {c.profileType && <span>{c.profileType === "STUDENT" ? "Student" : "Experienced"}</span>}
          {savedPage && c.savedTag && <span>{c.savedTag.startsWith("From:") ? c.savedTag : "From: " + c.savedTag}</span>}
        </p>
      </div>
      <div className="talent-side">
        {savedPage && c.savedAt && <span className="talent-saved-on">Saved on {shortDay(c.savedAt)}</span>}
        {canSave && <button type="button" className="talent-save" aria-label={(c.saved ? "Unsave " : "Save ") + c.name} aria-pressed={c.saved} onClick={onSave} disabled={busy}><Bookmark size={20} weight={c.saved ? "fill" : "regular"} /></button>}
      </div>
      <div className="talent-actions">
        <Link className="btn btn-secondary btn-sm" href={href} aria-label={"View profile: " + c.name}>View profile <ArrowRight size={15} /></Link>
        {canSave && <button type="button" className="btn btn-secondary btn-sm" onClick={onInvite}>Invite to apply</button>}
        {canSave && <button type="button" className="icon-button" onClick={onMessage} disabled={noMessages} title={noMessages ? "This builder is not accepting messages" : undefined} aria-label={noMessages ? c.name + " is not accepting messages" : "Message " + c.name}><MessageSquare size={18} /></button>}
      </div>
    </article>
  );
}
