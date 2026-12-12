"use client";
/** Data loading shared by the list pages: paged lists, saved items, and their loading/error/empty states. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { apiClient } from "@/lib/api/client";
import { RowsSkeleton } from "./ui/cards";

export type BookmarkType = "proof" | "opportunity" | "challenge";
type Place = { city: string; region: string | null; country: string } | null;
type BookmarkBase = { id: string; title: string; description: string | null; author: string; href: string; imageUrl: string | null; savedAt: string; skills: string[]; status: string };
export type BookmarkItem = BookmarkBase & (
  | { type: "proof"; details: { views: number; saves: number; createdAt: string } }
  | { type: "opportunity"; details: { type: string; workMode: string; location: Place; headcount: number; applicationDeadline: string | null } }
  | { type: "challenge"; details: { startsAt: string | null; deadline: string | null; participantCount: number; coverUrl: string | null } }
);
export type BookmarkCounts = Record<BookmarkType, number>;
type Meta = { hasMore: boolean; nextCursor: string | null; counts?: BookmarkCounts };
type Page<T> = { data: T[]; meta: Meta };

const messageOf = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Paginated list loader. An empty url loads nothing, for lists a page only sometimes needs. */
export function useCollection<T>(url: string) {
  const [items, setItems] = useState<T[]>([]), [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [busy, setBusy] = useState(false), [version, setVersion] = useState(0);
  const active = useRef<AbortController | null>(null);
  const cursor = meta?.nextCursor ?? null;
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    setItems([]); setMeta(null); setBusy(false); setError("");
    if (!url) { setLoading(false); return; }
    setLoading(true);
    apiClient(url, { signal: controller.signal })
      .then((r: Page<T>) => { if (!controller.signal.aborted) { setItems(r.data); setMeta(r.meta ?? null); } })
      .catch(e => { if (!controller.signal.aborted) setError(messageOf(e, "Could not load this list.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [url, version]);
  async function more() {
    const controller = active.current;
    if (!cursor || busy || !controller) return;
    setBusy(true);
    try {
      const r: Page<T> = await apiClient(url + (url.includes("?") ? "&" : "?") + "cursor=" + encodeURIComponent(cursor), { signal: controller.signal });
      if (!controller.signal.aborted) { setItems(old => [...old, ...r.data]); setMeta(r.meta); }
    } catch (e) { if (!controller.signal.aborted) setError(messageOf(e, "Could not load more results.")); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return { items, cursor, counts: meta?.counts ?? null, loading, error, busy, more, reload: () => setVersion(v => v + 1) };
}

export function useDebounced(value: string) {
  const [v, setV] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setV(value), 300); return () => clearTimeout(timer); }, [value]);
  return v;
}

/** Which items of one type the viewer has saved, and a toggle for them. */
export function useBookmarks(type: BookmarkType) {
  const [items, setItems] = useState<{ id: string; href: string }[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const all: BookmarkItem[] = [];
        let cursor: string | null = null;
        do {
          const r: Page<BookmarkItem> = await apiClient("/bookmarks?type=" + type + "&limit=100" + (cursor ? "&cursor=" + cursor : ""));
          all.push(...r.data);
          cursor = r.meta.nextCursor;
        } while (cursor);
        if (active) setItems(all);
      } catch (e) { if (active) setError(messageOf(e, "Could not load bookmarks.")); }
    }
    void load();
    return () => { active = false; };
  }, [type]);
  async function toggle(id: string, href: string) {
    setBusy(id); setError("");
    const saved = items.some(s => s.id === id);
    try {
      await apiClient("/bookmarks/" + type + "/" + id, { method: saved ? "DELETE" : "PUT" });
      setItems(old => (saved ? old.filter(s => s.id !== id) : [...old, { id, href }]));
    } catch (e) { setError(messageOf(e, "Could not update bookmark.")); }
    finally { setBusy(""); }
  }
  return { items, error, busy, toggle };
}

/** Loading, error and empty views for a list. Renders nothing once there are items. */
export function State({ loading, error, empty, onRetry, skeleton, emptyTitle = "Nothing here yet", emptyText = "Your work and activity will appear here as you get started.", emptyAction }: {
  loading: boolean; error: string; empty: boolean; onRetry: () => void; skeleton?: ReactNode; emptyTitle?: string; emptyText?: string; emptyAction?: ReactNode;
}) {
  if (loading) return skeleton ?? <RowsSkeleton label="Loading your records" />;
  if (error) return <HStack justify="center" role="alert" paddingBlock={8}><EmptyState headingLevel={2} title="Could not load this view" description={error} actions={<Button label="Try again" onClick={onRetry} />} /></HStack>;
  if (empty) return <HStack justify="center" paddingBlock={8}><EmptyState headingLevel={2} icon={<FileText size={32} />} title={emptyTitle} description={emptyText} actions={emptyAction} /></HStack>;
  return null;
}

export function More({ collection }: { collection: { cursor: string | null; busy: boolean; more: () => void } }) {
  if (!collection.cursor) return null;
  return <HStack justify="center"><Button label="Load more" size="lg" isLoading={collection.busy} onClick={collection.more} /></HStack>;
}
