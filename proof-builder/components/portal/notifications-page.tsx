"use client";
import NextLink from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { More, State, useCollection } from "./collections";
import { PageHero } from "./ui/hero";

export function NotificationsPage() {
  const [actionError, setActionError] = useState("");
  const result = useCollection<{ id: string; title: string; href: string; readAt: string | null; createdAt: string }>("/notifications?limit=20");
  async function post(path: string, fallback: string) {
    setActionError("");
    try { await apiClient(path, { method: "POST" }); result.reload(); }
    catch (e) { setActionError(e instanceof Error ? e.message : fallback); }
  }
  const readAll = <Button size="lg" label="Mark all as read" onClick={() => void post("/notifications/read-all", "Could not mark notifications read.")} className="bg-surface" />;
  return (
    <VStack gap={4}>
      <PageHero isPageTitle eyebrow="Notifications" title="Your latest updates." text="Application activity and hiring conversations in one place." action={result.items.some(n => !n.readAt) ? readAll : undefined} />
      {actionError && <Text as="p" className="text-error"><span role="alert">{actionError}</span></Text>}
      <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload} emptyTitle="You’re all caught up" emptyText="Updates about your applications, messages and challenges appear here." />
      <VStack gap={2}>
        {result.items.map(n => (
          <Card key={n.id} padding={4}>
            <HStack gap={4} align="center">
              <Bell size={20} aria-hidden="true" className={n.readAt ? "text-secondary" : "text-accent-bg"} />
              <VStack className="min-w-0 flex-1">
                <Heading level={2} weight={n.readAt ? "medium" : "semibold"} className="type-card-title"><NextLink href={n.href} className="hover:underline">{n.title}</NextLink></Heading>
                <Text size="sm" color="secondary">{new Date(n.createdAt).toLocaleString()}</Text>
              </VStack>
              {!n.readAt && <Button label={"Mark read: " + n.title} onClick={() => void post("/notifications/" + n.id + "/read", "Could not mark notification read.")}>Mark read</Button>}
            </HStack>
          </Card>
        ))}
      </VStack>
      <More collection={result} />
    </VStack>
  );
}
