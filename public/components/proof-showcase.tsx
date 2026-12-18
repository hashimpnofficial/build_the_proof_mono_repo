"use client";
/**
 * The page a finished proof is shown on: the work in the builder's order, with the person and the
 * facts beside it. Copies live in proof-builder, public and company; keep them identical
 * (proof-builder/tests/showcase-copies.test.cjs). Each app passes in its own actions, and wraps the
 * page in its ThemeRoot. Layout follows the container, not the window, so the editor can preview
 * the phone layout inside a narrow box.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, FileText, Link2 } from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { freshFileUrl, ImageLightbox, MediaImage, type GalleryFile } from "@/components/media-gallery";
import { VideoBlockView } from "@/components/proof-video";
import { composeBlocks, fileSize, gridWidths, hasGap, hasWork, proofTypeLabel, type GridItem, type Media, type ProofFileLike, type ShowBlock } from "@/lib/proof-blocks";

type Maybe = string | null | undefined;
export type ShowcaseProof = {
  title: string; summary?: Maybe; description?: Maybe; contentBlocks?: unknown; files?: ProofFileLike[] | null;
  skillCategory?: { name: string } | null; skills?: { id: string; name: string }[]; tools?: string[] | null;
  roleTitle?: Maybe; proofType?: Maybe; clientType?: Maybe; clientName?: Maybe; durationText?: Maybe;
  timelineStart?: Maybe; timelineEnd?: Maybe; publishedAt?: Maybe; metrics?: { views: number } | null;
  challenge?: Maybe; approach?: Maybe; contribution?: Maybe; solution?: Maybe; methods?: Maybe; outcome?: Maybe; keyOutcomes?: Maybe;
};
export type ShowcaseOwner = { name: string; username?: Maybe; avatarUrl?: Maybe; headline?: Maybe; href?: string | null };

const asGalleryFile = (item: Media & { caption?: string }): GalleryFile => ({ objectId: item.objectId, url: item.src ?? null, mimeType: item.mimeType, label: item.caption, filename: item.name });

/** Space between items when the builder asks for it: step 3 of the spacing scale, in pixels. */
const GAP = 12;
/** One image's place in a grid: its own shape, in rows for a narrow column and a wide one. Needs an @container around the grid. */
export const GRID_TILE = "min-w-0 basis-(--narrow) @md:basis-(--wide)";

/**
 * Lays out a grid without cropping anything: every image keeps its shape, and the images in a row
 * share one height. An image saved without its shape is measured as soon as the browser knows it.
 */
export function useGrid(items: GridItem[], isSpaced: boolean) {
  const ref = useRef<HTMLElement>(null), [measured, setMeasured] = useState<Record<string, number>>({});
  const keys = items.map((item, index) => item.objectId ?? item.src ?? String(index));
  const waiting = keys.filter((key, index) => !items[index]!.ratio && !measured[key]).join();
  useEffect(() => {
    if (!waiting) return;
    const read = () => {
      const found: Record<string, number> = {};
      ref.current?.querySelectorAll<HTMLElement>("[data-image]").forEach(tile => {
        const image = tile.querySelector("img");
        if (image?.naturalWidth && waiting.split(",").includes(tile.dataset.image!)) found[tile.dataset.image!] = image.naturalWidth / image.naturalHeight;
      });
      if (Object.keys(found).length) setMeasured(old => ({ ...old, ...found }));
    };
    read();
    // The size is known long before a large image has finished loading, and no event says when.
    const timer = setInterval(read, 200);
    return () => clearInterval(timer);
  }, [waiting]);
  const ratios = items.map((item, index) => item.ratio ?? measured[keys[index]!] ?? 1), gap = isSpaced ? GAP : 0;
  const wide = gridWidths(ratios, "wide", gap), narrow = gridWidths(ratios, "narrow", gap);
  return {
    ref,
    tiles: ratios.map((ratio, index) => ({ key: keys[index]!, ratio, style: { "--wide": wide[index], "--narrow": narrow[index], flexGrow: ratio * 100 } as React.CSSProperties })),
  };
}

