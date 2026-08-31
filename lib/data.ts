"use client";
import { useEffect, useMemo, useState } from "react";
import { apiClient, getAccessToken, getRefreshToken, refreshAccessToken } from "./api/client";
import type {
  BuilderApplicationDto,
  ProofDto,
  ProofTemplateDto,
  PublicOpportunityDto,
  SkillCategoryDto,
  SkillDto,
  User,
  ProofBlock,
} from "@/types";

export interface AppData {
  skillCategories: SkillCategoryDto[];
  skills: SkillDto[];
  proofTemplates: ProofTemplateDto[];
  proofs: ProofDto[];
  applications: BuilderApplicationDto[];
}

export const emptyAppData: AppData = {
  skillCategories: [],
  skills: [],
  proofTemplates: [],
  proofs: [],
  applications: [],
};

interface MeResponse {
  id: string;
  email: string;
  displayName: string;
  role: "BUILDER" | "MENTOR" | "PARTNER" | "COMPANY_USER" | "ADMIN";
  status: string;
}

// The frontend's role vocabulary predates the real backend's PlatformRole
// enum — this is the one place that translation has to happen, since every
// workspace guard (WrongWorkspace) compares against the frontend's strings.
const PLATFORM_ROLE_TO_FRONTEND_ROLE: Record<MeResponse["role"], User["role"]> = {
  BUILDER: "user",
  MENTOR: "mentor",
  PARTNER: "partner",
  COMPANY_USER: "company",
  ADMIN: "admin",
};

interface BuilderProfileResponse {
  id: string;
  username: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  avatarObjectId: string | null;
  resumeObjectId: string | null;
  showEmail: boolean;
  showPhone: boolean;
  visibility: "PUBLIC" | "COMPANY_ONLY" | "PRIVATE";
}

// /auth/me (MeDto) is a thin identity record with none of the display fields
// (name/initials/headline/...) this frontend expects — those live on
// BuilderProfile, fetched separately and merged in below.
function toUserProfile(me: MeResponse, builderProfile: BuilderProfileResponse | null): User {
  const initials = me.displayName
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";
  return {
    id: me.id,
    username: builderProfile?.username ?? me.email.split("@")[0] ?? me.id,
    name: me.displayName,
    initials,
    headline: builderProfile?.headline ?? "",
    bio: builderProfile?.bio ?? "",
    location: builderProfile?.location ?? "",
    categories: [],
    skills: [],
    proofCount: 0,
    certificateCount: 0,
    email: me.email,
    phone: builderProfile?.phone ?? undefined,
    role: PLATFORM_ROLE_TO_FRONTEND_ROLE[me.role],
  };
}

