"use client";
/** The page the builder composes: title, summary, then blocks in the order people will read them. */
import { useRef, useState } from "react";
import { Github, UploadCloud } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { hasGap } from "@/lib/proof-blocks";
import { FILE_ACCEPT, IMAGE_ACCEPT } from "@/lib/proof-canvas";
import { VIDEO_ACCEPT } from "@/lib/video";
import { ADD_KINDS, type AddKind } from "./add-panel";
import { BlockFrame } from "./block-frame";
import type { ProofDraft } from "./use-proof-draft";

const ACCEPT: Partial<Record<AddKind, string>> = { image: IMAGE_ACCEPT, grid: IMAGE_ACCEPT, video: VIDEO_ACCEPT, file: ".pdf,.docx,.pptx,.xlsx,.zip" };
const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

/** Where new work goes, shared by the add panel, the dock and "Add here". */
export function useAdder(draft: ProofDraft) {
  const input = useRef<HTMLInputElement>(null);
  const pick = useRef<{ kind: AddKind; at?: number }>({ kind: "file" });
  /** The place an address is being typed for. Null when the box is closed. */
  const [linkAt, setLinkAt] = useState<number | null>(null);
  const [menuAt, setMenuAt] = useState<number | null>(null);
  function add(kind: AddKind, at?: number) {
    setMenuAt(null);
    if (kind === "link") { setLinkAt(at ?? draft.blocks.length); return; }
    setLinkAt(null);
    if (kind === "text") {
      const id = draft.addText(at);
      requestAnimationFrame(() => document.getElementById(id)?.querySelector<HTMLElement>("textarea")?.focus());
      return;
    }
    pick.current = { kind, at };
    input.current!.accept = ACCEPT[kind]!;
    input.current!.click();
  }
  const picker = (
    <input ref={input} type="file" multiple hidden aria-label="Choose files to add" onChange={event => {
      const files = Array.from(event.target.files ?? []), { kind, at } = pick.current;
      event.target.value = "";
      draft.addFiles(files, at, kind !== "grid");
    }} />
  );
  return { add, picker, linkAt, setLinkAt, menuAt, setMenuAt };
}
export type Adder = ReturnType<typeof useAdder>;

function LinkBox({ draft, adder, at }: { draft: ProofDraft; adder: Adder; at: number }) {
  const [url, setUrl] = useState(""), [isWrong, setWrong] = useState(false);
  function submit() {
    if (draft.addLink(url, at)) adder.setLinkAt(null); else setWrong(true);
  }
  return (
    <VStack gap={3} className="rounded-xl border border-border bg-muted p-4">
      <HStack gap={2} align="end" wrap="wrap">
        <TextInput label="Link" hasAutoFocus type="url" placeholder="yourname.com" value={url} onChange={value => { setUrl(value); setWrong(false); }} onEnter={submit} containerClassName="min-w-56 flex-1"
          status={isWrong ? { type: "error", message: "Use a website address, such as https://yourname.com" } : undefined} />
        <HStack gap={2}><Button size="lg" variant="primary" label="Add link" isDisabled={!url.trim()} onClick={submit} /><Button size="lg" variant="ghost" label="Cancel" onClick={() => adder.setLinkAt(null)} /></HStack>
      </HStack>
      <Text as="p" size="sm" color="secondary">Your website or portfolio shows inside the proof. YouTube, Vimeo and Loom links play in the page. Other links, such as Figma or Drive, work too.</Text>
    </VStack>
  );
}

/** What can go at one place. Opened from a block's own + button, or from the line after the last block. */
function AddMenu({ adder, at }: { adder: Adder; at: number }) {
  return <HStack gap={2} wrap="wrap" justify="center" role="group" aria-label="What to add here" className="py-3">{ADD_KINDS.map(({ kind, label, Icon }) => <Button key={kind} size="lg" label={label} icon={<Icon size={16} />} onClick={() => adder.add(kind, at)} />)}</HStack>;
}

