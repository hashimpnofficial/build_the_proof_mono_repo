/* eslint-disable @next/next/no-img-element -- the other work's pictures are signed API URLs. */
"use client";
/**
 * The page a finished proof is shown on, laid out like a Behance project: a small header, the work,
 * a rail of round actions beside it, a black band where the work ends, the owner's other work, and
 * the facts in cards. Copies live in proof-builder, public and company; keep them identical
 * (proof-builder/tests/showcase-copies.test.cjs). Each app passes in its own actions, and wraps the
 * page in its ThemeRoot. Layout follows the container, not the window, so the editor can preview
 * the phone layout inside a narrow box.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Bookmark, Check, Ellipsis, Eye, FileText, Link2, LoaderCircle, Mail, Plus, Share, type LucideIcon } from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { freshFileUrl, ImageLightbox, MediaImage, type GalleryFile } from "@/components/media-gallery";
import { VideoBlockView } from "@/components/proof-video";
import { composeBlocks, documentDetail, documentPages, gridWidths, hasGap, hasWork, proofTypeLabel, shownSite, type GridItem, type ProofFileLike, type ShowBlock, type Website } from "@/lib/proof-blocks";

type Maybe = string | null | undefined;
export type ShowcaseProof = {
  title: string; summary?: Maybe; description?: Maybe; contentBlocks?: unknown; files?: ProofFileLike[] | null;
  skillCategory?: { name: string } | null; skills?: { id: string; name: string }[]; tools?: string[] | null;
  roleTitle?: Maybe; proofType?: Maybe; clientType?: Maybe; clientName?: Maybe; durationText?: Maybe;
  timelineStart?: Maybe; timelineEnd?: Maybe; publishedAt?: Maybe; metrics?: { views: number; bookmarks?: number } | null;
  challenge?: Maybe; approach?: Maybe; contribution?: Maybe; solution?: Maybe; methods?: Maybe; outcome?: Maybe; keyOutcomes?: Maybe;
};
export type ShowcaseOwner = { name: string; username?: Maybe; avatarUrl?: Maybe; headline?: Maybe; href?: string | null };

const asGalleryFile = (item: GridItem): GalleryFile => ({ objectId: item.objectId, page: item.page, url: item.src ?? null, mimeType: item.mimeType, label: item.caption, filename: item.name });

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
    <button type="button" data-image={tile?.key} data-page={item.page} aria-label={item.page ? `Open ${item.caption}` : `Open image ${number}${item.caption ? `: ${item.caption}` : ""}`} onClick={() => onOpen(number - 1)} style={{ ...tile?.style, aspectRatio: tile?.ratio ?? item.ratio }}
      className={`block cursor-zoom-in overflow-hidden ${tile ? GRID_TILE : "w-full"} ${isSpaced ? "rounded-xl focus-visible:outline-offset-2" : "focus-visible:-outline-offset-3! focus-visible:outline-accent!"} ${item.page ? `border-solid border-border ${isSpaced ? "border" : "border-0 border-b"}` : "border-0"} bg-muted p-0 focus-visible:outline-3 focus-visible:outline-accent [&_img]:block [&_img]:w-full ${tile || item.ratio ? "[&_img]:h-full [&_img]:object-cover" : ""}`}>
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

/** How many pages of a document show before the reader asks for the rest. */
const FIRST_PAGES = 5;
/** A document that can be read in the page: what it is, a way to open the file, then its pages. */
function DocumentBlock({ block, pages, numberOf, onOpen, isSpaced }: { block: Extract<ShowBlock, { type: "file" }>; pages: GridItem[]; numberOf: (item: GridItem) => number; onOpen: (index: number) => void; isSpaced: boolean }) {
  const [isAll, setAll] = useState(false), ref = useRef<HTMLElement>(null);
  const title = block.name ?? "Document", count = block.preview?.pageCount ?? pages.length, shown = isAll ? pages : pages.slice(0, FIRST_PAGES), hasMore = shown.length < pages.length;
  function showAll() {
    setAll(true);
    // The button goes away, so the keyboard continues at the first new page.
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-page="${FIRST_PAGES + 1}"]`)?.focus({ preventScroll: true }));
  }
  return (
    <VStack ref={ref} as="section" aria-label={title} gap={isSpaced ? 3 : 0}>
      <OpenRow isSpaced={isSpaced} Icon={FileText} title={title} detail={documentDetail(block)} note={block.caption} objectId={block.objectId} />
      {shown.map(page => <Picture key={page.page} item={page} number={numberOf(page)} isSpaced={isSpaced} onOpen={onOpen} />)}
      {hasMore && <HStack justify="center" className="px-5 py-6 pointer-coarse:[&_.astryx-button]:min-h-11"><Button size="lg" label={count > pages.length ? `Show the first ${pages.length} pages` : `Show all ${count} pages`} onClick={showAll} /></HStack>}
      {!hasMore && count > pages.length && <Text as="p" size="sm" color="secondary" className="px-5 py-6 text-center">These are the first {pages.length} of {count} pages. Open the file to read the rest.</Text>}
    </VStack>
  );
}

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** The top bar of a website's frame: whose page this is, and a way to it. The address always shows, so nobody mistakes the site for ours. */
function SiteBar({ url, name, children }: { url: string; name: string; children?: React.ReactNode }) {
  return (
    <HStack gap={3} align="center" className="min-h-14 border-b border-border bg-surface px-4 py-1.5 pointer-coarse:[&_.astryx-button]:min-h-11">
      <span aria-hidden="true" className="hidden shrink-0 gap-1.5 @md:flex">{["bg-[#ff5f57]", "bg-[#febc2e]", "bg-[#28c840]"].map(color => <i key={color} className={`size-2.5 rounded-full ${color}`} />)}</span>
      <Text size="sm" weight="medium" maxLines={1} className="min-w-0 flex-1" wordBreak="break-all">{hostOf(url)}</Text>
      {children}
      <Button size="lg" label={`Open ${name} in a new tab`} href={url} target="_blank" rel="noreferrer" endContent={<ArrowUpRight size={16} /> as never}>Open website</Button>
    </HStack>
  );
}

/**
 * A linked website, shown in the page: the site itself when it allows that, otherwise a picture of it.
 * The live site answers only after a click, so scrolling down the proof never gets caught inside it.
 */
function WebsiteBlock({ block, site, isSpaced }: { block: Extract<ShowBlock, { type: "link" }>; site: Website; isSpaced: boolean }) {
  const [isOn, setOn] = useState(false), [isLoaded, setLoaded] = useState(false), [isWhole, setWhole] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const name = block.title ?? site.title ?? hostOf(block.url), { picture } = site, isLive = site.canEmbed;
  const isLong = !isLive && picture && picture.height > picture.width;
  return (
    <VStack as="section" aria-label={`Website: ${name}`} gap={0}>
      <VStack gap={0} data-website={isLive ? "live" : "picture"} className={`overflow-hidden ${isSpaced ? "rounded-xl border border-border" : "border-b border-border"}`}>
        <SiteBar url={block.url} name={name}>{isOn && <Button size="lg" variant="ghost" label="Stop exploring" onClick={() => setOn(false)} />}</SiteBar>
        <div className={`relative overflow-hidden bg-muted ${isLive ? "h-[80vh] max-h-[800px] min-h-96" : isLong && !isWhole ? "max-h-[80vh]" : ""}`}>
          {picture && !(isLive && isLoaded) && <img src={picture.url} width={picture.width} height={picture.height} loading="lazy" alt={isLive ? "" : `Picture of ${name}`} className="block h-auto w-full" />}
          {isLive && <>
            {/* It may run and keep its own data, but not download files or move this page elsewhere. The server never marks our own sites as canEmbed. */}
            <iframe ref={frame} src={block.url} title={name} loading="lazy" inert={!isOn} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              onLoad={() => setLoaded(true)} className={`absolute inset-0 size-full border-0 bg-white ${isLoaded ? "" : "opacity-0"}`} />
            {!isOn && <button type="button" onClick={() => { setOn(true); requestAnimationFrame(() => frame.current?.focus({ preventScroll: true })); }} className="group absolute inset-0 flex cursor-pointer items-end justify-center border-0 bg-transparent p-6 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-accent">
              <span className="inline-flex min-h-11 items-center rounded-full bg-[#0b0b45] px-5 text-sm font-semibold text-white shadow-lg transition-transform duration-150 group-hover:scale-105">Explore this website</span>
            </button>}
          </>}
          {isLong && !isWhole && <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/40 to-transparent p-6"><Button size="lg" label="Show the whole page" onClick={() => setWhole(true)} /></div>}
        </div>
      </VStack>
      {(block.title || block.note) && <VStack gap={0.5} className={isSpaced ? "pt-2" : "px-5 pb-5 pt-3"}>{block.title && <Text weight="semibold" wordBreak="break-word">{block.title}</Text>}{block.note && <Text as="p" size="sm" color="secondary" wordBreak="break-word">{block.note}</Text>}</VStack>}
    </VStack>
  );
}

/** The work itself, in order. Every image on the page shares one full-screen viewer. */
export function ProofBlocks({ blocks }: { blocks: ShowBlock[] }) {
  const [active, setActive] = useState<number | null>(null);
  const shown = blocks.filter(hasWork);
  const pagesOf = new Map(shown.flatMap(block => (block.type === "file" ? [[block.id, documentPages(block)] as const] : [])));
  const images = shown.flatMap(block => (block.type === "image" ? [block as GridItem] : block.type === "grid" ? block.items : pagesOf.get(block.id) ?? []));
  const numberOf = (item: GridItem) => images.indexOf(item) + 1;
  const isSpaced = hasGap(shown);
  if (!shown.length) return null;
  return (
    <VStack gap={isSpaced ? 3 : 0} data-spacing={isSpaced ? "spaced" : "touching"} className="proof-blocks @container min-w-0">
      {shown.map(block => {
        switch (block.type) {
          // Words keep a little room of their own, so they never press against a picture.
          case "heading": return <Heading key={block.id} level={2} weight="semibold" wordBreak="break-word" className="mx-auto w-full max-w-prose px-5 pb-1 pt-8">{block.value}</Heading>;
          case "text": return (
            <VStack key={block.id} gap={2} className="mx-auto w-full max-w-prose px-5 py-10 @4xl:py-16">
              {block.heading && <Heading level={2} weight="semibold" wordBreak="break-word">{block.heading}</Heading>}
              {block.value.trim() && <Text as="p" size="lg" weight="normal" wordBreak="break-word" className="whitespace-pre-wrap leading-relaxed">{block.value}</Text>}
            </VStack>
          );
          case "image": return (
            <VStack key={block.id} as="figure" gap={0} className="m-0">
              <Picture item={block} isSpaced={isSpaced} number={numberOf(block as GridItem)} onOpen={setActive} />
              {block.caption && <figcaption className={isSpaced ? "pt-2" : "px-1 pb-4 pt-2"}><Text size="sm" color="secondary">{block.caption}</Text></figcaption>}
            </VStack>
          );
          case "grid": return <PictureGrid key={block.id} items={block.items} numberOf={numberOf} onOpen={setActive} isSpaced={isSpaced} />;
          case "video": return (
            <VStack key={block.id} gap={0} className={`[&_figcaption]:pb-4 [&_figure]:m-0! ${isSpaced ? "" : "[&_.media-embed]:rounded-none! [&_.media-video]:rounded-none!"}`}>
              <VideoBlockView block={{ type: "video", objectId: block.objectId, url: block.objectId ? block.src : block.url, caption: block.caption, ratio: block.ratio }} />
            </VStack>
          );
          case "file": {
            const pages = pagesOf.get(block.id)!;
            return pages.length
              ? <DocumentBlock key={block.id} block={block} pages={pages} numberOf={numberOf} onOpen={setActive} isSpaced={isSpaced} />
              : <OpenRow key={block.id} isSpaced={isSpaced} Icon={FileText} title={block.name ?? "Document"} detail={documentDetail(block)} note={block.caption} objectId={block.objectId} />;
          }
          case "link": {
            const site = shownSite(block);
            if (site) return <WebsiteBlock key={block.id} block={block} site={site} isSpaced={isSpaced} />;
            return <OpenRow key={block.id} isSpaced={isSpaced} Icon={Link2} title={block.title ?? hostOf(block.url)} detail={block.url} note={block.note} href={block.url} />;
          }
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

/** One button on the side rail, or in the row that replaces it on a narrow page. */
export type ShowcaseAction = {
  key: string; label: string; icon: LucideIcon;
  /** The accessible name, when it should say more than the label under the circle. */
  name?: string;
  href?: string; external?: boolean; onPress?: () => void;
  /** The main action: a blue circle, repeated as the big button where the work ends. */
  primary?: boolean;
  /** Name of that big button, so it does not repeat the rail button's name. */
  endName?: string;
  pressed?: boolean; busy?: boolean; disabled?: boolean;
};
/** Following the owner: a toggle where the viewer is signed in, a link to sign in where not. */
export type ShowcaseFollow = { followed: boolean; followers?: number; busy?: boolean; onPress?: () => void; href?: string };
/** Messaging the owner. With options, Message opens a menu of ways to do it (as a builder, as a company). */
export type ShowcaseMessage = { busy?: boolean; onPress?: () => void; href?: string; options?: { label: string; href: string }[] };
export type MoreWork = { key: string; title: string; href: string; imageUrl?: string | null };

/** Behance's blue, which is also the brand blue. */
const BLUE = "bg-[#0062ff] text-white";
const LABEL = "max-w-16 @4xl:max-w-[76px] text-center text-[length:var(--text-meta)] font-bold leading-tight text-secondary";
const CIRCLE = "grid size-12 shrink-0 place-items-center rounded-full border transition-transform duration-150 group-hover:scale-105";
const TAP = "group flex w-16 @4xl:w-[76px] flex-col items-center gap-2 border-0 bg-transparent p-0 text-inherit no-underline focus-visible:rounded-lg focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";
const OVERLINE = "text-[length:var(--text-meta)] font-bold uppercase tracking-[0.04em] text-secondary";
const CARD = "flex flex-col gap-3 rounded-[3px] border border-border bg-surface p-5 @4xl:p-[30px]";

function Tap({ href, external, name, pressed, busy, disabled, onPress, children }: { href?: string; external?: boolean; name?: string; pressed?: boolean; busy?: boolean; disabled?: boolean; onPress?: () => void; children: React.ReactNode }) {
  if (href) return <a href={href} aria-label={name} className={TAP} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{children}</a>;
  return <button type="button" aria-label={name} aria-pressed={pressed} aria-busy={busy || undefined} disabled={disabled || busy} onClick={onPress} className={`${TAP} cursor-pointer`}>{children}</button>;
}

function RoundAction({ action }: { action: ShowcaseAction }) {
  const { icon: Icon, primary, busy } = action;
  return (
    <Tap href={action.href} external={action.external} name={action.name} pressed={action.pressed} busy={busy} disabled={action.disabled} onPress={action.onPress}>
      <span aria-hidden="true" className={`${CIRCLE} ${primary ? `border-transparent ${BLUE}` : "border-border bg-surface text-primary"}`}>
        {busy ? <LoaderCircle size={18} className="animate-spin" /> : <Icon size={18} fill={primary && action.pressed ? "currentColor" : "none"} />}
      </span>
      <span className={LABEL}>{action.label}</span>
    </Tap>
  );
}

/** Copies an address (this page's, unless told otherwise) and says so. */
function ShareAction({ href }: { href?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try { await navigator.clipboard.writeText(href ?? window.location.href); setState("copied"); } catch { setState("failed"); }
    window.setTimeout(() => setState("idle"), 2500);
  }
  return (
    <Tap name="Share" onPress={() => void copy()}>
      <span aria-hidden="true" className={`${CIRCLE} border-border bg-surface text-primary`}><Share size={18} /></span>
      <span role="status" className={LABEL}>{state === "copied" ? "Link copied" : state === "failed" ? "Could not copy" : "Share"}</span>
    </Tap>
  );
}

function FollowAction({ owner, follow }: { owner: ShowcaseOwner; follow: ShowcaseFollow }) {
  const { followed } = follow;
  return (
    <Tap href={follow.href} name={`${followed ? "Following" : "Follow"} ${owner.name}`} pressed={follow.href ? undefined : followed} busy={follow.busy} onPress={follow.onPress}>
      <span aria-hidden="true" className="relative grid size-12 transition-transform duration-150 group-hover:scale-105">
        <Avatar src={owner.avatarUrl ?? undefined} name={owner.name} alt="" size={48} tooltip={false} />
        <span className={`absolute -bottom-0.5 -right-1 grid size-5 place-items-center rounded-full border-2 border-body ${BLUE}`}>
          {followed ? <Check size={11} strokeWidth={3.5} /> : <Plus size={11} strokeWidth={3.5} />}
        </span>
      </span>
      <span className={LABEL}>{followed ? "Following" : "Follow"}</span>
    </Tap>
  );
}

function ProfileAction({ owner }: { owner: ShowcaseOwner }) {
  return (
    <Tap href={owner.href ?? undefined} name={`${owner.name}'s profile`}>
      <span aria-hidden="true" className="grid size-12 transition-transform duration-150 group-hover:scale-105"><Avatar src={owner.avatarUrl ?? undefined} name={owner.name} alt="" size={48} tooltip={false} /></span>
      <span className={LABEL}>Profile</span>
    </Tap>
  );
}

