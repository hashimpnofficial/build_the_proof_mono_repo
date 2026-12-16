"use client";
/** Create or edit a proof: place the work on the canvas, then fill in the Publish panel. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, SlidersHorizontal, Trophy } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { AppData } from "@/lib/data";
import type { GithubImport } from "@/lib/github";
import { CHECKLIST_PLACE, type ChecklistId } from "@/lib/proof-checklist";
import type { ProofDto } from "@/types";
import { GithubMissingPanel } from "./github-missing-panel";
import { AddDock, AddPanel } from "./proof-canvas/add-panel";
import { Canvas, useAdder } from "./proof-canvas/canvas";
import { Preview } from "./proof-canvas/preview";
import { PublishPanel, useCatalogue } from "./proof-canvas/publish-panel";
import { useProofDraft, type ProofDraft } from "./proof-canvas/use-proof-draft";

/** One quiet line that always says whether the work is safe. */
function saveLabel(draft: ProofDraft): string {
  if (draft.isPublishing) return "Publishing…";
  if (draft.saveState === "saving") return "Saving…";
  if (draft.saveState === "failed") return "Not saved";
  if (draft.failed) return draft.failed === 1 ? "1 file didn't upload" : `${draft.failed} files didn't upload`;
  if (draft.unfinished) return `Uploading ${draft.unfinished === 1 ? "1 file" : `${draft.unfinished} files`}`;
  if (draft.isLive) return draft.isDirty ? "Changes not on the live page yet" : "Live page is up to date";
  if (draft.saveState === "pending") return "Saving…";
  return draft.proof ? "Draft saved" : "Nothing to save yet";
}

export function ProofEditor({ data, initial, prefill, onImport }: { data: AppData; initial?: ProofDto; prefill?: GithubImport; onImport?: () => void }) {
  const router = useRouter();
  const draft = useProofDraft({ initial, prefill }), adder = useAdder(draft), catalogue = useCatalogue(data, draft);
  const [isPanelOpen, setPanelOpen] = useState(false), [isPreviewOpen, setPreviewOpen] = useState(false), [isUpdating, setUpdating] = useState(false);
  const { proof, values, isLive, isDirty, unfinished } = draft;

  /** Takes the builder to the box where something is missing. */
  function go(id: ChecklistId) {
    const inPanel = CHECKLIST_PLACE[id] === "publish";
    setPanelOpen(inPanel);
    const target = { title: "proof-title", summary: "proof-summary", evidence: "proof-canvas", category: "publish-category", skills: "publish-skills" }[id];
    // The panel slides in first.
    setTimeout(() => { const element = document.getElementById(target); element?.scrollIntoView({ block: "center" }); element?.focus(); }, inPanel ? 350 : 50);
  }
  async function publish() {
    const id = await draft.publish();
    if (id) { router.push(`/user/proofs/${id}`); router.refresh(); }
  }
  async function update() {
    if (unfinished) { draft.setError("Some files have not finished uploading. Wait for them, or remove the ones that failed, then update."); return; }
    setUpdating(true);
    try { await draft.saveNow(); } catch { /* shown through draft.error */ } finally { setUpdating(false); }
  }
  function leave(event: React.MouseEvent) {
    const reason = unfinished ? "Some files are still uploading and will be lost." : isLive && isDirty ? "Your changes are not on the live page yet and will be lost." : "";
    if (reason && !window.confirm(`${reason} Leave anyway?`)) event.preventDefault();
  }

  return (
    <VStack gap={5} className="proof-editor w-full">
      <Heading level={1} className="sr-only">{initial ? "Edit proof" : "Create a proof"}</Heading>
      <HStack gap={3} align="center" role="group" aria-label="Save and publish" className="pc-bar">
        <Button size="lg" isIconOnly label={proof ? "Back to this proof" : "Back to my proofs"} icon={<ArrowLeft size={18} />} href={proof ? `/user/proofs/${proof.id}` : "/user/proofs"} onClick={leave} />
        <VStack className="min-w-0 flex-1">
          <Text weight="semibold" maxLines={1}>{values.title.trim() || "Untitled proof"}</Text>
          <HStack gap={2} align="center"><Text size="sm" color={draft.saveState === "failed" ? "inherit" : "secondary"} className={draft.saveState === "failed" ? "text-error" : undefined}><span role="status" data-testid="save-state">{saveLabel(draft)}</span></Text>{draft.saveState === "failed" && !isLive && <button type="button" className="pc-inline-link" onClick={() => void draft.saveNow().catch(() => {})}>Try again</button>}</HStack>
        </VStack>
        <Button size="lg" label="Preview" icon={<Eye size={16} />} onClick={() => setPreviewOpen(true)} className="max-sm:hidden" />
        {isLive
          ? <><Button size="lg" label="Details" icon={<SlidersHorizontal size={16} />} onClick={() => setPanelOpen(true)} /><Button size="lg" variant="primary" label="Update the live page" isDisabled={!isDirty || isUpdating || !draft.checklist.canPublish} onClick={() => void update()}>{isUpdating ? "Updating…" : "Update"}</Button></>
          : <Button size="lg" variant="primary" label="Open the publish panel" onClick={() => setPanelOpen(true)}>Publish</Button>}
      </HStack>

      {prefill && !initial && <GithubMissingPanel imported={prefill} values={values} onGo={go} />}
      {draft.error && !isPanelOpen && <Text as="p" className="notice notice-danger"><span role="alert">{draft.error}</span></Text>}
      {(values.sourceChallengeId || values.sourceChallengeTag) && (
        <HStack gap={3} align="center" wrap="wrap" className="rounded-xl border border-border bg-muted px-4 py-3">
          <Trophy size={18} aria-hidden="true" className="shrink-0 text-accent" />
          <Text className="min-w-0 flex-1">This proof is for <Text weight="semibold">{values.sourceChallengeTag || "a challenge"}</Text>.</Text>
          {values.sourceChallengeId && <Button size="lg" variant="ghost" label="View the challenge brief" href={`/user/challenges/${values.sourceChallengeId}`}>View brief</Button>}
        </HStack>
      )}

      <VStack id="proof-canvas" tabIndex={-1} className="pc-layout outline-none">
        <Canvas draft={draft} adder={adder} onImport={proof ? undefined : onImport} />
        <AddPanel items={draft.checklist.items} completed={draft.checklist.completedCount} onAdd={kind => adder.add(kind)} onGo={go} />
      </VStack>
      {adder.picker}
      <AddDock onAdd={kind => adder.add(kind)} />

      {draft.undo && <HStack gap={4} align="center" className="pc-undo"><Text color="inherit"><span role="status">{draft.undo.standIn ? "Image removed" : "Block removed"}</span></Text><button type="button" onClick={draft.undoRemove}>Undo</button></HStack>}
      <PublishPanel draft={draft} catalogue={catalogue} isOpen={isPanelOpen} onOpenChange={setPanelOpen} onPublish={() => void publish()} onGo={go} />
      <Preview draft={draft} catalogue={catalogue} isOpen={isPreviewOpen} onOpenChange={setPreviewOpen} />
    </VStack>
  );
}
