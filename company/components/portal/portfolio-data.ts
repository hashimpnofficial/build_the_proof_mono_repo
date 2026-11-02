"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/lib/workspace";
import { apiClient } from "@/lib/api/client";
import { useResource } from "@/lib/workspace-api";
import type { GalleryFile } from "@/components/media-gallery";

export type BuilderProfile = {
  id: string; name: string; username: string; headline: string | null; bio: string | null;
  location: string | null; avatarUrl: string | null; email: string | null; phone: string | null;
  saved: boolean; proofCount: number; featuredCount: number; visibility: "PUBLIC" | "COMPANY_ONLY";
  skills: { id: string; name: string }[]; socialLinks: { id: string; label: string; url: string }[];
  experience: { id: string; role: string; company: string; description: string | null }[];
  education: { id: string; institution: string; degree: string | null }[];
};
export type PortfolioProof = {
  id: string; slug?: string; title: string; summary?: string; description?: string;
  thumbnailUrl?: string | null; files: GalleryFile[]; skills?: { id: string; name: string }[];
  contentBlocks?: { id: string; type: string; value?: string; caption?: string; objectId?: string; url?: string }[];
  approach?: string | null; solution?: string | null; outcome?: string | null; keyOutcomes?: string | null;
  challenge?: string | null; contribution?: string | null; methods?: string | null;
  roleTitle?: string | null; tools?: string[]; durationText?: string | null;
  timelineStart?: string | null; timelineEnd?: string | null; visibility?: string; status?: string;
};
export type ReviewContext = {
  kind: string; name: string;
  profile: { username: string; headline: string | null; bio: string | null; location: string | null } | null;
  proofs: PortfolioProof[]; sourceHref: string;
};
export function profileHref(builderId: string, query = "") {
  return `/company/builders/${builderId}${query ? "?" + query : ""}`;
}
export function proofHref(builderId: string, proofId: string, query = "", snapshot = false) {
  const params = new URLSearchParams(query);
  if (snapshot) params.set("snapshot", "1");
  return `/company/builders/${builderId}/proofs/${proofId}${params.size ? "?" + params : ""}`;
}
export function useBuilderReview(builderId: string) {
  const { data } = useWorkspace(), company = data.company!, params = useSearchParams(), router = useRouter();
  const base = `/companies/${company.id}/talent/${builderId}`;
  const query = new URLSearchParams();
  for (const key of ["applicationId", "challengeId", "submissionId"]) {
    const value = params.get(key); if (value) query.set(key, value);
  }
  const result = useResource<{ data: BuilderProfile }>(base + "/profile");
  const shared = useResource<{ data: ReviewContext }>(query.size ? `/companies/${company.id}/builders/${builderId}/context?${query}` : null);
  const profile = result.data?.data, context = shared.data?.data;
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function save() {
    if (!profile) return;
    setBusy(true); setError("");
    try {
      await apiClient(`/companies/${company.id}/saved-talent/${builderId}`, { method: profile.saved ? "DELETE" : "PUT" });
      result.setData({ data: { ...profile, saved: !profile.saved } });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save builder."); }
    finally { setBusy(false); }
  }
  async function message() {
    setBusy(true); setError("");
    try {
      const response = await apiClient(`/companies/${company.id}/conversations`, { method: "POST", body: JSON.stringify({ builderId }) });
      router.push("/company/messages?conversation=" + response.data.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start conversation."); }
    finally { setBusy(false); }
  }
  return { company, base, profile, context, query: query.toString(), snapshot: params.get("snapshot") === "1", result, shared, busy, error, save, message };
}