function MessageMenu({ options }: { options: NonNullable<ShowcaseMessage["options"]> }) {
  return (
    <DropdownMenu alignment="end" items={options.map(option => ({ label: option.label, href: option.href }))}
      renderTrigger={props => (
        <button type="button" {...props} aria-label="Message" className={`${TAP} cursor-pointer`}>
          <span aria-hidden="true" className={`${CIRCLE} border-border bg-surface text-primary`}><Mail size={18} /></span>
          <span className={LABEL}>Message</span>
        </button>
      )} />
  );
}

function MoreActions({ items }: { items: ShowcaseAction[] }) {
  return (
    <DropdownMenu alignment="end" items={items.map(item => ({ label: item.name ?? item.label, isDisabled: item.disabled || item.busy, ...(item.href ? { href: item.href } : { onClick: item.onPress }) }))}
      renderTrigger={props => (
        <button type="button" {...props} aria-label="More actions" className={`${TAP} cursor-pointer`}>
          <span aria-hidden="true" className={`${CIRCLE} border-border bg-surface text-primary`}><Ellipsis size={18} /></span>
          <span className={LABEL}>More</span>
        </button>
      )} />
  );
}

/** A pill that follows the owner, or opens their profile where following is not offered. */
function FollowPill({ owner, follow }: { owner: ShowcaseOwner; follow?: ShowcaseFollow }) {
  const pill = `inline-flex min-h-8 items-center rounded-full px-4 text-xs font-semibold no-underline ${BLUE} focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11`;
  if (follow?.href) return <a href={follow.href} className={pill}>Follow</a>;
  if (follow) return <button type="button" aria-pressed={follow.followed} disabled={follow.busy} onClick={follow.onPress} className={`${pill} cursor-pointer border-0`}>{follow.followed ? "Following" : "Follow"}</button>;
  return owner.href ? <a href={owner.href} className={pill}>View profile</a> : null;
}

