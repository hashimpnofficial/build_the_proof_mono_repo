"use client";
import Link from "next/link";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/workspace-api";
import { Empty } from "./ui";

type Item = { id: string; title: string; href: string; readAt: string | null; createdAt: string };
type Result = { data: Item[]; unread: number };

/** Full notifications list for the company workspace, with per-item and mark-all-read. */
export function NotificationsPage() {
  const result = useResource<Result>("/notifications?limit=50");
  const [error, setError] = useState("");
  async function act(path: string) {
    setError("");
    try { await apiClient(path, { method: "POST" }); result.reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update notifications."); }
  }
  const items = result.data?.data ?? [];
  const hasUnread = items.some(n => !n.readAt);
  return (
    <div className="page-stack">
      <header className="page-header">
        <div><h1>Notifications</h1><p className="subtle">Applications, challenge activity and messages in one place.</p></div>
        {hasUnread && <button type="button" className="btn btn-secondary" onClick={() => void act("/notifications/read-all")}>Mark all as read</button>}
      </header>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      {result.error && <p role="alert">{result.error} <button type="button" className="btn btn-secondary btn-sm" onClick={result.reload}>Try again</button></p>}
      {!result.loading && !result.error && !items.length && <Empty title="You are all caught up" description="New applications, submissions and messages will appear here."/>}
      <div style={{ display: "grid", gap: 10 }}>
        {items.map(n => (
          <article key={n.id} className="card card-pad" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderLeft: n.readAt ? undefined : "4px solid #2563eb" }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: "var(--text-h3)", margin: 0, fontWeight: n.readAt ? 500 : 600 }}><Link href={n.href}>{n.title}</Link></h2>
              <p className="tiny subtle" style={{ margin: "4px 0 0" }}>{new Date(n.createdAt).toLocaleString()}</p>
            </div>
            {!n.readAt && <button type="button" className="btn btn-secondary btn-sm" onClick={() => void act(`/notifications/${n.id}/read`)}>Mark read</button>}
          </article>
        ))}
      </div>
    </div>
  );
}
