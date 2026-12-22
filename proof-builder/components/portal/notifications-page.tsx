"use client";
import NextLink from "next/link";
import { useState } from "react";
import { Bell, BriefcaseBusiness, FileText, MessageSquare, Send, Trophy, UserRound, type LucideIcon } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { fullDay } from "@/lib/dates";
import { groupByDay, kindOf, type NotificationKind } from "@/lib/notification-groups";
import { More, State, useCollection } from "./collections";
import { PageHero } from "./ui/hero";

type Notification = { id: string; title: string; href: string; readAt: string | null; createdAt: string };
const LOOK: Record<NotificationKind, { Icon: LucideIcon; tint: string }> = {
  application: { Icon: Send, tint: "bg-[#cfe0ff] text-[#0049c2]" },
  message: { Icon: MessageSquare, tint: "bg-[#cdebd6] text-[#0b6338]" },
  challenge: { Icon: Trophy, tint: "bg-[#ffecc9] text-[#7a4600]" },
  job: { Icon: BriefcaseBusiness, tint: "bg-[#fbd9cb] text-[#93370f]" },
  proof: { Icon: FileText, tint: "bg-[#e2d4f0] text-[#5b2a94]" },
  person: { Icon: UserRound, tint: "bg-[#c9dbe3] text-[#1f4a5c]" },
  other: { Icon: Bell, tint: "bg-muted text-secondary" },
};
const timeOf = (iso: string, day: string) => day === "Today" || day === "Yesterday" ? new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : fullDay(iso);

function Row({ n, day, onRead }: { n: Notification; day: string; onRead: () => void }) {
  const { Icon, tint } = LOOK[kindOf(n.href)];
  return (
    <li className={`relative flex items-center gap-4 rounded-2xl p-3 transition-colors sm:p-4 ${n.readAt ? "hover:bg-muted" : "bg-accent-muted"}`}>
      <HStack aria-hidden="true" align="center" justify="center" className={`size-12 shrink-0 rounded-xl ${tint}`}><Icon size={21} /></HStack>
      <VStack className="min-w-0 flex-1">
        <Heading level={3} weight={n.readAt ? "medium" : "semibold"} className="[overflow-wrap:anywhere]"><NextLink href={n.href} className="after:absolute after:inset-0 after:rounded-2xl hover:underline">{n.title}</NextLink></Heading>
        <Text size="sm" color="secondary">{!n.readAt && <Text className="sr-only">Unread. </Text>}{timeOf(n.createdAt, day)}</Text>
      </VStack>
      {!n.readAt && <Button variant="ghost" label={"Mark read: " + n.title} onClick={onRead} className="relative shrink-0">Mark read</Button>}
    </li>
  );
}

export function NotificationsPage() {
  const [actionError, setActionError] = useState("");
  const result = useCollection<Notification>("/notifications?limit=20");
  async function post(path: string, fallback: string) {
    setActionError("");
    try { await apiClient(path, { method: "POST" }); result.reload(); }
    catch (e) { setActionError(e instanceof Error ? e.message : fallback); }
  }
  const readAll = <Button size="lg" label="Mark all as read" onClick={() => void post("/notifications/read-all", "Could not mark notifications read.")} className="bg-surface" />;
  return (
    <VStack gap={6}>
      <PageHero isPageTitle eyebrow="Notifications" title="Your latest updates" text="Application activity and hiring conversations in one place." action={result.items.some(n => !n.readAt) ? readAll : undefined} />
      {actionError && <Banner role="alert" status="error" title={actionError} />}
      <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload} emptyTitle="You’re all caught up" emptyText="Updates about your applications, messages and challenges appear here." />
      {groupByDay(result.items).map((group, i) => (
        <VStack as="section" gap={2} key={group.label + i} aria-label={group.label}>
          <Heading level={2} weight="semibold">{group.label}</Heading>
          <ul className="grid list-none gap-1.5 p-0">{group.items.map(n => <Row key={n.id} n={n} day={group.label} onRead={() => void post("/notifications/" + n.id + "/read", "Could not mark notification read.")} />)}</ul>
        </VStack>
      ))}
      <More collection={result} />
    </VStack>
  );
}
