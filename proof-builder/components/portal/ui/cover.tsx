/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
/** The parts of the "Work First" pages: a company cover, fact tiles, a stage bar and work on a coloured mat. */
import type { ReactNode } from "react";
import NextLink from "next/link";
import { ArrowLeft, Briefcase } from "lucide-react";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { TrackStep } from "@/lib/application-groups";
import { shortDay } from "@/lib/dates";

/** Company photo to the panel edges, the logo over its lower edge, then the role and its actions. */
export function RoleCover({ coverUrl, logoUrl, backHref, backLabel, title, by, actions }: {
  coverUrl: string | null; logoUrl: string | null | undefined; backHref: string; backLabel: string; title: string; by: string; actions?: ReactNode;
}) {
  return (
    <VStack as="header" data-testid="role-cover">
      <HStack align="start" className="bleed wash-panel relative h-36 overflow-hidden sm:h-60">
        {coverUrl && <img src={coverUrl} alt="" className="absolute inset-0 size-full object-cover" />}
        <NextLink href={backHref} className="relative ms-4 mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 font-semibold shadow-low hover:underline lg:ms-6 lg:mt-5"><ArrowLeft size={16} aria-hidden="true" />{backLabel}</NextLink>
      </HStack>
      <HStack gap={4} align="end" justify="between" wrap="wrap" className="relative -mt-11">
        <VStack gap={1} className="min-w-0 flex-1 basis-80">
          <HStack aria-hidden="true" align="center" justify="center" className="mb-2 size-24 overflow-hidden rounded-3xl border-[5px] border-surface bg-muted text-secondary">
            {logoUrl ? <img src={logoUrl} alt="" className="size-full object-contain" /> : <Briefcase size={34} />}
          </HStack>
          <Heading level={1} weight="bold" textWrap="balance" className="[overflow-wrap:anywhere]">{title}</Heading>
          <Text as="p" type="large" color="secondary">{by}</Text>
        </VStack>
        {actions && <HStack gap={2} wrap="wrap" align="center">{actions}</HStack>}
      </HStack>
    </VStack>
  );
}

export type FactTile = { icon: ReactNode; value: ReactNode; label: string };
/** What a person checks first, as tiles. Leave out what is not known. */
export function FactTiles({ items, label }: { items: FactTile[]; label: string }) {
  return (
    <Grid columns={{ minWidth: 148, max: 7 }} gap={3} role="list" aria-label={label} className="max-sm:[&>:last-child:nth-child(odd)]:col-span-full">
      {items.map(f => (
        <VStack key={f.label} role="listitem" className="min-w-0 rounded-2xl bg-muted px-4 py-3.5">
          <HStack aria-hidden="true" className="mb-2 text-accent">{f.icon}</HStack>
          <Text weight="semibold" className="[overflow-wrap:anywhere]">{f.value}</Text>
          <Text size="sm" color="secondary">{f.label}</Text>
        </VStack>
      ))}
    </Grid>
  );
}

/** Progress as five bars, each with its date once it is reached. */
export function StageBar({ steps, isClosed = false, label = "Application progress" }: { steps: { label: string; state: TrackStep["state"]; date?: string | null }[]; isClosed?: boolean; label?: string }) {
  return (
    <HStack as="ol" aria-label={label} className="w-full list-none gap-1.5 p-0">
      {steps.map(s => {
        const reached = s.state === "done" || s.state === "current", strong = s.state === "current" || s.state === "rejected";
        return (
          <VStack as="li" key={s.label} data-state={s.state} aria-current={s.state === "current" ? "step" : undefined} className="min-w-0 flex-1">
            <HStack aria-hidden="true" className={`mb-2 h-2 rounded-full ${s.state === "rejected" ? "bg-error" : reached ? (isClosed ? "bg-[#6b7191]" : "bg-accent-bg") : "bg-[#d9e3f3]"}`} />
            <Text size="sm" weight={strong ? "semibold" : "normal"} color={reached || strong ? "primary" : "secondary"} className="leading-tight">{s.label}</Text>
            {s.date && <Text size="sm" color="secondary">{shortDay(s.date)}</Text>}
          </VStack>
        );
      })}
    </HStack>
  );
}

export const MATS = ["bg-[#cfe0ff]", "bg-[#fbd9cb]", "bg-[#cdebd6]", "bg-[#e2d4f0]", "bg-[#c9dbe3]"];
export const matAt = (i: number) => MATS[i % MATS.length]!;

/** A proof's picture on a coloured mat; its title takes the picture's place when there is none. Name it in the text beside it. */
export function WorkArt({ src, title, index = 0, pad = "p-5 sm:p-7", className = "" }: { src: string | null | undefined; title: string; index?: number; pad?: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`block rounded-2xl ${pad} ${matAt(index)} ${className}`}>
      <span className="flex aspect-[5/3] items-center justify-center overflow-hidden rounded-lg bg-surface">
        {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : <span className="type-card-title line-clamp-3 px-4 text-center">{title}</span>}
      </span>
    </span>
  );
}
