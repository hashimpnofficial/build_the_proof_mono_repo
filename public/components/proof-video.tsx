"use client";
// Copies live in proof-builder, public and company (components/proof-video.tsx); only the
// apiClient import differs. Keep them otherwise identical.
import { useEffect, useRef, useState } from "react";
import { publicApiClient as apiClient } from "@/lib/api/client";
import { embedRatio, toEmbedUrl, videoBox } from "@/lib/video";

type UploadedVideo = { objectId?: string | null; url?: string | null; label?: string | null; filename?: string | null };

/**
 * An uploaded video. Its address is a signed link that expires (5 minutes for private views,
 * an hour for public ones), so when playback or seeking fails the player asks for a fresh link
 * once and carries on from the same moment.
 */
export function UploadedVideoPlayer({ file, title, ratio }: { file: UploadedVideo; title?: string; /** Its saved shape, so the page holds the right space before the video loads. */ ratio?: number }) {
  const [url, setUrl] = useState(file.url ?? null), [state, setState] = useState<"ok" | "failed" | "unsupported">("ok");
  // Videos from before shapes were saved are measured here.
  const [measured, setMeasured] = useState<number>();
  const video = useRef<HTMLVideoElement>(null), resumeAt = useRef(0), retried = useRef(false);
  const name = title || file.label || file.filename || "Project video";
  useEffect(() => { setUrl(file.url ?? null); setState("ok"); retried.current = false; }, [file.url]);
  async function refresh() {
    if (!file.objectId || retried.current) { setState(video.current?.error?.code === 4 ? "unsupported" : "failed"); return; }
    retried.current = true;
    resumeAt.current = video.current?.currentTime ?? 0;
    try { const result = await apiClient("/files/" + file.objectId + "/url"); setUrl(result.data.url); } catch { setState("failed"); }
  }
  useEffect(() => { if (!file.url && file.objectId) void refresh(); }, [file.objectId, file.url]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state !== "ok") return (
    <div className="media-unavailable media-video-fallback" role="status">
      {state === "unsupported" ? "This browser cannot play this video format." : "Video unavailable."}
      {url && <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer" download>Download video</a>}
      {state === "failed" && file.objectId && <button type="button" className="btn btn-secondary" onClick={() => { retried.current = false; setState("ok"); void refresh(); }}>Retry video</button>}
    </div>
  );
  if (!url) return <div className="media-unavailable" role="status">Loading video…</div>;
  return (
    <video
      ref={video}
      className="media-video"
      style={videoBox(measured ?? ratio)}
      // #t=0.1 makes the browser draw the first frame instead of a blank box.
      src={url + "#t=0.1"}
      controls
      playsInline
      preload="metadata"
      aria-label={name}
      // Loaded, so a later expiry (a long session) may refresh the link again.
      onLoadedMetadata={() => {
        retried.current = false;
        // iPhone videos (HEVC) load with sound but no picture in browsers that cannot decode them.
        if (video.current?.videoWidth === 0) { setState("unsupported"); return; }
        if (video.current) setMeasured(video.current.videoWidth / video.current.videoHeight);
        if (resumeAt.current && video.current) { video.current.currentTime = resumeAt.current; resumeAt.current = 0; }
      }}
      onError={() => void refresh()}
    />
  );
}

/** A pasted video link: YouTube, Vimeo and Loom play in the page, anything else stays a link. */
export function VideoLink({ url, caption }: { url: string; caption?: string | null }) {
  const embed = toEmbedUrl(url);
  if (!embed) return <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer">{caption || "Open video"}</a>;
  return (
    <div className="media-embed" style={videoBox(embedRatio(url))}>
      <iframe
        src={embed}
        title={caption || "Project video"}
        loading="lazy"
        allow="fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

export type VideoBlock = { type?: string; url?: string | null; objectId?: string | null; caption?: string | null; ratio?: number };

/** A video story block, uploaded or linked, with its caption. */
export function VideoBlockView({ block }: { block: VideoBlock }) {
  if (!block.objectId && !block.url) return null;
  // A link that cannot play in the page is a button already labelled with the caption.
  if (!block.objectId && !toEmbedUrl(block.url)) return <VideoLink url={block.url!} caption={block.caption} />;
  return (
    <figure className="media-video-figure">
      {block.objectId ? <UploadedVideoPlayer file={{ objectId: block.objectId, url: block.url }} title={block.caption ?? undefined} ratio={block.ratio} /> : <VideoLink url={block.url!} caption={block.caption} />}
      {block.caption && <figcaption className="tiny subtle">{block.caption}</figcaption>}
    </figure>
  );
}
