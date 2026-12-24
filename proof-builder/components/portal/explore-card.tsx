/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
import NextLink from "next/link";
import { Eye, FileText } from "lucide-react";
import { AspectRatio } from "@astryxdesign/core/AspectRatio";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import type { PublicProofDto } from "@/types";

const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** A proof as it appears on Home and Explore: cover first, then who made it, then the title. */
export function ExploreCard({ proof }: { proof: PublicProofDto }) {
  const href = "/user/explore/" + encodeURIComponent(proof.slug);
  const { username, displayName, avatarUrl } = proof.owner;
  const owner = <HStack gap={1.5} align="center" className="min-w-0"><Avatar src={avatarUrl ?? undefined} name={displayName} alt="" size={20} tooltip={false} /><Text size="sm" weight="medium" maxLines={1} hasTruncateTooltip={false}>{displayName}</Text></HStack>;
  return (
    <VStack as="article" gap={1} data-testid="explore-card" className="group min-w-0">
      <NextLink href={href} aria-label={proof.title} className="block overflow-hidden rounded-md bg-muted">
        <AspectRatio ratio={1.5}>
          {proof.thumbnailUrl
            ? <img src={proof.thumbnailUrl} alt="" loading="lazy" className="size-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" />
            : <HStack align="center" justify="center" className="size-full text-secondary"><FileText size={30} aria-hidden="true" /></HStack>}
        </AspectRatio>
      </NextLink>
      <HStack justify="between" align="center" gap={2} className="pt-1">
        {username ? <NextLink href={"/user/builders/" + encodeURIComponent(username)} className="min-w-0 hover:underline">{owner}</NextLink> : owner}
        <HStack gap={1} align="center" className="shrink-0 text-secondary"><Eye size={14} aria-hidden="true" /><Text size="xsm" weight="medium" color="secondary" hasTabularNumbers>{compact(proof.metrics.views)}<Text className="sr-only"> views</Text></Text></HStack>
      </HStack>
      <Heading level={3} weight="semibold" maxLines={2} hasTruncateTooltip={false} className="type-card-title"><NextLink href={href} className="hover:underline">{proof.title}</NextLink></Heading>
      {proof.skillCategory && <Token label={proof.skillCategory.name} className="self-start max-sm:hidden" />}
    </VStack>
  );
}
