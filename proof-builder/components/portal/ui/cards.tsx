/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
import type { ReactNode } from "react";
import NextLink from "next/link";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";

export type Fact = { icon: ReactNode; label: string };

/** Skill and topic chips. */
export function Chips({ items, max = 4 }: { items: string[]; max?: number }) {
  if (!items.length) return null;
  return <HStack gap={1.5} wrap="wrap">{items.slice(0, max).map(item => <Token key={item} label={item} color="blue" />)}</HStack>;
}

/** A row of small icon-and-text facts: place, deadline, openings and so on. */
export function Facts({ items }: { items: Fact[] }) {
  return <HStack gap={5} wrap="wrap" className="gap-y-1">{items.map(f => <HStack key={f.label} gap={1.5} align="center" className="text-primary">{f.icon}<Text color="secondary" size="sm">{f.label}</Text></HStack>)}</HStack>;
}

/** Square picture slot. A logo sits inside it; a cover fills it. */
export function Media({ src, fallback, fit = "contain", size = "lg" }: { src: string | null | undefined; fallback: ReactNode; fit?: "contain" | "cover"; size?: "sm" | "lg" }) {
  return (
    <HStack aria-hidden="true" align="center" justify="center" className={`shrink-0 overflow-hidden rounded-md bg-muted text-secondary ${size === "sm" ? "size-16" : fit === "cover" ? "h-36 w-full sm:w-44" : "h-24 w-full sm:size-36"}`}>
      {src ? <img src={src} alt="" loading="lazy" className={fit === "cover" ? "size-full object-cover" : "max-h-[62%] max-w-[62%] object-contain"} /> : fallback}
    </HStack>
  );
}

/** A full-width record: picture, what it is, its facts, and one action on the right. */
export function RecordCard({ media, badges, title, href, by, text, chips = [], facts = [], aside, action }: {
  media: ReactNode; badges?: ReactNode; title: string; href: string; by: string; text?: string | null; chips?: string[]; facts?: Fact[]; aside?: ReactNode; action: ReactNode;
}) {
  return (
    <Card padding={2} data-testid="record-card" className="transition-shadow hover:shadow-low">
      <HStack gap={4} className="flex-col sm:flex-row">
        {media}
        <VStack gap={1.5} className="min-w-0 flex-1 sm:py-1">
          {badges && <HStack gap={1.5} wrap="wrap">{badges}</HStack>}
          <Heading level={3} weight="semibold"><NextLink href={href} className="hover:underline">{title}</NextLink></Heading>
          <Text weight="medium">{by}</Text>
          {text && <Text as="p" color="secondary" maxLines={2} hasTruncateTooltip={false} className="max-w-2xl">{text}</Text>}
          <Chips items={chips} />
          <Facts items={facts} />
        </VStack>
        <VStack justify="between" className="shrink-0 flex-row items-center gap-3 sm:flex-col sm:items-end sm:p-2">
          <HStack gap={2} align="center">{aside}</HStack>
          {action}
        </VStack>
      </HStack>
    </Card>
  );
}

/** One number with its label. */
export function StatTile({ icon, value, label }: { icon: ReactNode; value: ReactNode; label: string }) {
  return (
    <HStack gap={3} align="center" className="rounded-2xl bg-muted px-4 py-3.5">
      <HStack aria-hidden="true" align="center" justify="center" className="size-10 shrink-0 rounded-md bg-surface">{icon}</HStack>
      <VStack className="min-w-0"><Text size="2xl" weight="semibold" hasTabularNumbers>{value}</Text><Text color="secondary" size="sm">{label}</Text></VStack>
    </HStack>
  );
}

/** Announces loading once; the blocks mirror the layout that is coming. */
function Busy({ label, children }: { label: string; children: ReactNode }) {
  return <VStack gap={3} role="status" aria-busy="true"><Text className="sr-only">{label}…</Text>{children}</VStack>;
}
export function RowsSkeleton({ label, rows = 4, height = 160 }: { label: string; rows?: number; height?: number }) {
  return <Busy label={label}>{Array.from({ length: rows }, (_, i) => <Skeleton key={i} height={height} radius={4} index={i} />)}</Busy>;
}
export function GridSkeleton({ label, cards = 8, height = 240, minWidth = 220, max = 4, gridClass }: { label: string; cards?: number; height?: number; minWidth?: number; max?: number; /** The class of the grid that is coming, when a stylesheet lays it out. */ gridClass?: string }) {
  const blocks = Array.from({ length: cards }, (_, i) => <Skeleton key={i} height={height} radius={4} index={i} />);
  return <Busy label={label}>{gridClass ? <div className={gridClass}>{blocks}</div> : <Grid columns={{ minWidth, max }} gap={5}>{blocks}</Grid>}</Busy>;
}
