"use client";
/** Choosing work by its picture. Used to apply for a job and to enter a challenge. */
import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { proofAttachIssues } from "@/lib/proof-readiness";
import type { ProofDto } from "@/types";
import { WorkArt } from "./cover";

/** Enough to choose from while the note and Send stay close by. The compact picker sits in a side panel: one row, or two of two on a phone. */
const FIRST_SHOWN = { wide: 8, compact: 4 };

/** One proof to choose. The whole picture is the button; a proof that is not finished says what is missing. */
function ProofChoice({ proof, index, isSelected, isFull, isCompact, className = "min-w-0", onToggle }: { proof: ProofDto; index: number; isSelected: boolean; isFull: boolean; isCompact: boolean; className?: string; onToggle: () => void }) {
  const title = proof.title || "Untitled proof", issues = proofAttachIssues(proof), isBlocked = issues.length > 0;
  return (
    <li className={className}>
      <button type="button" aria-pressed={isSelected} disabled={isBlocked || (isFull && !isSelected)} onClick={onToggle} data-testid="proof-choice" className={`group block w-full cursor-pointer text-start disabled:cursor-not-allowed ${isCompact ? `flex h-full flex-col rounded-2xl border bg-surface p-2 ${isSelected ? "border-accent-bg" : "border-border"}` : ""}`}>
        <span className={`relative block rounded-2xl transition-shadow group-disabled:opacity-55 ${isCompact ? "" : isSelected ? "ring-3 ring-accent-bg ring-offset-2" : "group-hover:not-disabled:shadow-med"}`}>
          <WorkArt src={proof.thumbnailUrl} title={title} index={index} pad={isCompact ? "p-1.5" : "p-3.5 sm:p-5"} />
          {!isBlocked && <span aria-hidden="true" className={`absolute grid ${isCompact ? "-end-1 -top-1 size-7" : "end-2.5 top-2.5 size-8"} place-items-center rounded-full border-2 ${isSelected ? "border-accent-bg bg-accent-bg text-white" : "border-[#8fa1c4] bg-surface"}`}>{isSelected && <Check size={18} strokeWidth={3} />}</span>}
        </span>
        <Text weight="semibold" className={`block [overflow-wrap:anywhere] ${isCompact ? "mt-2 px-1" : "mt-3"}`}>{title}</Text>
        <Text size="sm" color="secondary" className={isCompact ? "block px-1 pb-1" : "block"}>{isBlocked ? `Finish this proof first: ${issues.join(", ")}.` : proof.skills.slice(0, 2).map(s => s.name).join(", ")}</Text>
      </button>
    </li>
  );
}

/** `more` loads the next page; it takes the place of "Show all" once every loaded proof is on screen. */
export function ProofPicker({ proofs, selected, isFull = false, onToggle, hasMore = false, more, isCompact = false }: { proofs: ProofDto[]; selected: string[]; isFull?: boolean; onToggle: (id: string) => void; hasMore?: boolean; more?: ReactNode; /** Smaller cards, three to a row, for a side panel. */ isCompact?: boolean }) {
  const [isShowingAll, setIsShowingAll] = useState(false), first = isCompact ? FIRST_SHOWN.compact : FIRST_SHOWN.wide;
  const shown = isShowingAll ? proofs : proofs.slice(0, first);
  return (
    <>
      <ul className={`grid list-none grid-cols-2 p-0 ${isCompact ? "gap-3 sm:grid-cols-3" : "gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4"}`}>{shown.map((p, i) => <ProofChoice key={p.id} proof={p} index={i} isSelected={selected.includes(p.id)} isFull={isFull} isCompact={isCompact} className={isCompact && !isShowingAll && i === 3 ? "min-w-0 sm:hidden" : "min-w-0"} onToggle={() => onToggle(p.id)} />)}</ul>
      {!isShowingAll && proofs.length > (isCompact ? 3 : first) ? <HStack justify="center"><Button size="lg" label={`Show all ${proofs.length}${hasMore ? "+" : ""} proofs`} onClick={() => setIsShowingAll(true)} className="bg-surface" /></HStack> : more}
    </>
  );
}
