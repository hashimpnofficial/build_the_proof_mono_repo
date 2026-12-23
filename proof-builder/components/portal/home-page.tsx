"use client";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bookmark, Briefcase, CircleUserRound, FolderOpen, MessageSquare, Plus, Search, Send, Sparkles } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { AppData } from "@/lib/data";
import { builderShortcuts } from "@/lib/dashboard";
import type { PublicProofDto, User } from "@/types";
import { State, useCollection } from "./collections";
import { ExploreCard } from "./explore-card";
import { GridSkeleton } from "./ui/cards";
import { ProofFiltersButton, useProofFilters } from "./ui/proof-filters";

const SHORTCUT_ICONS: Record<string, typeof Plus> = { create: Plus, proofs: FolderOpen, opportunities: Briefcase, bookmarks: Bookmark, applications: Send, messages: MessageSquare, myprofile: CircleUserRound };
const SHOWN = 20;

export function HomePage({ data, profile }: { data: AppData; profile: User }) {
  const router = useRouter();
  const [q, setQ] = useState(""), { filters, setFilters, query, clear } = useProofFilters(), { category } = filters;
  // Everyone's public proofs, the viewer's own included, so they can see their work where others find it.
  const feed = useCollection<PublicProofDto>("/public/proofs?limit=" + SHOWN + "&sort=publishedAt" + (query && "&" + query));
  const shortcuts = builderShortcuts();
  const chip = (label: string, slug: string) => (
    <Button key={slug || "all"} label={label} variant={category === slug ? "primary" : "secondary"} aria-pressed={category === slug} onClick={() => setFilters(old => ({ ...old, category: slug }))}
      className="rounded-full px-4" />
  );

  return (
    <VStack gap={6}>
      <VStack as="section" aria-labelledby="home-title" align="center" gap={5} className="wash-home bleed px-4 pt-8 pb-7 lg:rounded-t-[19px]">
        <Heading id="home-title" level={1} type="display-1" weight="bold" justify="center"><Text type="inherit" className="text-brand-gradient">What will you create today, {profile.name.split(" ")[0]}?</Text></Heading>
        <HStack as="form" role="search" className="w-full max-w-[760px]" onSubmit={(e: React.FormEvent) => { e.preventDefault(); const term = q.trim(); if (term.length >= 2) router.push("/user/opportunities?q=" + encodeURIComponent(term)); }}>
          <TextInput type="search" size="lg" width="100%" label="Search opportunities" isLabelHidden startIcon={<Search size={19} />} placeholder="Search opportunities, companies or skills" value={q} onChange={setQ} enterKeyHint="search" controlClassName="h-13 rounded-lg border-transparent bg-surface px-4 shadow-med" />
        </HStack>
        <HStack as="ul" wrap="wrap" justify="center" gap={5} className="list-none p-0">
          {shortcuts.map(s => {
            const Icon = SHORTCUT_ICONS[s.key] ?? Plus;
            return (
              <HStack as="li" key={s.key}>
                <NextLink href={s.href} className="group rounded-xl" data-testid={"shortcut-" + s.key}>
                  <VStack align="center" gap={2} className="w-20 sm:w-[92px]">
                    <HStack align="center" justify="center" className={`relative size-12 rounded-full text-white transition-transform group-hover:-translate-y-0.5 tone-${s.tone}`}>
                      <Icon size={21} aria-hidden="true" />
                    </HStack>
                    <Text size="sm" weight="medium" justify="center" textWrap="balance">{s.label}</Text>
                  </VStack>
                </NextLink>
              </HStack>
            );
          })}
        </HStack>
      </VStack>

      <VStack as="section" gap={4} aria-labelledby="explore-title">
        <HStack align="center" gap={3} wrap="wrap">
          <Heading id="explore-title" level={2} weight="semibold">Explore proofs</Heading>
          <HStack role="group" aria-label="Filter by category" gap={2} wrap="wrap" className="lg:ms-auto">{chip("All", "")}{data.skillCategories.map(c => chip(c.name, c.slug))}</HStack>
          <ProofFiltersButton data={data} filters={filters} onChange={setFilters} />
          <Button variant="ghost" label="See all proofs" href={"/user/explore" + (query && "?" + query)} endContent={<ArrowRight size={17} /> as never} className="text-accent!">See all</Button>
        </HStack>
        <State loading={feed.loading} error={feed.error} empty={false} onRetry={feed.reload} skeleton={<GridSkeleton label="Loading proofs" cards={10} height={210} minWidth={190} max={5} />} />
        {!feed.loading && !feed.error && (feed.items.length
          ? <Grid columns={{ minWidth: 190, max: 5 }} gap={5}>{feed.items.map(p => <ExploreCard key={p.id} proof={p} />)}</Grid>
          : <HStack justify="center" paddingBlock={8}><EmptyState headingLevel={3} icon={<Sparkles size={30} />} title="No proofs here yet" description={query ? "Try fewer filters." : "Published proofs will appear here."} actions={query ? <Button label="Clear filters" onClick={clear} /> : undefined} /></HStack>)}
      </VStack>
    </VStack>
  );
}
