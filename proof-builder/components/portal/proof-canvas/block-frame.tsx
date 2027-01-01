"use client";
/**
 * One block on the canvas: its handle and buttons, and the right way to edit what it holds. Images,
 * grids and videos run edge to edge as they will on the page, so their buttons float over them.
 */
import { useState } from "react";
import { ArrowDown, ArrowUp, Captions, FileText, GripVertical, Link2, Plus, Ungroup, X } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { MediaImage } from "@/components/media-gallery";
import { GRID_TILE, useGrid } from "@/components/proof-showcase";
import { UploadedVideoPlayer, VideoLink } from "@/components/proof-video";
import { documentDetail, documentPages, shownSite, type Media } from "@/lib/proof-blocks";
import type { DraftBlock, DraftItem, Upload, WebsiteAnswer } from "@/lib/proof-canvas";
import type { ProofDraft } from "./use-proof-draft";

const NAME: Record<DraftBlock["type"], string> = { heading: "Heading", text: "Text", image: "Image", video: "Video", grid: "Grid", file: "File", link: "Link" };
const IconButton = ({ label, Icon, isDisabled, onClick }: { label: string; Icon: typeof X; isDisabled?: boolean; onClick: () => void }) =>
  <Button size="lg" variant="ghost" isIconOnly label={label} tooltip={label} icon={<Icon size={18} />} isDisabled={isDisabled} onClick={onClick} />;

/** Over a tile: how its upload is going, and a way out when it fails. */
function UploadNote({ upload, name, onRetry }: { upload: Upload; name?: string; onRetry: () => void }) {
  if (upload.status !== "failed") return <HStack gap={3} align="center" role="status" className="pc-upload"><Spinner size="sm" /><Text size="sm" weight="medium" wordBreak="break-all" maxLines={1}>Uploading {name}</Text></HStack>;
  return (
    <HStack gap={3} align="center" wrap="wrap" role="alert" className="pc-upload border-error">
      <VStack className="min-w-0 flex-1 basis-32"><Text size="sm" weight="semibold" className="text-error">{name} didn&apos;t upload</Text><Text size="sm" color="secondary">{upload.error}</Text></VStack>
      <Button variant="primary" label={`Try ${name} again`} onClick={onRetry}>Try again</Button>
    </HStack>
  );
}

function Picture({ item, upload, ratio, isSpaced, onRetry }: { item: Media & { caption?: string }; upload?: Upload; ratio?: number; isSpaced?: boolean; onRetry: () => void }) {
  return (
    <VStack gap={0} style={{ aspectRatio: ratio }} className={`relative overflow-hidden ${isSpaced ? "rounded-xl" : ""} bg-muted [&_img]:block [&_img]:w-full ${ratio ? "[&_img]:h-full [&_img]:object-cover" : "min-h-24"} ${upload ? "[&_img]:opacity-45" : ""}`}>
      <MediaImage file={{ objectId: item.objectId, url: item.src ?? null, mimeType: item.mimeType, label: item.caption, filename: item.name }} thumbnail />
      {upload && <UploadNote upload={upload} name={item.name} onRetry={onRetry} />}
    </VStack>
  );
}

const Caption = ({ value, label = "Caption", onChange }: { value?: string; label?: string; onChange: (value: string) => void }) =>
  <input className="pc-quiet" aria-label={label} placeholder={`Add a ${label.toLowerCase()} (optional)`} maxLength={500} value={value ?? ""} onChange={event => onChange(event.target.value)} />;

