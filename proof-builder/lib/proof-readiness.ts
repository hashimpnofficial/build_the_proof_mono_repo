/**
 * What is still missing before a proof can be attached to an application or a challenge.
 *
 * This mirrors the server's publish checklist (`assertPublishable` in the backend's
 * proof.service.ts), which is the authority: companies receive a snapshot, so a half-finished draft
 * must not be sent out. The UI uses it to explain why a proof cannot be picked, instead of letting
 * the builder find out from a failed request (BTP-QA-050).
 */
export interface ProofReadinessInput {
  title: string;
  summary: string;
  description?: string | null;
  skillCategory?: { id: string } | null;
  skills: unknown[];
  files: unknown[];
  contentBlocks?: Array<{ type: string; value?: string; url?: string; objectId?: string }> | null;
}

export function proofAttachIssues(proof: ProofReadinessInput): string[] {
  const issues: string[] = [];
  if (!proof.title || proof.title.trim().length < 5) issues.push("add a title (5+ characters)");
  if (!proof.summary || proof.summary.trim().length < 10) issues.push("add a summary (10+ characters)");
  if (!proof.description || proof.description.trim().length < 50) issues.push("describe the work (50+ characters)");
  if (!proof.skillCategory) issues.push("choose a skill category");
  if (!proof.skills || proof.skills.length === 0) issues.push("add at least one skill");
  const blocks = (proof.contentBlocks ?? []).filter(
    (block) =>
      (typeof block.value === "string" && block.value.trim() !== "") ||
      (block.type === "image" && Boolean(block.objectId)) ||
      (block.type === "video" && (Boolean(block.objectId) || (typeof block.url === "string" && block.url !== ""))),
  );
  if ((proof.files ?? []).length === 0 && blocks.length === 0) issues.push("add at least one piece of evidence");
  return issues;
}
