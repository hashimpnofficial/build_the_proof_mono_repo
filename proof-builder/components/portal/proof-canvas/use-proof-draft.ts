"use client";
/**
 * The state behind the canvas editor: the form, the blocks, uploads, undo and saving.
 *
 * Drafts save themselves. A published proof is written only by saveNow() (the Update button),
 * because saving it changes the live page. Files upload straight away in both cases; the server
 * shows viewers only what the saved blocks place, so a file that is not placed yet stays private.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createProof, getProof, getWebsite, removeEvidence, reorderEvidence, submitProofForReview, updateProof, uploadProofFile, type ProofFormInput } from "@/lib/data";
import { cropImage } from "@/lib/crop-image";
import type { GithubImport } from "@/lib/github";
import { createSaveQueue, type SaveState } from "@/lib/proof-autosave";
import { composeBlocks, hasWork, isCanvasLayout, proofTypeLabel } from "@/lib/proof-blocks";
import { blockForLink, blocksForFiles, checkFiles, draftFrom, isDocument, moveBlock, newId, patchSite, patchUpload, pendingPreviews, pendingSites, pendingUploads, placedImages, placedObjectIds, setGap, splitGrid, toSavedBlocks, uploadsIn, withCurrentGap, type DraftBlock, type WebsiteAnswer } from "@/lib/proof-canvas";
import { proofChecklist } from "@/lib/proof-checklist";
import { pageFiles } from "@/lib/proof-cover";
import { isImage } from "@/components/media-gallery";
import type { ProofDto } from "@/types";

/** What Undo puts back. `standIn` is what a grid became when one of its images was removed. */
type Removed = { block: DraftBlock; index: number; standIn?: string };
/** A cover uploaded for cards only. It has no `objectId` until its upload is done. */
type Cover = { objectId?: string; src: string | null };
/** `coverId` is the chosen image from the proof; `cover` is an uploaded one, which wins over it. */
type Work = { values: ProofFormInput; blocks: DraftBlock[]; coverId: string | null; cover: Cover | null; key: string };
const UPLOADS_AT_ONCE = 3;
const UNDO_MS = 10_000;
const PREVIEW_CHECK_MS = 3_000;
/** About five minutes. After that a document just shows as a file here; the pages still arrive on the proof. */
const PREVIEW_CHECKS = 100;
const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

function payloadOf(values: ProofFormInput, blocks: DraftBlock[], cover: Cover | null, exists: boolean): ProofFormInput {
  return {
    ...values,
    // An unanswered type is stored as "Other".
    proofType: values.proofType || "OTHER",
    // On an existing proof null clears the category; undefined would leave the old one.
    skillCategoryId: values.skillCategoryId || (exists ? null : undefined),
    contentBlocks: toSavedBlocks(blocks) as unknown as ProofFormInput["contentBlocks"],
    coverObjectId: cover?.objectId ?? null,
  };
}
const keyOf = (values: ProofFormInput, blocks: DraftBlock[], coverId: string | null, cover: Cover | null) => JSON.stringify([payloadOf(values, blocks, cover, true), coverId]);

