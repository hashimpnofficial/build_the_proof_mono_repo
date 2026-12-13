"use client";
import { uploadProofFile } from "@/lib/data";
import { useState, useRef } from "react";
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
    <div className="block-editor" style={{ display: "flex", gap: "24px", alignItems: "flex-start", position: "relative" }}>
      <div className="list" style={{ flex: 1 }}>
        {error && <p className="badge badge-danger" style={{ marginBottom: 16 }}>{error}</p>}
        {blocks.length === 0 && (
          <div className="empty" style={{ minHeight: 120, padding: 24, border: "1px dashed var(--line)", borderRadius: "var(--radius)" }}>
            <p className="subtle">No blocks yet. Add a block from the toolbar on the right.</p>
          </div>
        )}
        {blocks.map((block, index) => (
          <div key={block.id} className="list-row block-item" style={{ alignItems: "flex-start" }}>
            <div className="block-controls" style={{ display: "flex", flexDirection: "column", gap: 4, marginRight: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" aria-label="Move block up" disabled={index === 0} onClick={() => moveBlock(index, -1)}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="btn btn-secondary btn-sm" aria-label="Move block down" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)}>
                <ArrowDown size={14} />
              </button>
            </div>
            <div className="block-content" style={{ flex: 1 }}>
              {block.type === "heading" && (
                <input
                  className="input"
                  style={{ fontSize: "1.2rem", fontWeight: "bold", border: "none", borderBottom: "1px solid var(--line)", borderRadius: 0, padding: "8px 0" }}
                  aria-label="Heading" placeholder="Heading..."
                  value={block.value || ""}
                  onChange={(e) => updateBlock(block.id, { value: e.target.value })}
                />
              )}
              {block.type === "text" && (
                <textarea
                  className="textarea"
                  aria-label="Paragraph" placeholder="Type your text here..."
                  value={block.value || ""}
                  onChange={(e) => updateBlock(block.id, { value: e.target.value })}
                  style={{ minHeight: "100px", border: "none", background: "transparent", padding: 0 }}
                />
              )}
              {block.type === "image" && (
                <div className="image-block" style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: 8, background: "var(--surface-soft)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={block.url} alt={block.caption || "Uploaded image"} style={{ maxWidth: "100%", borderRadius: "var(--radius-sm)" }} />
                  <input
                    className="input"
                    style={{ marginTop: 8, border: "none", background: "transparent", padding: "8px 0" }}
                    placeholder="Image caption (optional)"
                    value={block.caption || ""}
                    onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                  />
                </div>
              )}
              {block.type === "video" && (
                <div className="video-block" style={{ border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: 8, background: "var(--surface-soft)" }}>
                  {block.objectId ? <UploadedVideoPlayer file={{ objectId: block.objectId, url: block.url }} title={block.caption} /> : <>
                    <input
                      className="input"
                      type="url"
                      aria-label="Video link"
                      placeholder="https://youtube.com/watch?v=... or Loom share link"
                      value={block.url || ""}
                      onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                    />
                    {toEmbedUrl(block.url) && <div style={{ marginTop: 8 }}><VideoLink url={block.url!} caption={block.caption} /></div>}
                  </>}
                  <input
                    className="input"
                    style={{ marginTop: 8, border: "none", background: "transparent", padding: "8px 0" }}
                    placeholder="Video caption (optional)"
                    value={block.caption || ""}
                    onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="block-actions" style={{ marginLeft: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" aria-label="Remove block" onClick={() => removeBlock(block.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="block-toolbar card card-pad" style={{ width: "220px", position: "sticky", top: "80px", display: "flex", flexDirection: "column", gap: "12px", flexShrink: 0 }}>
        <h3 style={{ margin: 0, fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)" }}>Add block</h3>
        <button type="button" className="btn btn-secondary" style={{ justifyContent: "flex-start" }} onClick={() => addBlock("heading")}>
          <Heading size={16} /> Heading
        </button>
        <button type="button" className="btn btn-secondary" style={{ justifyContent: "flex-start" }} onClick={() => addBlock("text")}>
          <Type size={16} /> Text
        </button>
        <button type="button" className="btn btn-secondary" style={{ justifyContent: "flex-start" }} onClick={() => addBlock("video")}>
          <Video size={16} /> Video link
        </button>
        <label className="btn btn-secondary" style={{ cursor: busy ? "not-allowed" : "pointer", justifyContent: "flex-start" }}>
          {busy ? "Uploading..." : <><Upload size={16} /> Upload video</>}
          <input type="file" aria-label="Upload video block" accept={VIDEO_ACCEPT} hidden onChange={handleVideoUpload} disabled={busy || !proofId} ref={videoInputRef} />
        </label>
        <label className="btn btn-secondary" style={{ cursor: busy ? "not-allowed" : "pointer", justifyContent: "flex-start" }}>
          {busy ? "Uploading..." : <><ImageIcon size={16} /> Image</>}
          <input type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" hidden onChange={handleImageUpload} disabled={busy || !proofId} ref={fileInputRef} />
        </label>
      </div>
    </div>
  );
}
