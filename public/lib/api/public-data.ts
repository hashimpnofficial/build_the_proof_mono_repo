import { publicApiClient } from "./client";
import type { PublicBuilderProfileDto, PublicProofDto } from "@/types";

export async function listPublicProofs(params: Record<string, string> = {}): Promise<{ items: PublicProofDto[]; hasMore: boolean; nextCursor: string | null }> {
  const query = new URLSearchParams(params).toString();
  const res = await publicApiClient(`/public/proofs${query ? `?${query}` : ""}`);
  return { items: res.data, hasMore: res.meta?.hasMore ?? false, nextCursor: res.meta?.nextCursor ?? null };
}

export async function getPublicProofBySlug(slug: string): Promise<PublicProofDto> {
  const res = await publicApiClient(`/public/proofs/${slug}`);
  return res.data;
}

export async function recordProofView(slug: string): Promise<void> {
  await publicApiClient(`/public/proofs/${slug}/view`, { method: "POST" }).catch(() => {
    // Best-effort — a failed view-count ping shouldn't block rendering the proof.
  });
}

export async function getPublicBuilderProfile(username: string): Promise<PublicBuilderProfileDto> {
  const res = await publicApiClient(`/public/builders/${username}`);
  return res.data;
}

export async function getPublicBuilderProofs(username: string, cursor?: string | null): Promise<{items: PublicProofDto[]; nextCursor: string | null}> {
  const response=await publicApiClient(`/public/builders/${encodeURIComponent(username)}/proofs?limit=20${cursor?'&cursor='+encodeURIComponent(cursor):''}`);
  return {items:response.data,nextCursor:response.meta?.nextCursor??null};
}
