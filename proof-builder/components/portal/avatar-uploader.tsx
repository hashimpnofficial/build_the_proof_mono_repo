/* eslint-disable @next/next/no-img-element -- The avatar is a signed URL or a local preview blob. */
"use client";
import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { AVATAR_CHANGED_EVENT, removeAvatar, uploadAvatar } from "@/lib/data";

const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;
const SIZE = 512;

/** Centre-crop to a square and shrink to 512px so large phone photos fit under the 2 MB limit. */
async function prepare(file: File): Promise<File> {
  if (!ACCEPTED.includes(file.type)) throw new Error("Please choose a PNG, JPEG or WebP image.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That image could not be read. Try a different file."); });
  const side = Math.min(bitmap.width, bitmap.height);
  const target = Math.min(SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = target; canvas.height = target;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process the image.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, target, target);
  bitmap.close();
  const type = file.type === "image/png" ? "image/png" : "image/webp";
  let blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.88));
  if (!blob || blob.size > MAX_BYTES) blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob || blob.size > MAX_BYTES) throw new Error("That image is still larger than 2 MB. Try a smaller one.");
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `avatar.${ext}`, { type: blob.type });
}

function announce(url: string | null) {
  window.dispatchEvent(new CustomEvent(AVATAR_CHANGED_EVENT, { detail: { url } }));
}

export function AvatarUploader({ initials, avatarUrl }: { initials: string; avatarUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<string | null>(avatarUrl);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function pick(file: File | undefined) {
    if (!file || busy) return;
    setError(""); setMessage(""); setBusy(true);
    try {
      const ready = await prepare(file);
      setPreview(URL.createObjectURL(ready));
      const result = await uploadAvatar(ready);
      const url = (result.data as { url: string }).url;
      setCurrent(url); announce(url);
      setMessage("Photo updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photo could not be uploaded. Please try again.");
    } finally {
      setPreview(null); setBusy(false);
    }
  }

  async function remove() {
    setError(""); setMessage(""); setBusy(true);
    try {
      await removeAvatar();
      setCurrent(null); announce(null);
      setMessage("Photo removed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photo could not be removed. Please try again.");
    } finally { setBusy(false); }
  }

  const shown = preview ?? current;
  return (
    <div className="avatar-uploader">
      <button type="button" className={"avatar-uploader-drop" + (dragging ? " is-dragging" : "") + (busy ? " is-busy" : "")}
        aria-label={current ? "Change your photo: choose an image" : "Add your photo: choose an image"} disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); void pick(e.dataTransfer.files?.[0]); }}>
        <span className="avatar avatar-xl">{shown ? <img src={shown} alt="Your profile" /> : initials}</span>
        <span className="avatar-uploader-overlay" aria-hidden="true"><Camera size={20} /><small>{current ? "Change" : "Upload"}</small></span>
        {busy && <span className="avatar-uploader-ring" aria-hidden="true" />}
      </button>
      <div className="settings-row-stack">
        <div className="avatar-uploader-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Working…" : current ? "Change photo" : "Upload photo"}</button>
          {current && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void remove()}>Remove</button>}
        </div>
        <small>Drop an image or choose one. PNG, JPEG or WebP. It is cropped to a square automatically.</small>
        {error && <p role="alert" className="settings-error">{error}</p>}
        {message && <p role="status" className="settings-ok">{message}</p>}
      </div>
      <input ref={input} type="file" hidden aria-label="Upload profile photo" accept={ACCEPTED.join(",")}
        onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void pick(file); }} />
    </div>
  );
}