/** Images that touch have square corners, and their focus ring sits inside so a neighbour cannot cover it. */
function Picture({ item, number, onOpen, isSpaced, tile }: { item: GridItem; number: number; onOpen: (index: number) => void; isSpaced: boolean; tile?: ReturnType<typeof useGrid>["tiles"][number] }) {
  return (
    <button type="button" data-image={tile?.key} aria-label={`Open image ${number}${item.caption ? `: ${item.caption}` : ""}`} onClick={() => onOpen(number - 1)} style={{ ...tile?.style, aspectRatio: tile?.ratio ?? item.ratio }}
      className={`block cursor-zoom-in overflow-hidden ${tile ? GRID_TILE : "w-full"} ${isSpaced ? "rounded-xl focus-visible:outline-offset-2" : "focus-visible:-outline-offset-3! focus-visible:outline-accent!"} bg-muted p-0 focus-visible:outline-3 focus-visible:outline-accent [&_img]:block [&_img]:w-full ${tile || item.ratio ? "[&_img]:h-full [&_img]:object-cover" : ""}`}>
      <MediaImage file={asGalleryFile(item)} thumbnail />
    </button>
  );
}

function PictureGrid({ items, numberOf, onOpen, isSpaced }: { items: GridItem[]; numberOf: (item: GridItem) => number; onOpen: (index: number) => void; isSpaced: boolean }) {
  const { ref, tiles } = useGrid(items, isSpaced);
  return <HStack ref={ref} wrap="wrap" align="stretch" gap={isSpaced ? 3 : 0}>{items.map((item, index) => <Picture key={tiles[index]!.key + index} item={item} tile={tiles[index]} isSpaced={isSpaced} number={numberOf(item)} onOpen={onOpen} />)}</HStack>;
}

/** A document or a link, as one row that opens in a new tab. */
function OpenRow({ Icon, title, detail, note, href, objectId, isSpaced }: { isSpaced: boolean; Icon: typeof FileText; title: string; detail?: string; note?: string; href?: string; objectId?: string }) {
  const [error, setError] = useState(false), [busy, setBusy] = useState(false);
  async function open() {
    // The tab has to open during the click; a browser blocks one opened after the address arrives.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    setBusy(true); setError(false);
    try {
      const url = await freshFileUrl(objectId!);
      if (tab) tab.location.href = url; else window.location.assign(url);
    } catch { tab?.close(); setError(true); }
    finally { setBusy(false); }
  }
  return (
    <HStack gap={4} align="center" wrap="wrap" className={`px-5 py-4 ${isSpaced ? "rounded-xl border border-border" : "border-b border-border bg-muted last:border-b-0"} pointer-coarse:[&_.astryx-button]:min-h-11`}>
      <Icon size={26} aria-hidden="true" className="shrink-0 text-accent" />
      <VStack gap={0.5} className="min-w-0 flex-1 basis-48">
        <Text weight="semibold" wordBreak="break-word">{title}</Text>
        {detail && <Text size="sm" color="secondary" wordBreak="break-all">{detail}</Text>}
        {note && <Text as="p" size="sm">{note}</Text>}
        {error && <Text as="p" size="sm" className="text-error"><span role="alert">This file could not be opened. Please try again.</span></Text>}
      </VStack>
      {href
        ? <Button size="lg" label={`Open ${title} in a new tab`} href={href} target="_blank" rel="noreferrer" endContent={<ArrowUpRight size={16} /> as never}>Open</Button>
        : <Button size="lg" label={`Open ${title} in a new tab`} isLoading={busy} onClick={() => void open()} endContent={<ArrowUpRight size={16} /> as never}>Open</Button>}
    </HStack>
  );
}

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** The work itself, in order. Every image on the page shares one full-screen viewer. */
export function ProofBlocks({ blocks }: { blocks: ShowBlock[] }) {
  const [active, setActive] = useState<number | null>(null);
  const shown = blocks.filter(hasWork);
  const images = shown.flatMap(block => (block.type === "image" ? [block as GridItem] : block.type === "grid" ? block.items : []));
  const isSpaced = hasGap(shown);
  if (!shown.length) return null;
  return (
    <VStack gap={isSpaced ? 3 : 0} data-spacing={isSpaced ? "spaced" : "touching"} className={`proof-blocks @container min-w-0 ${isSpaced ? "" : "overflow-hidden rounded-xl"}`}>
      {shown.map(block => {
        switch (block.type) {
          // Words keep a little room of their own, so they never press against a picture.
          case "heading": return <Heading key={block.id} level={2} weight="semibold" wordBreak="break-word" className="pb-1 pt-6">{block.value}</Heading>;
          case "text": return (
            <VStack key={block.id} gap={2} className="max-w-prose py-6">
              {block.heading && <Heading level={2} weight="semibold" wordBreak="break-word">{block.heading}</Heading>}
              {block.value.trim() && <Text as="p" size="lg" weight="normal" wordBreak="break-word" className="whitespace-pre-wrap leading-relaxed">{block.value}</Text>}
            </VStack>
          );
          case "image": return (
            <VStack key={block.id} as="figure" gap={0} className="m-0">
              <Picture item={block} isSpaced={isSpaced} number={images.indexOf(block as GridItem) + 1} onOpen={setActive} />
              {block.caption && <figcaption className={isSpaced ? "pt-2" : "px-1 pb-4 pt-2"}><Text size="sm" color="secondary">{block.caption}</Text></figcaption>}
            </VStack>
          );
          case "grid": return <PictureGrid key={block.id} items={block.items} numberOf={item => images.indexOf(item) + 1} onOpen={setActive} isSpaced={isSpaced} />;
          case "video": return (
            <VStack key={block.id} gap={0} className={`[&_figcaption]:pb-4 [&_figure]:m-0! ${isSpaced ? "" : "[&_.media-embed]:rounded-none! [&_.media-video]:rounded-none!"}`}>
              <VideoBlockView block={{ type: "video", objectId: block.objectId, url: block.objectId ? block.src : block.url, caption: block.caption }} />
            </VStack>
          );
          case "file": return <OpenRow key={block.id} isSpaced={isSpaced} Icon={FileText} title={block.name ?? "Document"} detail={[block.name?.split(".").pop()?.toUpperCase(), fileSize(block.sizeBytes)].filter(Boolean).join(", ")} note={block.caption} objectId={block.objectId} />;
          case "link": return <OpenRow key={block.id} isSpaced={isSpaced} Icon={Link2} title={block.title ?? hostOf(block.url)} detail={block.url} note={block.note} href={block.url} />;
        }
      })}
      <ImageLightbox images={images.map(asGalleryFile)} active={active} onActive={setActive} />
    </VStack>
  );
}