/** The stored image viewers see as the cover: the first placed one, by the files' own order. */
function currentCover(proof: ProofDto | undefined, placed: Set<string>): string | null {
  const files = [...(proof?.files ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  return files.find(file => file.objectId && placed.has(file.objectId) && isImage({ ...file, url: file.url ?? null }))?.objectId ?? null;
}

export function useProofDraft({ initial, prefill }: { initial?: ProofDto; prefill?: GithubImport }) {
  const params = useSearchParams();
  const [proof, setProofState] = useState(initial);
  const proofRef = useRef(initial);
  const setProof = useCallback((next: ProofDto) => { proofRef.current = next; setProofState(next); }, []);

  const [values, setValues] = useState<ProofFormInput>(() => {
    const challenge = params.get("challengeTitle"), company = params.get("challengeCompany"), d = prefill?.draft;
    return {
      title: initial?.title ?? d?.title ?? "", summary: initial?.summary ?? d?.summary ?? "",
      skillCategoryId: initial?.skillCategory?.id ?? d?.skillCategoryId ?? null, skillIds: initial?.skills.map(s => s.id) ?? d?.skillIds ?? [],
      proofType: initial?.proofType ?? d?.proofType ?? "", tools: initial?.tools ?? d?.tools ?? [],
      clientType: initial?.clientType ?? "", clientName: initial?.clientName ?? "", showClientName: initial?.showClientName ?? false,
      // Older story fields have no box here any more. They are carried along so saving keeps them.
      description: initial?.description ?? "", durationText: initial?.durationText ?? "", roleTitle: initial?.roleTitle ?? "",
      contribution: initial?.contribution ?? "", challenge: initial?.challenge ?? "", approach: initial?.approach ?? "", solution: initial?.solution ?? "",
      outcome: initial?.outcome ?? "", keyOutcomes: initial?.keyOutcomes ?? "", methods: initial?.methods ?? "",
      // New proofs start private, so nothing becomes public by accident.
      visibility: initial?.visibility ?? "PRIVATE",
      sourceChallengeId: initial?.sourceChallengeId ?? params.get("challengeId") ?? null,
      sourceChallengeTag: initial?.sourceChallengeTag ?? (challenge ? `Challenge: ${challenge}${company ? ` · ${company}` : ""}`.slice(0, 100) : null),
    };
  });

  const [opened] = useState<DraftBlock[]>(() => initial
    ? draftFrom(composeBlocks({ contentBlocks: initial.contentBlocks, files: pageFiles(initial) }))
    : (prefill?.draft.links ?? []).flatMap(link => {
      const block = blockForLink(link.url);
      return block ? [block.type === "link" ? { ...block, title: link.label } : block] : [];
    }));
  const [blocks, setBlocksState] = useState(opened);
  const blocksRef = useRef(opened);
  /** Uploads finish between renders, so blocks always change from the latest ones, not from the last render's. */
  const changeBlocks = useCallback((change: (blocks: DraftBlock[]) => DraftBlock[]) => {
    const next = change(blocksRef.current);
    if (next === blocksRef.current) return;
    blocksRef.current = next;
    setBlocksState(next);
  }, []);

  const [coverId, setCoverId] = useState<string | null>(() => currentCover(initial, new Set(placedObjectIds(opened))));
  const [openedCover] = useState<Cover | null>(() => (initial?.coverObjectId ? { objectId: initial.coverObjectId, src: initial.files.find(file => file.objectId === initial.coverObjectId)?.url ?? null } : null));
  const [cover, setCoverState] = useState(openedCover), [coverError, setCoverError] = useState("");
  const coverRef = useRef(openedCover);
  const setCover = useCallback((next: Cover | null) => { coverRef.current = next; setCoverState(next); }, []);
  const [saveState, setSaveState] = useState<SaveState | "idle">("idle");
  const [error, setError] = useState("");
  const [undo, setUndoState] = useState<Removed | null>(null);
  const undoRef = useRef<Removed | null>(null);
  const setUndo = useCallback((next: Removed | null) => { undoRef.current = next; setUndoState(next); }, []);
  const [isPublishing, setPublishing] = useState(false);
  /** Updates an upload on the canvas, and in a removed block that Undo could still bring back. */
  const setUpload = useCallback((key: string, patch: Parameters<typeof patchUpload>[2]) => {
    changeBlocks(all => patchUpload(all, key, patch));
    if (undoRef.current) undoRef.current = { ...undoRef.current, block: patchUpload([undoRef.current.block], key, patch)[0]! };
  }, [changeBlocks]);

  // Files this editor knows about, with their size. Anything else on the proof (an upload whose answer
  // has not arrived, or another tab's) is left alone by the clean-up below.
  const known = useRef(new Map((initial?.files ?? []).map(file => [file.objectId ?? file.id, file.sizeBytes ?? 0])));
  const previews = useRef<string[]>([]);

  const key = useMemo(() => keyOf(values, blocks, coverId, cover), [values, blocks, coverId, cover]);
  const [savedKey, setSavedKey] = useState(() => (prefill && !initial ? "" : keyOf(values, opened, coverId, openedCover)));
  const isLive = Boolean(proof && proof.status !== "DRAFT"), isDirty = key !== savedKey;
  const uploads = uploadsIn(blocks), unfinished = uploads.length + (cover && !cover.objectId ? 1 : 0), failed = uploads.filter(upload => upload.status === "failed").length;
  const hasContent = Boolean(values.title.trim() || values.summary.trim() || blocks.some(hasWork) || cover?.objectId);

  /** After a save: put the chosen cover first, and delete files the builder has removed. Neither may fail the save. */
  const tidyFiles = useCallback(async (saved: ProofDto, work: Work) => {
    const placed = new Set(placedObjectIds(work.blocks)), files = saved.files;
    const chosen = work.coverId && placed.has(work.coverId) ? work.coverId : placedImages(work.blocks)[0]?.objectId;
    const first = files.find(file => chosen && file.objectId === chosen);
    if (first && currentCover(saved, placed) !== chosen) await reorderEvidence(saved.id, [first.id, ...files.filter(file => file !== first).map(file => file.id)]).catch(() => {});
    const keep = new Set([...placed, ...placedObjectIds(blocksRef.current), ...placedObjectIds(undoRef.current ? [undoRef.current.block] : []), work.cover?.objectId, coverRef.current?.objectId]);
    for (const file of files) {
      const id = file.objectId ?? file.id;
      // A link kept outside the blocks is a block now, so its old copy can go too.
      if (!known.current.has(id) || (file.objectId && keep.has(file.objectId))) continue;
      await removeEvidence(saved.id, file.id).then(() => known.current.delete(id), () => {});
    }
  }, []);

  const save = useCallback(async (work: Work) => {
    const current = proofRef.current, payload = payloadOf(work.values, work.blocks, work.cover, Boolean(current));
    const saved = current ? await updateProof(current.id, payload) : await createProof(payload);
    // Move the address to the saved draft, so a refresh reopens it and saving cannot make a second copy.
    if (!current) window.history.replaceState(null, "", `/user/proofs/${saved.id}?edit=1`);
    setProof(saved);
    setSavedKey(work.key);
    await tidyFiles(saved, work);
  }, [setProof, tidyFiles]);

  const [queue] = useState(() => createSaveQueue<Work>({
    delay: 2000,
    save: work => saveRef.current(work),
    onState: (state, cause) => { setSaveState(state); if (state === "failed") setError(messageOf(cause, "Your changes could not be saved.")); else if (state === "saved") setError(""); },
  }));
  const saveRef = useRef(save);
  saveRef.current = save;
  const work = useRef<Work>({ values, blocks, coverId, cover, key });
  work.current = { values, blocks, coverId, cover, key };

  useEffect(() => { if (isDirty && !isLive && hasContent) queue.change(work.current); }, [key, isDirty, isLive, hasContent, queue]);
  // Leaving for another page keeps the last few words. Nothing waits here for a live proof, so nothing is published.
  useEffect(() => () => { void queue.flush().catch(() => {}); }, [queue]);
  useEffect(() => { const urls = previews.current; return () => urls.forEach(URL.revokeObjectURL); }, []);
  const isUnsafeToLeave = (isDirty && (hasContent || isLive)) || unfinished > 0;
  useEffect(() => {
    if (!isUnsafeToLeave) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isUnsafeToLeave]);

  const saveNow = useCallback(async () => {
    if (work.current.key !== savedKey || !proofRef.current) queue.change({ ...work.current, blocks: blocksRef.current });
    await queue.flush();
  }, [queue, savedKey]);

  /** Uploads need a saved proof to belong to. */
  const readyForUploads = useCallback(async (): Promise<string> => {
    const current = proofRef.current;
    if (!current) { queue.change({ ...work.current, blocks: blocksRef.current }); await queue.flush(); }
    else if (current.status !== "DRAFT" && !isCanvasLayout(current.contentBlocks ?? []) && opened.some(hasWork)) {
      // Viewers of an older live proof still see every file on it. Saving the page exactly as it is, as
      // blocks, makes the blocks decide instead, so the new file stays private until Update.
      setProof(await updateProof(current.id, { contentBlocks: toSavedBlocks(opened) as unknown as ProofFormInput["contentBlocks"] }));
    }
    return proofRef.current!.id;
  }, [opened, queue, setProof]);

  const isPumping = useRef(false);
  const pump = useCallback(async () => {
    if (isPumping.current) return;
    isPumping.current = true;
    try {
      const proofId = await readyForUploads();
      const worker = async () => {
        for (let next = pendingUploads(blocksRef.current)[0]; next; next = pendingUploads(blocksRef.current)[0]) {
          const { key: uploadKey, file } = next;
          setUpload(uploadKey, { upload: { file, status: "uploading" } });
          try {
            const done = await uploadProofFile(proofId, file, { label: file.name.slice(0, 120), presentation: isImage({ url: file.name }) ? "IMAGE" : /\.(mp4|m4v|webm|mov)$/i.test(file.name) ? "VIDEO" : "DOCUMENT" });
            known.current.set(done.objectId, file.size);
            setUpload(uploadKey, { objectId: done.objectId, upload: undefined, ...(isDocument(file.name) ? { preview: { status: "PENDING" as const, pageCount: null, pages: [] } } : {}) });
          } catch (cause) {
            setUpload(uploadKey, { upload: { file, status: "failed", error: messageOf(cause, "Upload failed.") } });
          }
        }
      };
      await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, worker));
    } catch (cause) {
      const reason = messageOf(cause, "Your draft could not be saved, so this did not upload.");
      for (const { key: uploadKey, file } of pendingUploads(blocksRef.current)) setUpload(uploadKey, { upload: { file, status: "failed", error: reason } });
    } finally {
      isPumping.current = false;
      if (pendingUploads(blocksRef.current).length) void pump();
    }
  }, [readyForUploads, setUpload]);

  // The server makes the pages of a document after its upload. Nothing waits for them, saving and publishing included.
  const waitingFor = pendingPreviews(blocks).map(item => item.objectId).join();
  useEffect(() => {
    if (!waitingFor) return;
    let checks = 0, isAsking = false;
    const timer = setInterval(async () => {
      if (isAsking || document.hidden || !proofRef.current) return;
      if (++checks > PREVIEW_CHECKS) { for (const { key: blockKey } of pendingPreviews(blocksRef.current)) setUpload(blockKey, { preview: null }); return; }
      isAsking = true;
      try {
        const { files } = await getProof(proofRef.current.id);
        for (const { key: blockKey, objectId } of pendingPreviews(blocksRef.current)) {
          const preview = files.find(file => file.objectId === objectId)?.preview;
          if (preview && preview.status !== "PENDING") setUpload(blockKey, { preview });
        }
      } catch { /* The next check tries again. */ }
      finally { isAsking = false; }
    }, PREVIEW_CHECK_MS);
    return () => clearInterval(timer);
  }, [waitingFor, setUpload]);

  // The server opens a pasted website and takes its picture. Like the pages above, nothing waits for it.
  const setSite = useCallback((url: string, site: WebsiteAnswer | null) => {
    changeBlocks(all => patchSite(all, url, site));
    if (undoRef.current) undoRef.current = { ...undoRef.current, block: patchSite([undoRef.current.block], url, site)[0]! };
  }, [changeBlocks]);
  const waitingSites = pendingSites(blocks).join("\n");
  useEffect(() => {
    if (!waitingSites) return;
    let checks = 0, isAsking = false, isGone = false;
    const ask = async () => {
      if (isAsking || document.hidden) return;
      if (++checks > PREVIEW_CHECKS) { for (const url of waitingSites.split("\n")) setSite(url, null); return; }
      isAsking = true;
      await Promise.all(waitingSites.split("\n").map(url => getWebsite(url).then(site => { if (!isGone) setSite(url, site); }, () => { /* The next check tries again. */ })));
      isAsking = false;
    };
    void ask();
    const timer = setInterval(() => void ask(), PREVIEW_CHECK_MS);
    return () => { isGone = true; clearInterval(timer); };
  }, [waitingSites, setSite]);
  const refreshSite = useCallback(async (url: string) => {
    try { setSite(url, await getWebsite(url, true)); } catch (cause) { setError(messageOf(cause, "A new picture could not be taken. Please try again.")); }
  }, [setSite]);

  const insert = useCallback((added: DraftBlock[], at?: number) => changeBlocks(all => {
    const index = at ?? all.length;
    return [...all.slice(0, index), ...withCurrentGap(added, all), ...all.slice(index)];
  }), [changeBlocks]);

  /** Dropped images sit together in a grid unless `apart` asks for one block each. Returns why, if they cannot be added. */
  const addFiles = useCallback((files: File[], at?: number, apart = false): string | null => {
    if (!files.length) return null;
    const waiting = uploadsIn(blocksRef.current).map(upload => upload.file.size);
    const stored = [...known.current.values()];
    const problem = checkFiles(files, { count: stored.length + waiting.length, bytes: [...stored, ...waiting].reduce((sum, size) => sum + size, 0) });
    setError(problem ?? "");
    if (problem) return problem;
    const preview = (file: File) => { const url = URL.createObjectURL(file); previews.current.push(url); return url; };
    const added = apart ? files.flatMap(file => blocksForFiles([file], preview)) : blocksForFiles(files, preview);
    insert(added, at);
    void pump();
    // Each image's and video's shape is saved with it, so the finished page can lay itself out before they arrive.
    const saveShape = (key: string, width: number, height: number) => { if (width && height) setUpload(key, { ratio: Math.min(100, Math.max(0.01, Number((width / height).toFixed(4)))) }); };
    for (const { key: uploadKey, src } of added.flatMap(block => (block.type === "grid" ? block.items : block.type === "image" ? [{ key: block.id, src: block.src }] : []))) {
      const image = new Image();
      image.onload = () => saveShape(uploadKey, image.naturalWidth, image.naturalHeight);
      image.src = src!;
    }
    for (const block of added) {
      if (block.type !== "video") continue;
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => saveShape(block.id, video.videoWidth, video.videoHeight);
      video.src = block.src!;
    }
    return null;
  }, [insert, pump, setUpload]);

  /** Uploads a cover straight away. Like any other file it stays private until the proof is saved with it. */
  const uploadCover = useCallback(async (picked: File) => {
    const before = coverRef.current;
    setCoverError("");
    try {
      const file = await cropImage(picked, { width: 1200, height: 800, name: "cover" });
      const sizes = [...known.current.values(), ...uploadsIn(blocksRef.current).map(upload => upload.file.size)];
      const problem = checkFiles([file], { count: sizes.length, bytes: sizes.reduce((sum, size) => sum + size, 0) });
      if (problem) throw new Error(problem);
      const src = URL.createObjectURL(file); previews.current.push(src);
      setCover({ src });
      const done = await uploadProofFile(await readyForUploads(), file, { label: "Cover", presentation: "IMAGE" });
      known.current.set(done.objectId, file.size);
      setCover({ objectId: done.objectId, src });
    } catch (cause) {
      setCover(before);
      setCoverError(messageOf(cause, "Your cover could not be uploaded. Please try again."));
    }
  }, [readyForUploads, setCover]);
  const removeCover = useCallback(() => { setCoverError(""); setCover(null); }, [setCover]);

  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const offerUndo = useCallback((removed: Removed) => {
    setUndo(removed);
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), UNDO_MS);
  }, [setUndo]);
  const removeBlock = useCallback((id: string) => {
    const index = blocksRef.current.findIndex(block => block.id === id), block = blocksRef.current[index];
    if (!block) return;
    changeBlocks(all => all.filter(item => item.id !== id));
    offerUndo({ block, index });
  }, [changeBlocks, offerUndo]);
  /** Takes one image out of a grid. A grid left with one image becomes an image. */
  const removeItem = useCallback((id: string, itemKey: string) => {
    const index = blocksRef.current.findIndex(block => block.id === id), block = blocksRef.current[index];
    if (block?.type !== "grid") return;
    const items = block.items.filter(item => item.key !== itemKey), rest = items.length > 1 ? [{ ...block, items }] : splitGrid([{ ...block, items }], id);
    changeBlocks(all => all.flatMap(item => (item.id === id ? rest : [item])));
    offerUndo({ block, index, standIn: rest[0]?.id });
  }, [changeBlocks, offerUndo]);
  const undoRemove = useCallback(() => {
    const removed = undoRef.current;
    if (!removed) return;
    clearTimeout(undoTimer.current);
    if (removed.standIn) changeBlocks(all => all.filter(block => block.id !== removed.standIn));
    insert([removed.block], Math.min(removed.index, blocksRef.current.length));
    setUndo(null);
    void pump();
  }, [changeBlocks, insert, pump, setUndo]);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const checklist = useMemo(() => proofChecklist({ ...values, hasEvidence: blocks.some(hasWork) }), [values, blocks]);

  /** Saves, then publishes. Returns the proof's id, or null when something has to be fixed first. */
  const publish = useCallback(async (): Promise<string | null> => {
    if (isPublishing) return null;
    if (unfinished) { setError("Some files have not finished uploading. Wait for them, or remove the ones that failed, then publish."); return null; }
    setPublishing(true);
    try {
      await saveNow();
      await submitProofForReview(proofRef.current!.id);
      return proofRef.current!.id;
    } catch (cause) {
      setError(messageOf(cause, "Your proof could not be published. Please try again."));
      setPublishing(false);
      return null;
    }
  }, [isPublishing, saveNow, unfinished]);

  return {
    proof, values, blocks, coverId, cover, coverError, uploadCover, removeCover, checklist, error, undo, isLive, isDirty, isPublishing, saveState, unfinished, failed,
    typeLabel: proofTypeLabel(values.proofType),
    change: useCallback(<K extends keyof ProofFormInput>(field: K, value: ProofFormInput[K]) => setValues(old => ({ ...old, [field]: value })), []),
    setCoverId, setError, saveNow, publish, addFiles, removeBlock, removeItem, undoRemove, refreshSite,
    addText: useCallback((at?: number) => { const id = newId(); insert([{ id, type: "text", value: "" }], at); return id; }, [insert]),
    addLink: useCallback((url: string, at?: number): boolean => { const block = blockForLink(url); if (block) insert([block], at); return Boolean(block); }, [insert]),
    updateBlock: useCallback((id: string, patch: object) => changeBlocks(all => all.map(block => (block.id === id ? ({ ...block, ...patch } as DraftBlock) : block))), [changeBlocks]),
    move: useCallback((from: number, to: number) => changeBlocks(all => moveBlock(all, from, to)), [changeBlocks]),
    split: useCallback((id: string) => changeBlocks(all => splitGrid(all, id)), [changeBlocks]),
    setGap: useCallback((isOn: boolean) => changeBlocks(all => setGap(all, isOn)), [changeBlocks]),
    retry: useCallback((uploadKey: string, file: File) => { changeBlocks(all => patchUpload(all, uploadKey, { upload: { file, status: "waiting" } })); void pump(); }, [changeBlocks, pump]),
  };
}

export type ProofDraft = ReturnType<typeof useProofDraft>;