function GridBody({ draft, block, hasCaptions }: { draft: ProofDraft; block: Extract<DraftBlock, { type: "grid" }>; hasCaptions: boolean }) {
  const { ref, tiles } = useGrid(block.items, Boolean(block.gap));
  const setCaption = (key: string, caption: string) => draft.updateBlock(block.id, { items: block.items.map((item: DraftItem) => (item.key === key ? { ...item, caption } : item)) });
  return (
    <VStack gap={0} className="@container">
      <HStack ref={ref} wrap="wrap" align="stretch" gap={block.gap ? 3 : 0}>
        {block.items.map((item, index) => (
          <VStack key={item.key} gap={0} data-image={tiles[index]!.key} style={tiles[index]!.style} className={`relative ${GRID_TILE}`}>
            <VStack gap={0} className="relative">
              <Picture item={item} upload={item.upload} ratio={tiles[index]!.ratio} isSpaced={block.gap} onRetry={() => draft.retry(item.key, item.upload!.file)} />
              {/* Below the block's own buttons while something is said at the bottom of the tile. */}
              <HStack className={`pc-float absolute end-2 rounded-lg ${item.upload ? "top-15" : "bottom-2"}`}><IconButton label={`Remove image ${index + 1} from the grid`} Icon={X} onClick={() => draft.removeItem(block.id, item.key)} /></HStack>
            </VStack>
            {hasCaptions && <Caption label={`Caption for image ${index + 1}`} value={item.caption} onChange={caption => setCaption(item.key, caption)} />}
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
}

/** The first pages of a document, small, so the builder sees that viewers can read it. */
function PageStrip({ file }: { file: Media }) {
  const pages = documentPages(file).slice(0, 5);
  if (file.preview?.status === "PENDING") return <HStack gap={2} align="center" role="status" className="px-4 pb-1"><Spinner size="sm" /><Text size="sm" color="secondary">Making a preview. You can keep working or publish now.</Text></HStack>;
  if (!pages.length) return null;
  return (
    <HStack gap={2} role="group" aria-label={`Pages of ${file.name ?? "the document"}`} tabIndex={0} className="overflow-x-auto pb-1">
      {pages.map(page => <VStack key={page.page} gap={0} style={{ aspectRatio: page.ratio }} className="h-36 shrink-0 overflow-hidden rounded-md border border-border bg-muted [&_img]:block [&_img]:h-full [&_img]:w-full"><MediaImage file={{ objectId: page.objectId, page: page.page, url: page.src ?? null, mimeType: page.mimeType, label: page.caption }} thumbnail /></VStack>)}
    </HStack>
  );
}

/** What visitors will see of a linked website, and the choices about it. */
function SitePanel({ draft, block }: { draft: ProofDraft; block: Extract<DraftBlock, { type: "link" }> }) {
  const site = block.site as WebsiteAnswer | null | undefined, shown = shownSite(block), isLink = block.display === "link";
  if (site === null) return null;
  const isWaiting = !site || site.status === "PENDING" || site.isWaiting;
  const about = isLink ? "Visitors see this as a link."
    : shown?.canEmbed ? "Visitors can explore the live website in your proof."
    : shown ? "This website can't run inside other pages, so visitors see this picture of it."
    : isWaiting ? "" : "This website couldn't be opened, so visitors see it as a link.";
  return (
    <VStack gap={2}>
      {shown?.picture && <div tabIndex={0} role="group" aria-label={`Picture of ${block.url}`} className="h-64 overflow-y-auto rounded-lg border border-border bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed API address. */}
        <img src={shown.picture.url} width={shown.picture.width} height={shown.picture.height} alt="" className="block h-auto w-full" />
      </div>}
      <HStack gap={2} align="center" wrap="wrap" className="px-1">
        {isWaiting && <Spinner size="sm" />}
        <Text as="p" size="sm" color="secondary" className="min-w-0 flex-1 basis-56"><span role="status">{isWaiting ? "Getting the website ready. You can keep working or publish now." : about}</span></Text>
        {!isWaiting && !isLink && <Button size="lg" variant="ghost" label={site.status === "FAILED" ? "Try again" : "Take a new picture"} onClick={() => void draft.refreshSite(block.url)} />}
        {(isLink || shown) && <Button size="lg" variant="ghost" label={isLink ? "Show website" : "Show as link"} onClick={() => draft.updateBlock(block.id, { display: isLink ? undefined : "link" })} />}
      </HStack>
    </VStack>
  );
}

function BlockBody({ draft, block, hasCaptions }: { draft: ProofDraft; block: DraftBlock; hasCaptions: boolean }) {
  const set = (patch: object) => draft.updateBlock(block.id, patch);
  switch (block.type) {
    case "heading": return <input className="pc-quiet pc-heading" aria-label="Heading" placeholder="Heading" maxLength={300} value={block.value} onChange={event => set({ value: event.target.value })} />;
    case "text": return (
      <VStack>
        <input className="pc-quiet pc-heading" aria-label="Heading" placeholder="Heading (optional)" maxLength={300} value={block.heading ?? ""} onChange={event => set({ heading: event.target.value })} />
        <textarea className="pc-quiet pc-text" aria-label="Text" rows={3} maxLength={10000} placeholder="Explain a decision, your process or a result" value={block.value} onChange={event => set({ value: event.target.value })} />
      </VStack>
    );
    case "image": return <VStack gap={0}><Picture item={block} upload={block.upload} ratio={block.ratio} isSpaced={block.gap} onRetry={() => draft.retry(block.id, block.upload!.file)} />{hasCaptions && <Caption value={block.caption} onChange={caption => set({ caption })} />}</VStack>;
    case "grid": return <GridBody draft={draft} block={block} hasCaptions={hasCaptions} />;
    case "video": return (
      <VStack gap={0} className={block.gap ? undefined : "[&_.media-embed]:rounded-none! [&_.media-video]:rounded-none!"}>
        {block.url && !block.objectId && !block.upload ? <VideoLink url={block.url} caption={block.caption} />
          : <VStack gap={0} className="relative overflow-hidden"><UploadedVideoPlayer file={{ objectId: block.objectId, url: block.src }} title={block.caption ?? block.name} ratio={block.ratio} />{block.upload && <UploadNote upload={block.upload} name={block.name} onRetry={() => draft.retry(block.id, block.upload!.file)} />}</VStack>}
        {hasCaptions && <Caption value={block.caption} onChange={caption => set({ caption })} />}
      </VStack>
    );
    case "file": return (
      <VStack>
        <HStack gap={3} align="center" className="relative min-h-20 rounded-lg bg-muted px-4 py-3">
          <FileText size={24} aria-hidden="true" className="shrink-0 text-accent" />
          <VStack className="min-w-0"><Text weight="semibold" wordBreak="break-all">{block.name ?? "Document"}</Text><Text size="sm" color="secondary">{documentDetail(block)}</Text></VStack>
          {block.upload && <UploadNote upload={block.upload} name={block.name} onRetry={() => draft.retry(block.id, block.upload!.file)} />}
        </HStack>
        <PageStrip file={block} />
        <Caption value={block.caption} onChange={caption => set({ caption })} />
      </VStack>
    );
    case "link": return (
      <VStack>
        <HStack gap={3} align="center" className="min-h-14 rounded-lg bg-muted px-4 py-3"><Link2 size={22} aria-hidden="true" className="shrink-0 text-accent" /><Text wordBreak="break-all">{block.url}</Text></HStack>
        <SitePanel draft={draft} block={block} />
        <input className="pc-quiet" aria-label="Link title" placeholder="Title, e.g. Live demo (optional)" maxLength={120} value={block.title ?? ""} onChange={event => set({ title: event.target.value })} />
        <input className="pc-quiet" aria-label="What the link shows" placeholder="What it shows (optional)" maxLength={500} value={block.note ?? ""} onChange={event => set({ note: event.target.value })} />
      </VStack>
    );
  }
}

export function BlockFrame({ draft, block, index, isDragged, onDrag, onAddBelow, isAdding }: {
  draft: ProofDraft; block: DraftBlock; index: number; isDragged: boolean; onDrag: (index: number | null) => void;
  /** Opens the choices for something new right after this block. */
  onAddBelow: () => void; isAdding: boolean;
}) {
  const name = block.type === "grid" ? `Grid of ${block.items.length}` : NAME[block.type], place = `${name}, ${index + 1} of ${draft.blocks.length}`;
  const hasFailed = block.type === "grid" ? block.items.some(item => item.upload?.status === "failed") : block.upload?.status === "failed";
  const isMedia = block.type === "image" || block.type === "grid" || block.type === "video";
  // A caption box would put a gap under every picture, so it appears only when it is asked for or used.
  const [wantsCaptions, setWantsCaptions] = useState(false);
  const hasCaptions = wantsCaptions || (block.type === "grid" ? block.items.some(item => item.caption) : isMedia && Boolean(block.caption));
  const focusIn = (selector: string) => requestAnimationFrame(() => document.getElementById(block.id)?.querySelector<HTMLElement>(selector)?.focus());
  // Keeps the keyboard on the same button as its block moves.
  function move(by: -1 | 1) {
    draft.move(index, index + by);
    requestAnimationFrame(() => {
      const frame = document.getElementById(block.id), buttons = ["Move up", "Move down"].map(label => frame?.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`));
      const target = by < 0 ? buttons : buttons.reverse();
      (target.find(button => button && !button.disabled && button.getAttribute("aria-disabled") !== "true"))?.focus();
    });
  }
  return (
    <VStack as="section" gap={0} id={block.id} aria-label={place} data-block={block.type} data-media={isMedia || undefined} className={`pc-block ${hasFailed ? "has-failed" : ""} ${isDragged ? "opacity-50" : ""}`}>
      <HStack align="center" gap={0} className="pc-tools">
        {/* Dragging starts from the handle only, so text inside a block can still be selected. */}
        <HStack gap={2} align="center" draggable className="min-h-11 min-w-0 flex-1 cursor-grab ps-2" onDragStart={(event: React.DragEvent) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", block.id); onDrag(index); }} onDragEnd={() => onDrag(null)}>
          <GripVertical size={16} aria-hidden="true" className="shrink-0 text-secondary" /><Text size="sm" weight="medium" color="secondary" maxLines={1} className={isMedia ? "max-sm:hidden" : undefined}>{name}</Text>
        </HStack>
        {isMedia && !hasCaptions && <IconButton label={`Add a caption: ${place}`} Icon={Captions} onClick={() => { setWantsCaptions(true); focusIn("input[aria-label^=Caption]"); }} />}
        {block.type === "grid" && <IconButton label={`Split into separate images: ${place}`} Icon={Ungroup} onClick={() => draft.split(block.id)} />}
        <Button size="lg" variant="ghost" isIconOnly label={`Add something after: ${place}`} tooltip="Add something here" icon={<Plus size={18} />} aria-expanded={isAdding} onClick={onAddBelow} />
        <IconButton label={`Move up: ${place}`} Icon={ArrowUp} isDisabled={index === 0} onClick={() => move(-1)} />
        <IconButton label={`Move down: ${place}`} Icon={ArrowDown} isDisabled={index === draft.blocks.length - 1} onClick={() => move(1)} />
        <IconButton label={`Remove: ${place}`} Icon={X} onClick={() => draft.removeBlock(block.id)} />
      </HStack>
      <BlockBody draft={draft} block={block} hasCaptions={hasCaptions} />
    </VStack>
  );
}