function projectDates(proof: ShowcaseProof): string | null {
  if (proof.durationText?.trim()) return proof.durationText;
  if (!proof.timelineStart) return null;
  const month = (date: string) => new Date(date).toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return month(proof.timelineStart) + (proof.timelineEnd ? " to " + month(proof.timelineEnd) : "");
}

/** Only what the builder filled in. "Other" is what an unanswered type is stored as, so it says nothing. */
function factsOf(proof: ShowcaseProof): [string, string][] {
  const rows: [string, Maybe][] = [
    ["Role", proof.roleTitle],
    ["Type", proof.proofType === "OTHER" ? null : proofTypeLabel(proof.proofType)],
    ["Made for", [proof.clientName, proof.clientType].filter(value => value?.trim()).join(", ")],
    ["Time", projectDates(proof)],
    ["Published", proof.publishedAt ? new Date(proof.publishedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null],
    ["Views", proof.metrics ? proof.metrics.views.toLocaleString() : null],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]?.trim()));
}

/** The story older proofs hold in separate fields. Newer ones tell it in the blocks. */
function storyOf(proof: ShowcaseProof): [string, string][] {
  const results = proof.keyOutcomes?.trim() || proof.outcome;
  const rows: [string, Maybe][] = [
    ["Overview", proof.description], ["The challenge", proof.challenge], ["Approach", proof.approach], ["Contribution", proof.contribution],
    ["Solution", proof.solution], ["Methods", proof.methods], ["Results", results],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]?.trim()));
}

/** Copies an address (this page's, unless told otherwise) and says so. */
export function ShareButton({ href }: { href?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try { await navigator.clipboard.writeText(href ?? window.location.href); setState("copied"); } catch { setState("failed"); }
    window.setTimeout(() => setState("idle"), 2500);
  }
  return <Button size="lg" label="Share" icon={<Link2 size={16} />} onClick={() => void copy()}><span role="status">{state === "copied" ? "Link copied" : state === "failed" ? "Could not copy" : "Share"}</span></Button>;
}

