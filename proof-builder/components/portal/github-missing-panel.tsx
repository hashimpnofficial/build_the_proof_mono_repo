"use client";
import { Github } from "lucide-react";
import type { ProofFormInput } from "@/lib/data";
import type { GithubImport, MissingField, MissingFieldId } from "@/lib/github";
import { CHECKLIST_PLACE, type ChecklistId } from "@/lib/proof-checklist";

/** The boxes the editor still has. Fields it no longer asks for are left out,
 *  so an older server that still reports them never sends the builder looking for a missing box. */
const BOX: Partial<Record<MissingFieldId, ChecklistId>> = { title: "title", summary: "summary", category: "category", skills: "skills", clientType: "category" };
const onForm = (m: MissingField) => BOX[m.field] !== undefined;
const placeOf = (m: MissingField) => (CHECKLIST_PLACE[BOX[m.field]!] === "publish" ? "Publish panel" : "Canvas");

/** True while the form still lacks what the repository could not supply. Re-evaluated live as the builder types. */
export function isStillMissing(field: MissingFieldId, v: ProofFormInput): boolean {
  const len = (s: string | undefined) => (s ?? "").trim().length;
  switch (field) {
    case "title": return len(v.title) < 5;
    case "summary": return len(v.summary) < 10;
    case "story": return len(v.description) < 50;
    case "contribution": return len(v.contribution) < 10;
    case "outcomes": return len(v.keyOutcomes) === 0 && len(v.outcome) === 0;
    case "category": return !v.skillCategoryId;
    case "skills": return v.skillIds.length === 0;
    case "challenge": return len(v.challenge) === 0;
    case "approach": return len(v.approach) === 0;
    case "solution": return len(v.solution) === 0;
    case "roleTitle": return len(v.roleTitle) === 0;
    case "clientType": return len(v.clientType) === 0;
  }
}

export function GithubMissingPanel({ imported, values, onGo }: { imported: GithubImport; values: ProofFormInput; onGo: (id: ChecklistId) => void }) {
  const open = imported.missing.filter(m => onForm(m) && isStillMissing(m.field, values));
  const required = open.filter(m => m.required);
  const optional = open.filter(m => !m.required);
  const { sources, repo } = imported;
  const read = [sources.readme && "README", sources.manifests.length > 0 && sources.manifests.join(", "), sources.contributors && "commit history"].filter(Boolean).join(" · ");

  return (
    <section className="github-missing" aria-label="Imported from GitHub">
      <div className="github-missing-head">
        <Github size={18} aria-hidden="true" />
        <div>
          <strong>Imported from {repo.fullName}{repo.private ? " (private)" : ""}</strong>
          <small>We filled in only what the repository states{read ? ` (read: ${read})` : ""}. Please review every field.</small>
        </div>
      </div>
      {required.length === 0 && optional.length === 0 ? (
        <p role="status" className="github-missing-done">Nothing else is needed from you. Check the details, then publish.</p>
      ) : (
        <>
          {required.length > 0 && (
            <div>
              <p className="github-missing-title">We could not find these in your repository. Please add them to publish:</p>
              <ul>{required.map(m => <li key={m.field}><button type="button" onClick={() => onGo(BOX[m.field]!)}>{m.label}<span>{placeOf(m)}</span></button></li>)}</ul>
            </div>
          )}
          {optional.length > 0 && (
            <div>
              <p className="github-missing-title">Worth adding if you can:</p>
              <ul>{optional.map(m => <li key={m.field}><button type="button" onClick={() => onGo(BOX[m.field]!)}>{m.label}<span>{placeOf(m)}</span></button></li>)}</ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
