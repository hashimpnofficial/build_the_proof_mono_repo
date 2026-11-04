// Server-side lookups for route files (metadata, real 404s, sitemap). The pages themselves are
// client-rendered, so without this a crawler sees a blank loading state, every unknown URL answers
// 200, and nothing carries a title or description (BTP-QA-009, BTP-QA-010).

const API_URL = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000/api/v1");

export const SITE_URL = (process.env.NEXT_PUBLIC_PUBLIC_APP_URL || "https://buildtheproof.in").replace(/\/$/, "");

export type Lookup<T> =
  | { status: "ok"; data: T }
  | { status: "not-found" }
  /** The API could not be reached or errored. Callers must keep rendering normally, never 404. */
  | { status: "unavailable" };

export async function lookupPublic<T>(path: string): Promise<Lookup<T>> {
  if (!API_URL) return { status: "unavailable" };
  try {
    const response = await fetch(`${API_URL}${path}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    if (response.status === 404) return { status: "not-found" };
    if (!response.ok) return { status: "unavailable" };
    const body = (await response.json()) as { data: T };
    return { status: "ok", data: body.data };
  } catch {
    return { status: "unavailable" };
  }
}

/**
 * Every item of a public list, following the cursor (the API caps a page at 50). Returns null when the
 * API is unavailable so the caller can fall back, and stops after `maxPages` so a huge list cannot
 * make a sitemap request run away.
 */
export async function lookupList<T>(path: string, maxPages = 6): Promise<T[] | null> {
  if (!API_URL) return null;
  const items: T[] = [];
  let cursor: string | null = null;
  try {
    for (let page = 0; page < maxPages; page++) {
      const url: string = `${API_URL}${path}${path.includes("?") ? "&" : "?"}limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const response = await fetch(url, { next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
      if (!response.ok) return page === 0 ? null : items;
      const body = (await response.json()) as { data: T[]; meta?: { nextCursor?: string | null; hasMore?: boolean } };
      items.push(...body.data);
      cursor = body.meta?.hasMore ? body.meta.nextCursor ?? null : null;
      if (!cursor) break;
    }
    return items;
  } catch {
    return items.length ? items : null;
  }
}

/** A short plain-text description for meta tags: collapses whitespace and cuts at a word boundary. */
export function excerpt(text: string | null | undefined, max = 160): string | undefined {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return undefined;
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:!-]+$/, "")}…`;
}