export function ProofShowcase({ proof, blocks: given, owner, actions, back, notice, status, report, more }: {
  proof: ShowcaseProof; owner: ShowcaseOwner;
  /** Blocks to show instead of the saved ones: the editor's preview of work in progress. */
  blocks?: ShowBlock[];
  actions?: React.ReactNode; back?: { href: string; label: string };
  notice?: React.ReactNode; status?: React.ReactNode; report?: React.ReactNode; more?: React.ReactNode;
}) {
  const blocks = useMemo(() => given ?? composeBlocks({ contentBlocks: proof.contentBlocks, files: proof.files }), [given, proof.contentBlocks, proof.files]);
  const facts = factsOf(proof), story = storyOf(proof), skills = proof.skills ?? [], tools = proof.tools ?? [];
  return (
    <VStack as="article" gap={4} className="proof-showcase @container w-full">
      {back && <Link href={back.href} color="secondary" weight="medium" className="self-start"><HStack as="span" gap={2} align="center" className="min-h-11"><ArrowLeft size={18} aria-hidden="true" />{back.label}</HStack></Link>}
      {notice}
      {/* One column: title, person, work, facts. Two columns: title and work, with person and facts staying in view beside them. */}
      <VStack className="flex flex-col gap-8 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_18.5rem] @3xl:items-start @3xl:gap-12">
        <VStack className="contents @3xl:flex @3xl:min-w-0 @3xl:flex-col @3xl:gap-8">
          <VStack as="header" gap={2} className="order-1 min-w-0">
            <HStack gap={2} align="center" wrap="wrap">{proof.skillCategory && <Text weight="semibold" color="accent">{proof.skillCategory.name}</Text>}{status}</HStack>
            <Heading level={1} type="display-1" weight="bold" textWrap="balance" wordBreak="break-word" className="proof-title">{proof.title || "Untitled proof"}</Heading>
            {proof.summary && <Text as="p" size="lg" weight="normal" color="secondary" wordBreak="break-word" className="max-w-prose">{proof.summary}</Text>}
          </VStack>
          <VStack gap={8} className="order-3 min-w-0">
            <ProofBlocks blocks={blocks} />
            {story.map(([title, text]) => (
              <VStack as="section" key={title} gap={2} className="max-w-prose">
                <Heading level={2} weight="semibold">{title}</Heading>
                <Text as="p" size="lg" weight="normal" wordBreak="break-word" className="whitespace-pre-wrap leading-relaxed">{text}</Text>
              </VStack>
            ))}
          </VStack>
        </VStack>
        <VStack as="aside" aria-label="About this proof" className="contents @3xl:sticky @3xl:top-24 @3xl:flex @3xl:flex-col @3xl:gap-6">
          <VStack gap={4} className="order-2">
            <HStack gap={3} align="center">
              <Avatar src={owner.avatarUrl ?? undefined} name={owner.name} size={60} tooltip={false} />
              <VStack className="min-w-0">
                {owner.href ? <Link href={owner.href} color="primary" weight="semibold" size="lg">{owner.name}</Link> : <Text weight="semibold" size="lg">{owner.name}</Text>}
                {owner.username && <Text color="secondary" wordBreak="break-all">@{owner.username}</Text>}
              </VStack>
            </HStack>
            {owner.headline && <Text as="p" color="secondary">{owner.headline}</Text>}
            {/* The first action is the main one: it takes the full row. */}
            {actions && <HStack gap={2} wrap="wrap" className="[&>*]:grow [&>*:first-child]:basis-full pointer-coarse:[&>*]:min-h-11">{actions}</HStack>}
          </VStack>
          <VStack gap={5} className="order-4">
            {facts.length > 0 && (
              <VStack as="dl" className="m-0 border-t border-border">
                {facts.map(([label, value]) => (
                  <HStack key={label} gap={4} justify="between" className="border-b border-border py-2.5">
                    <dt><Text color="secondary">{label}</Text></dt>
                    <dd className="m-0 min-w-0 text-end"><Text weight="medium" wordBreak="break-word">{value}</Text></dd>
                  </HStack>
                ))}
              </VStack>
            )}
            {skills.length > 0 && <VStack gap={2}><Heading level={3} accessibilityLevel={2} weight="semibold">Skills</Heading><HStack gap={2} wrap="wrap">{skills.map(skill => <Token key={skill.id} label={skill.name} color="blue" />)}</HStack></VStack>}
            {tools.length > 0 && <VStack gap={2}><Heading level={3} accessibilityLevel={2} weight="semibold">Tools</Heading><Text as="p" wordBreak="break-word">{tools.join(", ")}</Text></VStack>}
            {report}
          </VStack>
        </VStack>
      </VStack>
      {more && <VStack as="section" gap={5} className="mt-8 border-t border-border pt-8">{more}</VStack>}
    </VStack>
  );
}
