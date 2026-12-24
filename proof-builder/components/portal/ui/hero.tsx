"use client";
import type { ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

/** The blue part of a page title. */
export function Accent({ children }: { children: ReactNode }) {
  return <Text type="inherit" weight="bold" className="text-accent-bg">{children}</Text>;
}

/** Handwritten aside next to the artwork. Repeats nothing important, so it is hidden from assistive tech. */
function Note({ lines }: { lines: string[] }) {
  return (
    <VStack aria-hidden="true" className="absolute end-6 top-1/2 hidden -translate-y-1/2 -rotate-6 xl:flex">
      {lines.map(line => <Text key={line} className="font-note text-2xl leading-tight">{line}</Text>)}
      <svg viewBox="0 0 90 22" width="90" height="22" fill="none" aria-hidden="true"><path d="M4 16C30 8 58 4 86 3M22 19c14-4 28-6 42-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </VStack>
  );
}

/** The banner at the top of a page: what the page is, one line of context, artwork and at most one action. */
export function PageHero({ eyebrow, title, text, action, art, note, wash = "wash-panel", isCompact = false, isPageTitle = false }: {
  eyebrow?: string; title: ReactNode; text: string; action?: ReactNode; art?: ReactNode; note?: string[]; wash?: string;
  /** A shorter band, for pages that should read quieter. */
  isCompact?: boolean;
  /** A working page (Settings, Notifications): a shorter band with the plain page title size instead of the hero headline. */
  isPageTitle?: boolean;
}) {
  return (
    <HStack as="header" data-testid="page-hero" align="center" justify="between" gap={4} className={`max-sm:flex-col! max-sm:items-start! relative isolate overflow-hidden rounded-2xl px-5 lg:px-8 ${isCompact || isPageTitle ? "py-5 lg:min-h-40" : "py-7 lg:min-h-56"} ${wash}`}>
      <VStack gap={2} className={`z-10 ${art ? "md:max-w-[58%]" : "max-w-2xl"}`}>
        {eyebrow && <Text className="type-eyebrow">{eyebrow}</Text>}
        <Heading level={1} type={isPageTitle ? undefined : "display-1"} weight={isPageTitle ? "semibold" : "bold"} textWrap="balance">{title}</Heading>
        <Text as="p" type={isPageTitle ? undefined : "large"} color="secondary" textWrap="pretty" className="max-w-xl">{text}</Text>
      </VStack>
      {art && <HStack aria-hidden="true" className={`pointer-events-none absolute inset-y-0 -z-10 hidden items-end md:flex ${note ? "end-4 xl:end-52" : "end-4"}`}>{art}</HStack>}
      {note && <Note lines={note} />}
      {action && <HStack className="z-10 shrink-0">{action}</HStack>}
    </HStack>
  );
}

/** The closing banner that points to the next useful page. */
export function CtaBanner({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action: ReactNode }) {
  return (
    <HStack as="section" aria-label={title} align="center" gap={5} wrap="wrap" className="wash-panel mt-2 overflow-hidden rounded-2xl px-6 py-5">
      <HStack aria-hidden="true" className="shrink-0">{icon}</HStack>
      <VStack gap={1} className="min-w-60 flex-1"><Heading level={2} weight="semibold">{title}</Heading><Text as="p" color="secondary">{text}</Text></VStack>
      {action}
    </HStack>
  );
}
