"use client";
import { useState, useRef } from "react";
import { ArrowUp, ArrowDown, Trash2, Image as ImageIcon, Type, Heading } from "lucide-react";

export type Block = {
  id: string;
  type: "heading" | "text" | "image";
  value?: string;
  url?: string;
  caption?: string;
};

export function BlockEditor({ blocks, onChange }: { blocks: Block[], onChange: (blocks: Block[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  function generateId() {
    return Math.random().toString(36).substring(2, 9);
  }

  function addBlock(type: Block["type"]) {
    onChange([...blocks, { id: generateId(), type, value: "" }]);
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

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

    if (!cloudName) {
      setError("Cloudinary cloud name is not configured.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Failed to upload image");
      }

      const data = await res.json();
      
      onChange([...blocks, { id: generateId(), type: "image", url: data.secure_url, caption: "" }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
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
              <button type="button" className="btn btn-secondary btn-sm" disabled={index === 0} onClick={() => moveBlock(index, -1)}>
                <ArrowUp size={14} />
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)}>
                <ArrowDown size={14} />
              </button>
            </div>
            <div className="block-content" style={{ flex: 1 }}>
              {block.type === "heading" && (
                <input
                  className="input"
                  style={{ fontSize: "1.2rem", fontWeight: "bold", border: "none", borderBottom: "1px solid var(--line)", borderRadius: 0, padding: "8px 0" }}
                  placeholder="Heading..."
                  value={block.value || ""}
                  onChange={(e) => updateBlock(block.id, { value: e.target.value })}
                />
              )}
              {block.type === "text" && (
                <textarea
                  className="textarea"
                  placeholder="Type your text here..."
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
            </div>
            <div className="block-actions" style={{ marginLeft: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => removeBlock(block.id)}>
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
        <label className="btn btn-secondary" style={{ cursor: busy ? "not-allowed" : "pointer", justifyContent: "flex-start" }}>
          {busy ? "Uploading..." : <><ImageIcon size={16} /> Image</>}
          <input type="file" accept="image/*" hidden onChange={handleImageUpload} disabled={busy} ref={fileInputRef} />
        </label>
      </div>
    </div>
  );
}