export function Canvas({ draft, adder, onImport }: { draft: ProofDraft; adder: Adder; onImport?: () => void }) {
  const { values, blocks, change } = draft;
  const [isOver, setOver] = useState(false), [dragged, setDragged] = useState<number | null>(null);
  const isEmpty = blocks.length === 0;
  // Spacing only means something once there are two things for it to sit between.
  const canSpace = blocks.length > 1 || blocks[0]?.type === "grid", isSpaced = hasGap(blocks), end = blocks.length;

  function drop(event: React.DragEvent, at?: number) {
    if (!hasFiles(event)) return;
    event.preventDefault(); event.stopPropagation();
    setOver(false);
    draft.addFiles(Array.from(event.dataTransfer.files), at);
  }
  // A link or a screenshot pasted outside a text box becomes a block.
  function paste(event: React.ClipboardEvent) {
    if ((event.target as HTMLElement).closest("input, textarea")) return;
    const files = Array.from(event.clipboardData.files);
    if (files.length ? !draft.addFiles(files) : draft.addLink(event.clipboardData.getData("text/plain"))) event.preventDefault();
  }

  return (
    <VStack as="section" aria-label="Your proof" tabIndex={-1} onPaste={paste}
      onDragOver={event => { if (hasFiles(event)) { event.preventDefault(); setOver(true); } }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false); }}
      onDrop={drop}
      className={`pc-paper ${isOver || dragged !== null ? "is-dragging" : ""} min-w-0 rounded-2xl border bg-surface outline-none ${isOver ? "border-accent bg-accent-muted" : "border-border"}`}>
      <VStack gap={2}>
        <textarea id="proof-title" className="pc-title" aria-label="Project title" rows={1} maxLength={100} placeholder="Name your project (optional)" value={values.title}
          onChange={event => change("title", event.target.value.replace(/\n/g, " "))} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); document.getElementById("proof-summary")?.focus(); } }} />
        <textarea id="proof-summary" className="pc-summary" aria-label="Summary" rows={2} maxLength={200} placeholder="Sum it up in a line or two: what you made and the problem it solved (optional)" value={values.summary}
          onChange={event => change("summary", event.target.value.replace(/\n/g, " "))} />
      </VStack>

      {isEmpty && (
        <VStack gap={5}>
          <VStack gap={3} align="center" className="pc-drop relative rounded-xl border-2 border-dashed border-border-strong bg-muted px-6 py-12 text-center focus-within:border-accent">
            <UploadCloud size={36} aria-hidden="true" className="text-accent" />
            <Heading level={2} weight="semibold">Drop your work here</Heading>
            <Text as="p" color="secondary" className="max-w-md">Images, videos, PDFs, slides, spreadsheets or a zip. You can also paste a link.</Text>
            <HStack className="rounded-full bg-accent-bg px-6 py-3 text-on-accent" aria-hidden="true"><Text weight="semibold" color="inherit">Choose files</Text></HStack>
            <Text as="p" size="sm" color="secondary">Up to 20 files, 25 MB each, 100 MB in total</Text>
            {/* The real input covers the box, so a click, a drop and the keyboard all reach it. */}
            <input type="file" multiple accept={FILE_ACCEPT} aria-label="Upload proof files" className="absolute inset-0 size-full cursor-pointer opacity-0" onChange={event => { draft.addFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
          </VStack>
          <HStack gap={2} align="center" justify="center" wrap="wrap">
            <Text color="secondary">Or start with</Text>
            <Button size="lg" label="Some text" onClick={() => adder.add("text")} />
            <Button size="lg" label="A link" onClick={() => adder.add("link")} />
            {onImport && <Button size="lg" label="A GitHub repository" icon={<Github size={16} />} onClick={onImport} />}
          </HStack>
        </VStack>
      )}

      {canSpace && (
        <HStack className="rounded-xl border border-border px-4 py-3">
          <Switch width="100%" label="Gap between items" description={isSpaced ? "Everything sits a little apart." : "Everything touches, with no space in between."} labelPosition="start" labelSpacing="spread" value={isSpaced} onChange={draft.setGap} />
        </HStack>
      )}

      <VStack gap={isSpaced ? 3 : 0} as="ol" className="m-0 list-none p-0">
        {adder.linkAt === 0 && <li><LinkBox draft={draft} adder={adder} at={0} /></li>}
        {blocks.map((block, index) => (
          <VStack as="li" key={block.id} gap={0}
            onDragOver={(event: React.DragEvent) => { if (dragged !== null || hasFiles(event)) event.preventDefault(); }}
            onDrop={(event: React.DragEvent) => { if (dragged === null) { drop(event, index + 1); return; } event.preventDefault(); event.stopPropagation(); draft.move(dragged, index); setDragged(null); }}>
            <BlockFrame draft={draft} block={block} index={index} isDragged={dragged === index} onDrag={setDragged} isAdding={adder.menuAt === index + 1 && index + 1 < end} onAddBelow={() => adder.setMenuAt(adder.menuAt === index + 1 ? null : index + 1)} />
            {index + 1 < end && adder.menuAt === index + 1 && <AddMenu adder={adder} at={index + 1} />}
            {adder.linkAt === index + 1 && <VStack className="py-3"><LinkBox draft={draft} adder={adder} at={index + 1} /></VStack>}
          </VStack>
        ))}
      </VStack>
      {!isEmpty && adder.linkAt !== end && (
        <VStack gap={0}>
          <HStack gap={3} align="center" className="before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
            <Button size="lg" variant="ghost" label={`Add something at position ${end + 1}`} aria-expanded={adder.menuAt === end} onClick={() => adder.setMenuAt(adder.menuAt === end ? null : end)}>+ Add here</Button>
          </HStack>
          {adder.menuAt === end && <AddMenu adder={adder} at={end} />}
        </VStack>
      )}
    </VStack>
  );
}
