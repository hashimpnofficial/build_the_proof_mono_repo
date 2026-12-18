/**
 * The proof editor's completion checklist, and the single rule for whether a proof can be published.
 *
 * The checklist the builder sees and the Publish button used to be computed separately and
 * disagreed: "measurable outcomes" was on the checklist but did not block publishing, and some
 * fields were starred as required without being checked anywhere (BTP-QA-015). Both now come from
 * this one function, so they cannot drift apart. The server's own publish rules are a subset of
 * these (backend `assertPublishable`) and remain the authority.
 */
export interface ChecklistInput {
  title?: string | null;
  summary?: string | null;
  skillCategoryId?: string | null;
  skillIds?: readonly string[] | null;
  /** At least one uploaded file, link, or written/visual content block. */
  hasEvidence: boolean;
}

export type ChecklistId = "title" | "summary" | "category" | "skills" | "evidence";

export interface ChecklistItem {
  id: ChecklistId;
  label: string;
  done: boolean;
}

/** Where each item is filled in, so the builder can be taken straight to it: on the canvas, or in the Publish panel. */
export const CHECKLIST_PLACE: Record<ChecklistId, "canvas" | "publish"> = {
  title: "canvas", summary: "canvas", evidence: "canvas",
  category: "publish", skills: "publish",
};

export const MAX_PROOF_SKILLS = 10;

const length = (text?: string | null) => text?.trim().length ?? 0;

/**
 * The skills offered for a proof's category. A field a builder typed in at signup ("Other")
 * starts with no skills of its own, and the checklist needs at least one, so such a field
 * offers every skill instead of none.
 */
export function skillsForCategory<T extends { categoryId: string }>(skills: readonly T[], categoryId?: string | null): readonly T[] {
  if (!categoryId) return skills;
  const own = skills.filter(skill => skill.categoryId === categoryId);
  return own.length > 0 ? own : skills;
}

export function proofChecklist(input: ChecklistInput) {
  const items: ChecklistItem[] = [
    { id: "evidence", label: "Some of your work", done: input.hasEvidence },
    { id: "skills", label: "At least one skill", done: (input.skillIds?.length ?? 0) > 0 },
  ];
  // Worth filling in, because they help people find the proof, but never a reason to stop it being published.
  const suggested: ChecklistId[] = [];
  if (!length(input.title)) suggested.push("title");
  if (!length(input.summary)) suggested.push("summary");
  if (!input.skillCategoryId) suggested.push("category");
  const completedCount = items.filter(item => item.done).length;
  return { items, suggested, completedCount, total: items.length, canPublish: completedCount === items.length };
}