export function useAuthProfile() {
  const [profile, setProfile] = useState<User | null>(null);
  const [hasBuilderProfile, setHasBuilderProfile] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async () => {
      // A page load starts with no in-memory access token — restore the
      // session from the persisted refresh token before giving up on it.
      if (!getAccessToken() && getRefreshToken()) {
        await refreshAccessToken();
      }
      if (!getAccessToken()) {
        if (!cancelled) {
          setProfile(null);
          setLoading(false);
        }
        return;
      }
      try {
        const me = await apiClient('/auth/me');
        const builderProfileRes = await apiClient('/builder-profile').catch(() => ({ data: null }));
        if (!cancelled) {
          setProfile(toUserProfile(me.data, builderProfileRes.data));
          setHasBuilderProfile(Boolean(builderProfileRes.data));
        }
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchProfile();

    // Poll every 5 minutes just to keep token fresh if active
    const interval = setInterval(fetchProfile, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return { firebaseUser: profile, profile, hasBuilderProfile, loading };
}

export function useAppData(uid: string | null) {
  const [data, setData] = useState<AppData>(emptyAppData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      setData(emptyAppData);
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        setLoading(true);
        const [categoriesRes, skillsRes, templatesRes, proofsRes, applicationsRes] = await Promise.allSettled([
          apiClient('/skill-categories').catch(() => ({ data: [] })),
          apiClient('/skills?limit=100').catch(() => ({ data: [] })),
          // GET /proof-templates responds with a bare array, not the {data:...} envelope every other endpoint uses.
          apiClient('/proof-templates').catch(() => []),
          apiClient('/proofs?limit=50').catch(() => ({ data: [] })),
          apiClient('/applications?limit=50').catch(() => ({ data: [] })),
        ]);

        const unwrap = <T,>(res: PromiseSettledResult<{ data: T }>, fallback: T): T =>
          res.status === 'fulfilled' ? res.value.data : fallback;

        setData({
          skillCategories: unwrap(categoriesRes, []),
          skills: unwrap(skillsRes, []),
          proofTemplates: templatesRes.status === 'fulfilled' ? templatesRes.value : [],
          proofs: unwrap(proofsRes, []),
          applications: unwrap(applicationsRes, []),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [uid]);

  return useMemo(() => ({ data, loading, error }), [data, loading, error]);
}

// --- Proofs ---

export interface ProofFormInput {
  title: string;
  summary: string;
  description: string;
  skillCategoryId: string;
  skillIds: string[];
  templateId?: string;
  roleTitle?: string;
  challenge?: string;
  contribution?: string;
  outcome?: string;
  timelineStart?: string;
  timelineEnd?: string;
  tools?: string[];
  contentBlocks?: ProofBlock[];
}

export async function createProof(input: ProofFormInput): Promise<ProofDto> {
  const res = await apiClient('/proofs', { method: 'POST', body: JSON.stringify(input) });
  return res.data;
}

export async function updateProof(proofId: string, input: Partial<ProofFormInput>): Promise<ProofDto> {
  const res = await apiClient(`/proofs/${proofId}`, { method: 'PATCH', body: JSON.stringify(input) });
  return res.data;
}

export async function deleteProof(proofId: string): Promise<void> {
  await apiClient(`/proofs/${proofId}`, { method: 'DELETE' });
}

export async function getProof(proofId: string): Promise<ProofDto> {
  const res = await apiClient(`/proofs/${proofId}`);
  return res.data;
}

export async function submitProofForReview(proofId: string): Promise<ProofDto> {
  const res = await apiClient(`/proofs/${proofId}/submit`, { method: 'POST' });
  return res.data;
}

export async function archiveProof(proofId: string) {
  const res = await apiClient(`/proofs/${proofId}/archive`, { method: 'POST' });
  return res.data;
}

export async function restoreProof(proofId: string) {
  const res = await apiClient(`/proofs/${proofId}/restore`, { method: 'POST' });
  return res.data;
}

export async function getProofHistory(proofId: string) {
  const res = await apiClient(`/proofs/${proofId}/history`);
  return res.data;
}

export async function getProofAnalytics(proofId: string) {
  const res = await apiClient(`/proofs/${proofId}/analytics`);
  return res.data;
}

export async function getAnalyticsSummary() {
  const res = await apiClient(`/proofs/analytics/summary`);
  return res.data;
}

// --- Evidence ---

export async function uploadProofFile(proofId: string, file: File) {
  const { data: { uploadUrl, objectId, uploadMethod, formData } } = await apiClient(`/proofs/${proofId}/files/upload-url`, {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size
    })
  });

  if (uploadMethod === 'POST') {
    const body = new FormData();
    if (formData) {
      for (const [k, v] of Object.entries(formData)) {
        body.append(k, v as string);
      }
    }
    body.append('file', file);
    await fetch(uploadUrl, { method: 'POST', body });
  } else {
    await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file
    });
  }

  await apiClient(`/proofs/${proofId}/files/${objectId}/complete`, { method: 'POST' });

  return { name: file.name, type: file.type || "File", size: file.size, objectId };
}

export async function addEvidenceLink(proofId: string, url: string, label?: string) {
  const res = await apiClient(`/proofs/${proofId}/links`, { method: 'POST', body: JSON.stringify({ url, label }) });
  return res.data;
}

export async function removeEvidence(proofId: string, fileId: string) {
  await apiClient(`/proofs/${proofId}/files/${fileId}`, { method: 'DELETE' });
}

export async function reorderEvidence(proofId: string, fileIds: string[]) {
  await apiClient(`/proofs/${proofId}/files/order`, { method: 'PATCH', body: JSON.stringify({ fileIds }) });
}

// --- Resume ---

export async function uploadResume(file: File) {
  const { data: { uploadUrl, objectId, uploadMethod, formData } } = await apiClient(`/builder-profile/resume/upload-url`, {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || 'application/pdf',
      sizeBytes: file.size
    })
  });

  if (uploadMethod === 'POST') {
    const body = new FormData();
    if (formData) {
      for (const [k, v] of Object.entries(formData)) {
        body.append(k, v as string);
      }
    }
    body.append('file', file);
    await fetch(uploadUrl, { method: 'POST', body });
  } else {
    await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/pdf' },
      body: file
    });
  }

  await apiClient(`/builder-profile/resume/${objectId}/complete`, { method: 'POST' });

  const { data: { url } } = await apiClient(`/builder-profile/resume`, { method: 'GET' });
  return url;
}

// --- Builder profile ---

export async function createBuilderProfile(input: { username: string; headline?: string; bio?: string; location?: string; phone?: string }) {
  const res = await apiClient('/builder-profile', { method: 'POST', body: JSON.stringify(input) });
  return res.data;
}

export async function updateUserProfile(updates: { username?: string; headline?: string; bio?: string; location?: string; phone?: string }) {
  return apiClient('/builder-profile', { method: 'PATCH', body: JSON.stringify(updates) });
}

export async function getProfileStrength() {
  const res = await apiClient('/builder-profile/strength');
  return res.data;
}

// --- Applications (builder side) ---

export async function listMyApplications(): Promise<BuilderApplicationDto[]> {
  const res = await apiClient('/applications?limit=100');
  return res.data;
}

export async function getApplication(applicationId: string): Promise<BuilderApplicationDto> {
  const res = await apiClient(`/applications/${applicationId}`);
  return res.data;
}

export async function applyToOpportunity(opportunityId: string, input: { coverNote?: string; proofIds?: string[] }) {
  const res = await apiClient(`/opportunities/${opportunityId}/applications`, { method: 'POST', body: JSON.stringify(input) });
  return res.data;
}

export async function withdrawApplication(applicationId: string) {
  await apiClient(`/applications/${applicationId}/withdraw`, { method: 'POST' });
}

export async function attachProofsToApplication(applicationId: string, proofIds: string[]) {
  await apiClient(`/applications/${applicationId}/proofs`, { method: 'POST', body: JSON.stringify({ proofIds }) });
}

export async function detachProofFromApplication(applicationId: string, attachmentId: string) {
  await apiClient(`/applications/${applicationId}/proofs/${attachmentId}`, { method: 'DELETE' });
}

// --- Public opportunity browsing ---

export async function listPublicOpportunities(params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await apiClient(`/public/opportunities${query ? `?${query}` : ""}`);
  return res as { data: PublicOpportunityDto[]; meta: { nextCursor: string | null; hasMore: boolean } };
}

export async function getPublicOpportunity(companySlug: string, slug: string) {
  const res = await apiClient(`/public/companies/${companySlug}/opportunities/${slug}`);
  return res.data;
}
