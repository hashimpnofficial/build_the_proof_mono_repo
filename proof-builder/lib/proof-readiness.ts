/**
 * What is still missing before a proof can be attached to an application or a challenge.
 *
 * This mirrors the server's publish checklist (`assertPublishable` in the backend's
 * proof.service.ts), which is the authority: companies receive a snapshot, so a half-finished draft
 * must not be sent out. The UI uses it to explain why a proof cannot be picked, instead of letting
 * the builder find out from a failed request (BTP-QA-050).
 */
import { composeBlocks, hasWork } from "./proof-blocks";
import { pageFiles } from "./proof-cover";

export interface ProofReadinessInput {
  title: string;
  summary: string;
  description?: string | null;
  skillCategory?: { id: string } | null;
  skills: unknown[];
  files: unknown[];
  coverObjectId?: string | null;
  contentBlocks?: unknown;
}

export function proofAttachIssues(proof: ProofReadinessInput): string[] {
  const issues: string[] = [];
  if (!proof.skills || proof.skills.length === 0) issues.push("add at least one skill");
  const blocks = composeBlocks({ contentBlocks: proof.contentBlocks }).filter(hasWork);
  if (pageFiles(proof).length === 0 && blocks.length === 0) issues.push("add at least one piece of evidence");
  return issues;
}