const longDate = (date: string) => new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export function ProofShowcase({ proof, blocks: given, owner, back, notice, status, report, actions = [], overflow = [], share, follow, message, moreWork = [] }: {
  proof: ShowcaseProof; owner: ShowcaseOwner;
  /** Blocks to show instead of the saved ones: the editor's preview of work in progress. */
  blocks?: ShowBlock[];
  back?: { href: string; label: string };
  notice?: React.ReactNode; status?: React.ReactNode; report?: React.ReactNode;
  /** The page's own actions, in rail order. Follow and Message come first, Share and More last. */
  actions?: ShowcaseAction[]; overflow?: ShowcaseAction[];
  /** Adds Share. A string is the address to copy; true copies this page's. */
  share?: string | true;
  follow?: ShowcaseFollow; message?: ShowcaseMessage;
  /** The owner's other proofs, for the dark band under the work. */
  moreWork?: MoreWork[];
}) {
  const blocks = useMemo(() => given ?? composeBlocks({ contentBlocks: proof.contentBlocks, files: proof.files }), [given, proof.contentBlocks, proof.files]);
  const facts = factsOf(proof), story = storyOf(proof), skills = proof.skills ?? [], tools = proof.tools ?? [];
  const title = proof.title || "Untitled proof", main = actions.find(action => action.primary);
  const views = proof.metrics?.views, saves = proof.metrics?.bookmarks, followers = follow?.followers;
  const stats = [
    views != null && { key: "views", Icon: Eye, text: `${views.toLocaleString()} ${views === 1 ? "view" : "views"}` },
    saves != null && { key: "saves", Icon: Bookmark, text: `${saves.toLocaleString()} ${saves === 1 ? "save" : "saves"}` },
  ].filter(Boolean) as { key: string; Icon: LucideIcon; text: string }[];
  const published = proof.publishedAt ? longDate(proof.publishedAt) : null;
  const rail = [
    follow ? <FollowAction key="follow" owner={owner} follow={follow} /> : owner.href ? <ProfileAction key="profile" owner={owner} /> : null,
    message?.options?.length ? <MessageMenu key="message" options={message.options} />
      : message ? <RoundAction key="message" action={{ key: "message", label: "Message", icon: Mail, href: message.href, onPress: message.onPress, busy: message.busy }} /> : null,
    ...actions.map(action => <RoundAction key={action.key} action={action} />),
    share ? <ShareAction key="share" href={share === true ? undefined : share} /> : null,
    overflow.length ? <MoreActions key="more" items={overflow} /> : null,
  ].filter(Boolean);
  const hasAbout = Boolean(proof.summary?.trim()) || story.length > 0;

  return (
    <VStack as="article" gap={0} className="proof-showcase @container w-full">
      <HStack gap={6} justify="center" align="start" className="w-full">
        <VStack gap={0} className="min-w-0 max-w-[1232px] flex-1">
          {back && <Link href={back.href} color="secondary" weight="medium" size="sm" className="self-start"><HStack as="span" gap={1.5} align="center" className="min-h-9 pointer-coarse:min-h-11"><ArrowLeft size={14} aria-hidden="true" />{back.label}</HStack></Link>}
          {notice}
          {/* Behance's header: a small avatar, the title, and the owner under it. */}
          <HStack as="header" gap={3} align="center" className="py-3 @4xl:pb-5">
            <Avatar src={owner.avatarUrl ?? undefined} name={owner.name} alt="" size={40} tooltip={false} />
            <VStack gap={0.5} className="min-w-0 flex-1">
              <HStack gap={2} align="center" wrap="wrap">
                <Heading level={1} weight="bold" wordBreak="break-word" className="proof-title m-0 text-base! leading-tight!">{title}</Heading>
                {status}
              </HStack>
              <Text size="sm" wordBreak="break-word">
                {owner.href ? <Link href={owner.href} color="primary" weight="medium" size="sm">{owner.name}</Link> : owner.name}
                {owner.username && <Text as="span" size="sm" color="secondary"> · @{owner.username}</Text>}
              </Text>
            </VStack>
          </HStack>
          {rail.length > 0 && <nav aria-label="Proof actions" className="flex flex-wrap gap-x-1 gap-y-4 pb-5 [&>*]:w-[min(4rem,calc((100%-1.25rem)/6))] @4xl:hidden">{rail}</nav>}

          <VStack gap={0} className="min-w-0 bg-surface">
            <ProofBlocks blocks={blocks} />

            {/* Where the work ends: the main action, the title again and the numbers. */}
            <VStack gap={3} align="center" className="bg-black px-6 pb-10 pt-12 text-center text-white">
              {main && (
                <Tap href={main.href} external={main.external} name={main.endName ?? main.name ?? main.label} pressed={main.pressed} busy={main.busy} disabled={main.disabled} onPress={main.onPress}>
                  <span aria-hidden="true" className={`grid size-16 place-items-center rounded-full transition-transform duration-150 group-hover:scale-105 @4xl:size-[75px] ${BLUE}`}>
                    {main.busy ? <LoaderCircle size={28} className="animate-spin" /> : <main.icon size={28} fill={main.pressed ? "currentColor" : "none"} />}
                  </span>
                </Tap>
              )}
              <p className="m-0 text-xl font-bold leading-tight text-white! @4xl:text-2xl">{title}</p>
              {stats.length > 0 && <HStack gap={4} justify="center" wrap="wrap" className="text-sm text-[#b5b5b5]!">{stats.map(({ key, Icon, text }) => <HStack key={key} as="span" gap={1.5} align="center"><Icon size={15} aria-hidden="true" />{text}</HStack>)}</HStack>}
              {(published || proof.skillCategory) && <p className="m-0 text-[length:var(--text-body)] text-[#a3a3a3]!">{[published && "Published: " + published, proof.skillCategory?.name].filter(Boolean).join(" · ")}</p>}
            </VStack>

            {moreWork.length > 0 && (
              <VStack as="section" aria-labelledby="more-by" gap={5} className="bg-[#191919] px-4 pb-12 pt-8 text-white @4xl:px-[50px] @4xl:pt-10">
                <HStack gap={3} align="center">
                  <span className="shrink-0 rounded-full bg-surface"><Avatar src={owner.avatarUrl ?? undefined} name={owner.name} alt="" size={48} tooltip={false} /></span>
                  <VStack gap={1.5} align="start" className="min-w-0">
                    <h2 id="more-by" className="m-0 text-base! font-bold leading-tight text-white!">More by {owner.name}</h2>
                    <FollowPill owner={owner} follow={follow} />
                  </VStack>
                </HStack>
                {/* Two to a row on a narrow page, three on a wide one; the fourth only fills the second narrow row. */}
                <div className="[display:grid] grid-cols-2 gap-x-3 gap-y-4 @4xl:grid-cols-3 @4xl:gap-3.5">
                  {moreWork.slice(0, 4).map(item => (
                    <a key={item.key} href={item.href} className="group flex @4xl:nth-4:hidden min-w-0 flex-col gap-2 text-white no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent">
                      <span className="block aspect-[4/3] overflow-hidden bg-[#2b2b2b]">
                        {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" className="block size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <span className="grid size-full place-items-center text-[#8a8a8a]"><FileText size={30} aria-hidden="true" /></span>}
                      </span>
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-white!">{item.title}</span>
                    </a>
                  ))}
                </div>
              </VStack>
            )}

            {/* Behance's comments column holds the summary and the older story here; the facts sit beside it. */}
            <div className="flex flex-col gap-5 px-4 pb-10 pt-8 @4xl:flex-row @4xl:items-start @4xl:justify-end @4xl:px-[8%] @4xl:pt-16">
              {hasAbout && (
                <VStack as="section" aria-label="About" className={`order-2 min-w-0 @4xl:order-1 @4xl:flex-1 ${CARD} gap-5!`}>
                  <span className={OVERLINE}>About</span>
                  {proof.summary?.trim() && <Text as="p" size="lg" weight="normal" wordBreak="break-word" className="m-0 leading-relaxed">{proof.summary}</Text>}
                  {story.map(([heading, text]) => (
                    <VStack key={heading} gap={1.5}>
                      <Heading level={2} weight="semibold" className="text-lg! leading-snug!">{heading}</Heading>
                      <Text as="p" color="secondary" wordBreak="break-word" className="m-0 whitespace-pre-wrap leading-relaxed">{text}</Text>
                    </VStack>
                  ))}
                </VStack>
              )}
              <VStack as="aside" aria-label="About this proof" gap={5} className="order-1 min-w-0 @4xl:order-2 @4xl:w-[385px] @4xl:shrink-0">
                <VStack className={CARD}>
                  <span className={OVERLINE}>Builder</span>
                  <HStack gap={3} align="center">
                    <Avatar src={owner.avatarUrl ?? undefined} name={owner.name} alt="" size={40} tooltip={false} />
                    <VStack gap={0} className="min-w-0 flex-1">
                      <Text weight="semibold" size="lg" wordBreak="break-word">{owner.href ? <Link href={owner.href} color="primary" weight="semibold" size="lg">{owner.name}</Link> : owner.name}</Text>
                      {owner.headline && <Text size="sm" color="secondary" wordBreak="break-word">{owner.headline}</Text>}
                      {followers != null && <Text size="sm" color="secondary">{followers.toLocaleString()} {followers === 1 ? "follower" : "followers"}</Text>}
                    </VStack>
                    <FollowPill owner={owner} follow={follow} />
                  </HStack>
                </VStack>
                <VStack className={CARD}>
                  <Text weight="bold" wordBreak="break-word">{title}</Text>
                  {facts.length > 0 && (
                    <dl className="m-0 [display:grid] grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                      {facts.map(([label, value]) => <Fragment key={label}><dt className="text-secondary">{label}</dt><dd className="m-0 min-w-0 break-words">{value}</dd></Fragment>)}
                    </dl>
                  )}
                  {(stats.length > 0 || published) && <Text as="p" size="sm" color="secondary" className="m-0">{[...stats.map(stat => stat.text), published && "Published " + published].filter(Boolean).join(" · ")}</Text>}
                  {proof.skillCategory && <Text as="p" size="sm" color="secondary" className="m-0">Category: {proof.skillCategory.name}</Text>}
                </VStack>
                {(tools.length > 0 || skills.length > 0) && (
                  <VStack className={CARD}>
                    {tools.length > 0 && <><Heading level={3} accessibilityLevel={2} className={`${OVERLINE} m-0`}>Tools</Heading>
                      <HStack gap={2} wrap="wrap">{tools.map(tool => <span key={tool} className="rounded bg-[#191919] px-4 py-2.5 text-sm font-semibold text-white">{tool}</span>)}</HStack></>}
                    {skills.length > 0 && <><Heading level={3} accessibilityLevel={2} className={`${OVERLINE} m-0 ${tools.length ? "pt-2" : ""}`}>Skills</Heading>
                      <HStack gap={2} wrap="wrap">{skills.map(skill => <span key={skill.id} className="rounded-full border border-border-emphasized px-3.5 py-1.5 text-[length:var(--text-pill)]">{skill.name}</span>)}</HStack></>}
                  </VStack>
                )}
                {report && <HStack justify="end" className="text-xs">{report}</HStack>}
              </VStack>
            </div>
          </VStack>
        </VStack>
        {/* The side rail: it stays in view while the work scrolls past. */}
        {rail.length > 0 && <nav aria-label="Proof actions" className="sticky top-6 hidden w-[76px] shrink-0 flex-col items-center gap-5 pt-[60px] @4xl:flex">{rail}</nav>}
      </HStack>
    </VStack>
  );
}
