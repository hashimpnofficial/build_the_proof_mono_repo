/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/**
 * The editor's right-hand preview. It renders straight from the form state, so it changes on
 * every keystroke: "Card" is the tile other builders see in Explore, "Page" is the opened proof.
 * Nothing in it is a link, so a click can't navigate away from unsaved work.
 */
import { useEffect, useState } from "react";
import { BriefcaseBusiness, Eye, FileText, Lock, PanelRightOpen, Video, X } from "lucide-react";
import { useAuthProfile, type ProofFormInput } from "@/lib/data";
import { formatEnumLabel } from "@/lib/utils";
import { isVideo } from "@/lib/video";
import type { ProofFileDto } from "@/types";
import type { Block } from "./block-editor";
import { Avatar } from "./social-pages";

type Props = {
  values: ProofFormInput;
  blocks: Block[];
  files: ProofFileDto[];
  thumbnailUrl?: string | null;
  skills: { id: string; name: string }[];
  categoryName: string | null;
  tools: string[];
  checklist: { completedCount: number; total: number };
};

const isImageFile = (f: ProofFileDto) => Boolean(f.url) && (f.mimeType?.startsWith("image/") ?? (f.presentation === "IMAGE" || /\.(png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(f.url ?? "")));

function Placeholder({ text }: { text: string }) {
  return <span className="pv-placeholder">{text}</span>;
}

function PreviewCard({ p, cover, name, avatarUrl }: { p: Props; cover: string | null; name: string; avatarUrl: string | null }) {
  return <div className="explore-card pv-card" aria-hidden="true">
    <span className="explore-cover">{cover ? <img src={cover} alt="" /> : <span className="explore-cover-empty"><FileText size={32} /><small>Add an image to set the cover</small></span>}</span>
    <div className="explore-card-row">
      <span className="explore-owner"><Avatar url={avatarUrl} name={name} size="xs" /><span>{name}</span></span>
      <span className="explore-views"><Eye size={14} />0</span>
    </div>
    <h3 className="explore-title">{p.values.title.trim() || <Placeholder text="Your proof title" />}</h3>
    {p.categoryName ? <span className="explore-category">{p.categoryName}</span> : <span className="explore-category"><Placeholder text="Category" /></span>}
  </div>;
}

function PreviewPage({ p, cover, name, avatarUrl }: { p: Props; cover: string | null; name: string; avatarUrl: string | null }) {
  const v = p.values;
  const sections: [string, string | null | undefined][] = [
    ["Overview", v.description], ["The challenge", v.challenge], ["My contribution", v.contribution],
    ["Approach", v.approach], ["Solution", v.solution], ["Key outcomes", v.keyOutcomes],
  ];
  const filled = sections.filter(([, text]) => text?.trim());
  // Files used by a video block are the same video, so count them once.
  const videoBlocks = p.blocks.filter(b => b.type === "video" && (b.objectId || b.url?.trim()));
  const videoCount = videoBlocks.length + p.files.filter(f => isVideo(f) && !videoBlocks.some(b => b.objectId && b.objectId === f.objectId)).length;
  const images = [...p.files.filter(isImageFile).map(f => f.url!), ...p.blocks.filter(b => b.type === "image" && b.url).map(b => b.url!)].filter(u => u !== cover).slice(0, 4);
  return <div className="pv-page" aria-hidden="true">
    <div className="pv-owner"><Avatar url={avatarUrl} name={name} size="sm" /><div><strong>{name}</strong><small>Just now</small></div></div>
    {p.categoryName && <span className="live-eyebrow">{p.categoryName}</span>}
    <h3>{v.title.trim() || <Placeholder text="Your proof title" />}</h3>
    <p className="pv-summary">{v.summary.trim() || <Placeholder text="A one-line summary of what you built and why it matters." />}</p>
    <div className="sp-facts">
      {v.roleTitle?.trim() && <span><BriefcaseBusiness size={12} /> {v.roleTitle}</span>}
      {v.durationText?.trim() && <span>{v.durationText}</span>}
      {v.proofType && <span>{formatEnumLabel(v.proofType)}</span>}
    </div>
    {cover && <img className="pv-cover" src={cover} alt="" />}
    {images.length > 0 && <div className="pv-thumbs">{images.map((u, i) => <img key={u + i} src={u} alt="" />)}</div>}
    {videoCount > 0 && <p className="pv-videos"><Video size={14} /> {videoCount === 1 ? "1 video" : videoCount + " videos"}</p>}
    {filled.length ? filled.map(([title, text]) => <section key={title} className="pv-section"><h4>{title}</h4><p>{text}</p></section>)
      : <section className="pv-section"><h4>Your story</h4><p><Placeholder text="The challenge, your approach and the outcome appear here as you write them." /></p></section>}
    {p.blocks.filter(b => (b.type === "text" || b.type === "heading") && b.value?.trim()).slice(0, 4).map(b => b.type === "heading" ? <h4 key={b.id} className="pv-block-head">{b.value}</h4> : <p key={b.id} className="pv-block-text">{b.value}</p>)}
    {(p.skills.length > 0 || p.tools.length > 0) && <div className="tag-row">{p.skills.map(s => <span className="tag" key={s.id}>{s.name}</span>)}{p.tools.map(t => <span className="tag pv-tool" key={t}>{t}</span>)}</div>}
  </div>;
}

export function ProofLivePreview(props: Props) {
  const { profile } = useAuthProfile();
  const [mode, setMode] = useState<"card" | "page">("card"), [open, setOpen] = useState(false);
  // The drawer is only a small-screen thing; close it if the window grows past the breakpoint.
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1100px)");
    const onChange = () => { if (query.matches) setOpen(false); };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const name = profile?.name || "You", avatarUrl = profile?.avatarUrl ?? null;
  const cover = props.thumbnailUrl ?? props.files.find(isImageFile)?.url ?? props.blocks.find(b => b.type === "image" && b.url)?.url ?? null;
  const visibility = props.values.visibility ?? "PRIVATE";
  const { completedCount, total } = props.checklist;
  return <>
    <button type="button" className="btn btn-secondary pv-open" aria-controls="proof-preview" aria-expanded={open} onClick={() => setOpen(true)}><PanelRightOpen size={16} /> Preview</button>
    {open && <div className="pv-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
    <aside id="proof-preview" className={"editor-preview" + (open ? " is-open" : "")} aria-label="Live preview">
      <div className="pv-head">
        <div>
          <span className="eyebrow">Live preview</span>
          <small>{completedCount}/{total} complete · <span className="pv-visibility">{visibility !== "PUBLIC" && <Lock size={11} aria-hidden="true" />} {formatEnumLabel(visibility)}</span></small>
        </div>
        <button type="button" className="pv-close" aria-label="Close preview" onClick={() => setOpen(false)}><X size={18} /></button>
      </div>
      <div className="pv-toggle" role="group" aria-label="Preview as">
        <button type="button" aria-pressed={mode === "card"} onClick={() => setMode("card")}>Card</button>
        <button type="button" aria-pressed={mode === "page"} onClick={() => setMode("page")}>Page</button>
      </div>
      <div className="pv-stage">
        {mode === "card" ? <PreviewCard p={props} cover={cover} name={name} avatarUrl={avatarUrl} /> : <PreviewPage p={props} cover={cover} name={name} avatarUrl={avatarUrl} />}
      </div>
      <p className="pv-note">{mode === "card" ? "How your proof appears in Explore and on your profile." : "How your proof reads when someone opens it."}{visibility !== "PUBLIC" ? " Set visibility to Public on the last step so other builders can find it." : ""}</p>
    </aside>
  </>;
}
