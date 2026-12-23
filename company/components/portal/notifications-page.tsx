"use client";
import Link from "next/link";
import { useState } from "react";
import { Bell, Briefcase, FileText, MessageCircle, Send, Trophy, User, type LucideIcon } from "@/lib/icons";
import { ListSkeleton } from "@/components/common/skeleton";
import { apiClient } from "@/lib/api/client";
import { groupByDay, kindOf, type NotificationKind } from "@/lib/notification-groups";
import { dayText } from "@/lib/review";
import { useResource } from "@/lib/workspace-api";
import { Empty, Feedback } from "./ui";

type Item = { id: string; title: string; href: string; readAt: string | null; createdAt: string };
const ICON: Record<NotificationKind, LucideIcon> = { application: Send, message: MessageCircle, challenge: Trophy, job: Briefcase, proof: FileText, person: User, other: Bell };
const timeOf = (iso: string, day: string) => day === "Today" || day === "Yesterday" ? new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : dayText(iso);

function Row({ item: n, day, onRead }: { item: Item; day: string; onRead: () => void }) {
  const kind = kindOf(n.href), Icon = ICON[kind];
  return (
    <li className={"wf-note" + (n.readAt ? "" : " unread")}>
      <span className={"wf-tile " + kind} aria-hidden="true"><Icon size={22} /></span>
      <div><h3><Link href={n.href}>{n.title}</Link></h3><p>{!n.readAt && <span className="visually-hidden">Unread. </span>}{timeOf(n.createdAt, day)}</p></div>
      {!n.readAt && <button type="button" className="btn btn-secondary btn-sm" onClick={onRead}>Mark read<span className="visually-hidden">: {n.title}</span></button>}
    </li>
  );
}

/** Everything the bell shows, grouped by day, with per-item and mark-all-read. */
export function NotificationsPage() {
  const result = useResource<{ data: Item[]; unread: number }>("/notifications?limit=50"), [error, setError] = useState("");
  async function act(path: string) {
    setError("");
    try { await apiClient(path, { method: "POST" }); result.reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update notifications."); }
  }
  const items = result.data?.data ?? [];
  return (
    <div className="wf-page">
      <header className="wf-head" style={{ marginBottom: 0 }}>
        <div><h1 className="wf-title">Notifications</h1><p className="wf-by">Applications, challenge activity and messages in one place.</p></div>
        {items.some(n => !n.readAt) && <button type="button" className="btn btn-secondary" onClick={() => void act("/notifications/read-all")}>Mark all as read</button>}
      </header>
      <Feedback error message={error} />
      {result.loading && <ListSkeleton rows={5} label="Loading notifications" />}
      {result.error && <Empty title="Notifications could not be loaded" description={result.error} action={<button type="button" className="btn" onClick={result.reload}>Try again</button>} />}
      {!result.loading && !result.error && !items.length && <Empty title="You are all caught up" description="New applications, submissions and messages will appear here." />}
      {groupByDay(items).map((group, i) => (
        <section className="wf-stack" key={group.label + i} aria-label={group.label}><h2>{group.label}</h2><ul className="wf-notes">{group.items.map(n => <Row key={n.id} item={n} day={group.label} onRead={() => void act(`/notifications/${n.id}/read`)} />)}</ul></section>
      ))}
    </div>
  );
}
