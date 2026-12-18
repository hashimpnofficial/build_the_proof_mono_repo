"use client";
/** One block on the canvas: its handle and buttons, and the right way to edit what it holds. */
import { ArrowDown, ArrowUp, FileText, GripVertical, Link2, X } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { MediaImage } from "@/components/media-gallery";
import { GRID, gridCell } from "@/components/proof-showcase";
import { UploadedVideoPlayer, VideoLink } from "@/components/proof-video";
import { fileSize, type Media } from "@/lib/proof-blocks";
import type { DraftBlock, Upload } from "@/lib/proof-canvas";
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

function Picture({ item, upload, crop, isFlush, onRetry }: { item: Media & { caption?: string }; upload?: Upload; crop?: boolean; isFlush?: boolean; onRetry: () => void }) {
  return (
    <VStack className={`relative overflow-hidden ${isFlush ? "" : "rounded-lg"} bg-muted [&_img]:block [&_img]:w-full ${crop ? "aspect-4/3 [&_img]:h-full [&_img]:object-cover" : "min-h-24"} ${upload ? "[&_img]:opacity-45" : ""}`}>
      <MediaImage file={{ objectId: item.objectId, url: item.src ?? null, mimeType: item.mimeType, label: item.caption, filename: item.name }} thumbnail />
      {upload && <UploadNote upload={upload} name={item.name} onRetry={onRetry} />}
    </VStack>
  );
}

const Caption = ({ value, label = "Caption", onChange }: { value?: string; label?: string; onChange: (value: string) => void }) =>
  <input className="pc-quiet" aria-label={label} placeholder={`Add a ${label.toLowerCase()} (optional)`} maxLength={500} value={value ?? ""} onChange={event => onChange(event.target.value)} />;

function BlockBody({ draft, block }: { draft: ProofDraft; block: DraftBlock }) {
  const set = (patch: object) => draft.updateBlock(block.id, patch);
  switch (block.type) {
    case "heading": return <input className="pc-quiet pc-heading" aria-label="Heading" placeholder="Heading" maxLength={300} value={block.value} onChange={event => set({ value: event.target.value })} />;
    case "text": return (
      <VStack>
        <input className="pc-quiet pc-heading" aria-label="Heading" placeholder="Heading (optional)" maxLength={300} value={block.heading ?? ""} onChange={event => set({ heading: event.target.value })} />
        <textarea className="pc-quiet pc-text" aria-label="Text" rows={3} maxLength={10000} placeholder="Explain a decision, your process or a result" value={block.value} onChange={event => set({ value: event.target.value })} />
      </VStack>
    );
    case "image": return <VStack><Picture item={block} upload={block.upload} onRetry={() => draft.retry(block.id, block.upload!.file)} /><Caption value={block.caption} onChange={caption => set({ caption })} /></VStack>;
    case "grid": return (
      <VStack className="@container"><VStack gap={block.gap ? 3 : 0} className={`${GRID} ${block.gap ? "" : "overflow-hidden rounded-lg"}`}>
        {block.items.map((item, index) => (
          <VStack key={item.key} className={`relative ${gridCell(index, block.items.length)}`}>
            <Picture item={item} upload={item.upload} crop isFlush={!block.gap} onRetry={() => draft.retry(item.key, item.upload!.file)} />
            <HStack className="absolute end-1 top-1 rounded-lg bg-surface"><IconButton label={`Remove image ${index + 1} from the grid`} Icon={X} onClick={() => draft.removeItem(block.id, item.key)} /></HStack>
            <Caption label={`Caption for image ${index + 1}`} value={item.caption} onChange={caption => set({ items: block.items.map(other => (other.key === item.key ? { ...other, caption } : other)) })} />
          </VStack>
        ))}
      </VStack></VStack>
    );
    case "video": return (
      <VStack>
        {block.url && !block.objectId && !block.upload ? <VideoLink url={block.url} caption={block.caption} />
          : <VStack className="relative overflow-hidden rounded-lg bg-muted"><UploadedVideoPlayer file={{ objectId: block.objectId, url: block.src }} title={block.caption ?? block.name} />{block.upload && <UploadNote upload={block.upload} name={block.name} onRetry={() => draft.retry(block.id, block.upload!.file)} />}</VStack>}
        <Caption value={block.caption} onChange={caption => set({ caption })} />
      </VStack>
    );
    case "file": return (
      <VStack>
        <HStack gap={3} align="center" className="relative min-h-20 rounded-lg bg-muted px-4 py-3">
          <FileText size={24} aria-hidden="true" className="shrink-0 text-accent" />
          <VStack className="min-w-0"><Text weight="semibold" wordBreak="break-all">{block.name ?? "Document"}</Text><Text size="sm" color="secondary">{fileSize(block.sizeBytes)}</Text></VStack>
          {block.upload && <UploadNote upload={block.upload} name={block.name} onRetry={() => draft.retry(block.id, block.upload!.file)} />}
        </HStack>
        <Caption value={block.caption} onChange={caption => set({ caption })} />
      </VStack>
    );
    case "link": return (
      <VStack>
        <HStack gap={3} align="center" className="min-h-14 rounded-lg bg-muted px-4 py-3"><Link2 size={22} aria-hidden="true" className="shrink-0 text-accent" /><Text wordBreak="break-all">{block.url}</Text></HStack>
        <input className="pc-quiet" aria-label="Link title" placeholder="Title, e.g. Live demo (optional)" maxLength={120} value={block.title ?? ""} onChange={event => set({ title: event.target.value })} />
        <input className="pc-quiet" aria-label="What the link shows" placeholder="What it shows (optional)" maxLength={500} value={block.note ?? ""} onChange={event => set({ note: event.target.value })} />
      </VStack>
    );
  }
}

export function BlockFrame({ draft, block, index, isDragged, onDrag }: { draft: ProofDraft; block: DraftBlock; index: number; isDragged: boolean; onDrag: (index: number | null) => void }) {
  const name = block.type === "grid" ? `Grid of ${block.items.length}` : NAME[block.type], place = `${name}, ${index + 1} of ${draft.blocks.length}`;
  const hasFailed = block.type === "grid" ? block.items.some(item => item.upload?.status === "failed") : block.upload?.status === "failed";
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
    <VStack as="section" id={block.id} aria-label={place} data-block={block.type} className={`pc-block ${hasFailed ? "border-error" : "border-border"} ${isDragged ? "opacity-50" : ""}`}>
      <HStack align="center" gap={1}>
        {/* Dragging starts from the handle only, so text inside a block can still be selected. */}
        <HStack gap={2} align="center" draggable className="min-h-11 flex-1 cursor-grab ps-2" onDragStart={(event: React.DragEvent) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", block.id); onDrag(index); }} onDragEnd={() => onDrag(null)}>
          <GripVertical size={16} aria-hidden="true" className="text-secondary" /><Text size="sm" weight="medium" color="secondary">{name}</Text>
        </HStack>
        {block.type === "grid" && <Button size="lg" variant="ghost" label={`Split ${place} into separate images`} onClick={() => draft.split(block.id)}>Split</Button>}
        <IconButton label={`Move up: ${place}`} Icon={ArrowUp} isDisabled={index === 0} onClick={() => move(-1)} />
        <IconButton label={`Move down: ${place}`} Icon={ArrowDown} isDisabled={index === draft.blocks.length - 1} onClick={() => move(1)} />
        <IconButton label={`Remove: ${place}`} Icon={X} onClick={() => draft.removeBlock(block.id)} />
      </HStack>
      <BlockBody draft={draft} block={block} />
    </VStack>
  );
}
