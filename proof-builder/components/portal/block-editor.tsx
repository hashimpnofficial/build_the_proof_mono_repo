"use client";
import { uploadProofFile } from "@/lib/data";
import { useState, useRef } from "react";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { ArrowUp, ArrowDown, Trash2, Image as ImageIcon, Type, Heading, Video, Upload } from "lucide-react";
import { UploadedVideoPlayer, VideoLink } from "@/components/proof-video";
import { fileMimeType } from "@/lib/media-upload";
import { MAX_VIDEO_BYTES, VIDEO_ACCEPT, VIDEO_MIME_TYPES, toEmbedUrl } from "@/lib/video";

export type Block = {
  id: string;
  type: "heading" | "text" | "image" | "video";
  value?: string;
  url?: string;
  objectId?: string;
  caption?: string;
};

export function BlockEditor({ blocks, onChange, proofId }: { proofId?: string; blocks: Block[], onChange: (blocks: Block[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  function generateId() {
    return Math.random().toString(36).substring(2, 9);
  }

  function addBlock(type: Block["type"]) {
    onChange([...blocks, type === "video" ? { id: generateId(), type } : { id: generateId(), type, value: "" }]);
  }

  function updateBlock(id: string, updates: Partial<Block>) {
    onChange(blocks.map(b => b.id === id ? { ...b, ...updates } : b));
  }

  function removeBlock(id: string) {
    onChange(blocks.filter(b => b.id !== id));
  }

  function moveBlock(index: number, direction: -1 | 1) {
    const newBlocks = [...blocks];
    if (index + direction >= 0 && index + direction < newBlocks.length) {
      const temp = newBlocks[index];
      newBlocks[index] = newBlocks[index + direction];
      newBlocks[index + direction] = temp;
      onChange(newBlocks);
    }
  }

  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!proofId) {setError("Save your draft before uploading images."); return;}

    setBusy(true);
    setError("");

    try {
      const uploaded = await uploadProofFile(proofId, file);
      const url = uploaded.url ?? undefined;
      onChange([...blocks, { id: generateId(), type: "image", objectId:uploaded.objectId, url, caption: "" }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleVideoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (!file) return;
    if (!proofId) { setError("Save your draft before uploading videos."); return; }
    if (!VIDEO_MIME_TYPES.includes(fileMimeType(file))) { setError("Upload an MP4, WebM or MOV video."); return; }
    if (file.size > MAX_VIDEO_BYTES) { setError("Videos can be up to 25MB. For a longer video, add a YouTube, Loom or Vimeo link instead."); return; }
    setBusy(true);
    setError("");
    try {
      const uploaded = await uploadProofFile(proofId, file, { label: file.name, presentation: "VIDEO" });
      onChange([...blocks, { id: generateId(), type: "video", objectId: uploaded.objectId, url: uploaded.url ?? undefined, caption: "" }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VStack gap={3} className="block-editor">
      {error && <Text as="p" size="sm" className="text-error"><span role="alert">{error}</span></Text>}
      {blocks.length === 0 && <Text as="p" size="sm" color="secondary" className="pe-blocks-empty">No blocks yet. Add one below.</Text>}
      {blocks.map((block, index) => (
        <HStack key={block.id} gap={2} align="start" className="pe-block">
          <VStack gap={0.5} className="shrink-0">
            <button type="button" className="pe-block-tool" aria-label="Move block up" disabled={index === 0} onClick={() => moveBlock(index, -1)}><ArrowUp size={15} /></button>
            <button type="button" className="pe-block-tool" aria-label="Move block down" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)}><ArrowDown size={15} /></button>
          </VStack>
          <VStack gap={2} className="min-w-0 flex-1">
            {block.type === "heading" && (
              <input className="input pe-block-heading" aria-label="Heading" placeholder="Write a heading" value={block.value || ""} onChange={e => updateBlock(block.id, { value: e.target.value })} />
            )}
            {block.type === "text" && (
              <textarea className="textarea" aria-label="Paragraph" placeholder="Write a short note" value={block.value || ""} onChange={e => updateBlock(block.id, { value: e.target.value })} />
            )}
            {block.type === "image" && (
              <VStack gap={2} className="image-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={block.url} alt={block.caption || "Uploaded image"} />
                <input className="input" aria-label="Image caption" placeholder="Image caption (optional)" value={block.caption || ""} onChange={e => updateBlock(block.id, { caption: e.target.value })} />
              </VStack>
            )}
            {block.type === "video" && (
              <VStack gap={2} className="video-block">
                {block.objectId ? <UploadedVideoPlayer file={{ objectId: block.objectId, url: block.url }} title={block.caption} /> : <>
                  <input className="input" type="url" aria-label="Video link" placeholder="https://youtube.com/watch?v=... or Loom share link" value={block.url || ""} onChange={e => updateBlock(block.id, { url: e.target.value })} />
                  {toEmbedUrl(block.url) && <VideoLink url={block.url!} caption={block.caption} />}
                </>}
                <input className="input" aria-label="Video caption" placeholder="Video caption (optional)" value={block.caption || ""} onChange={e => updateBlock(block.id, { caption: e.target.value })} />
              </VStack>
            )}
          </VStack>
          <button type="button" className="pe-block-tool shrink-0" aria-label="Remove block" onClick={() => removeBlock(block.id)}><Trash2 size={15} /></button>
        </HStack>
      ))}

      <HStack gap={2} wrap="wrap" role="group" aria-label="Add a block">
        <button type="button" className="skill-chip pe-add-block" onClick={() => addBlock("heading")}><Heading size={15} /> Heading</button>
        <button type="button" className="skill-chip pe-add-block" onClick={() => addBlock("text")}><Type size={15} /> Text</button>
        <button type="button" className="skill-chip pe-add-block" onClick={() => addBlock("video")}><Video size={15} /> Video link</button>
        <label className={`skill-chip pe-add-block${busy || !proofId ? " is-off" : ""}`}>
          {busy ? "Uploading…" : <><Upload size={15} /> Upload video</>}
          <input type="file" aria-label="Upload video block" accept={VIDEO_ACCEPT} hidden onChange={handleVideoUpload} disabled={busy || !proofId} ref={videoInputRef} />
        </label>
        <label className={`skill-chip pe-add-block${busy || !proofId ? " is-off" : ""}`}>
          {busy ? "Uploading…" : <><ImageIcon size={15} /> Image</>}
          <input type="file" aria-label="Upload image block" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" hidden onChange={handleImageUpload} disabled={busy || !proofId} ref={fileInputRef} />
        </label>
      </HStack>
    </VStack>
  );
}
