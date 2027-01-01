"use client";
import type { WebsiteAnswer } from '@/lib/proof-canvas';
import { uploadMedia } from "./media-upload";
import { usePathname } from 'next/navigation';

import { useEffect, useMemo, useState } from "react";
import { apiClient, ApiError, getAccessToken, getRefreshToken, refreshAccessToken } from "./api/client";
import { keepIfUnchanged } from "./keep-if-unchanged";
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
  role: "BUILDER" | "MENTOR" | "PARTNER" | "COMPANY_USER";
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
};

interface BuilderProfileResponse {
  id: string;
  username: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  avatarObjectId: string | null;
  avatarUrl?:string|null;
  skills?:{name:string;id:string;slug:string}[];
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
    skills: builderProfile?.skills?.map(s=>s.name)??[],
    avatarUrl:builderProfile?.avatarUrl??null,
    proofCount: 0,
    certificateCount: 0,
    email: me.email,
    phone: builderProfile?.phone ?? undefined,
    role: PLATFORM_ROLE_TO_FRONTEND_ROLE[me.role],
  };
}

export const AVATAR_CHANGED_EVENT = 'btp:avatar-changed';

export function useAuthProfile() {
  const [profile, setProfile] = useState<User | null>(null);
  const [hasBuilderProfile, setHasBuilderProfile] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error,setError]=useState<string|null>(null);
  const [revision, setRevision] = useState(0);

  // The settings photo card announces a new or removed photo so the header updates without a reload.
  useEffect(() => {
    const onAvatar = (event: Event) => {
      const url = (event as CustomEvent<{ url: string | null }>).detail?.url ?? undefined;
      setProfile((previous) => (previous ? { ...previous, avatarUrl: url } : previous));
    };
    window.addEventListener(AVATAR_CHANGED_EVENT, onAvatar);
    return () => window.removeEventListener(AVATAR_CHANGED_EVENT, onAvatar);
  }, []);

  useEffect(() => {
    let cancelled = false;

    // `background` polls only keep the token fresh: they must never replace an unchanged profile
    // (that re-renders everything keyed on it) and a passing network error must not clear the
    // profile and replace the whole app with an error screen while someone is mid-edit.
    const fetchProfile = async (background = false) => {
      try {
      if (!background) setError(null);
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
        const me = await apiClient('/auth/me');
        const builderProfileRes = await apiClient('/builder-profile').catch(error=>{if(error instanceof ApiError && error.status===404)return {data:null};throw error;});
        if (!cancelled) {
          setProfile((previous) => keepIfUnchanged(previous, toUserProfile(me.data, builderProfileRes.data)));
          setHasBuilderProfile(Boolean(builderProfileRes.data));
        }
      } catch(error) {
        if (!cancelled && !background) {setProfile(null);setError(error instanceof Error?error.message:"Could not load your account.");}
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchProfile();

    // Poll every 5 minutes just to keep token fresh if active
    const interval = setInterval(() => void fetchProfile(true), 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [revision]);

  return { profile, hasBuilderProfile, loading, error, retry: () => { setLoading(true); setRevision(n => n + 1); } };
}

export function useAppData(uid: string | null) {
  const pathname=usePathname();
  const recent=pathname.endsWith("/dashboard")||pathname.endsWith("/user");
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
        const [categoriesRes, skillsRes, templatesRes, proofsRes, applicationsRes] = await Promise.all([
          apiClient('/skill-categories'),
          listAllSkills().then(data => ({ data })),
          // GET /proof-templates responds with a bare array, not the {data:...} envelope every other endpoint uses.
          apiClient('/proof-templates'),
          recent ? apiClient('/proofs?limit=6') : Promise.resolve({data:[]}),
          Promise.resolve({data:[]}),
        ]);

        const unwrap = <T,>(res: {data:T}, fallback:T):T=>res.data??fallback;

        const loadedProofs = unwrap(proofsRes, []);
        setData({
          skillCategories: unwrap(categoriesRes, []),
          skills: unwrap(skillsRes, []),
          proofTemplates: templatesRes,
          proofs: loadedProofs,
          applications: unwrap(applicationsRes, []),
        });
      } catch (failure) {
        setData({
          skillCategories: [],
          skills: [],
          proofTemplates: [],
          proofs: [],
          applications: [],
        });
        setError(failure instanceof Error?failure.message:"Could not load your workspace.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [uid,recent]);

  return useMemo(() => ({ data, loading, error }), [data, loading, error]);
}

// --- Skills ---

/** Every active skill. Builders add their own, so the list outgrows one 100-row page. */
export async function listAllSkills(): Promise<SkillDto[]> {
  const skills: SkillDto[] = [];
  let cursor: string | null = null;
  do {
    const res: { data: SkillDto[]; meta?: { nextCursor?: string | null } } =
      await apiClient('/skills?limit=100' + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''));
    skills.push(...res.data);
    cursor = res.meta?.nextCursor ?? null;
  } while (cursor);
  return skills;
}

/** Adds a skill the list lacks, or returns the existing one with that name (any case). */
export async function createSkill(name: string, categoryId: string): Promise<SkillDto> {
  const res = await apiClient('/skills', { method: 'POST', body: JSON.stringify({ name, categoryId }) });
  return res.data;
}

/** Adds a field (category) the list lacks, or returns the existing one with that name in any case or spacing. */
export async function createSkillCategory(name: string): Promise<SkillCategoryDto> {
  const res = await apiClient('/skill-categories', { method: 'POST', body: JSON.stringify({ name }) });
  return res.data;
}

// --- Proofs ---

export interface ProofFormInput {
  proofType?: string; clientType?: string; clientName?: string; showClientName?: boolean; durationText?: string;
  approach?: string; solution?: string; keyOutcomes?: string; methods?: string;
  visibility?: "PUBLIC" | "UNLISTED" | "PRIVATE";
  title: string;
  summary: string;
  description: string;
  skillCategoryId?: string|null;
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
  /** An uploaded image used only as the cover. */
  coverObjectId?: string | null;
  sourceChallengeId?: string | null;
  sourceChallengeTag?: string | null;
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

/** How far a linked website is, or a new picture of it. Null when the server takes no pictures. */
export async function getWebsite(url: string, refresh = false): Promise<WebsiteAnswer | null> {
  const res = await apiClient('/website-previews', { method: 'POST', body: JSON.stringify({ url, refresh }) });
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

export async function uploadProofFile(proofId:string,file:File,metadata?:{label?:string;description?:string;presentation?:string}) {
  const completed=await uploadMedia(`/proofs/${proofId}/files`,file,metadata);
  return {name:file.name,type:file.type,size:file.size,objectId:completed.data.objectId,url:completed.data.url as string|null,expiresAt:completed.data.expiresAt as string,evidence:completed.data};
}
export async function uploadAvatar(file:File){return uploadMedia('/builder-profile/avatar',file);}
export async function removeAvatar(){return apiClient('/builder-profile/avatar',{method:'DELETE'});}
export async function updateEvidence(proofId:string,fileId:string,label:string){return apiClient(`/proofs/${proofId}/files/${fileId}`,{method:'PATCH',body:JSON.stringify({label})});}

export async function addEvidenceLink(proofId: string, url: string, label?: string, metadata?:{description?:string;presentation?:string}) {
  const res = await apiClient(`/proofs/${proofId}/links`, { method: 'POST', body: JSON.stringify({ url, label,...metadata }) });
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
    const uploaded = await fetch(uploadUrl, { method: 'POST', body });
    if (!uploaded.ok) throw new Error('Upload failed. Please try again.');
  } else {
    const uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/pdf' },
      body: file
    });
    if (!uploaded.ok) throw new Error('Upload failed. Please try again.');
  }

  await apiClient(`/builder-profile/resume/${objectId}/complete`, { method: 'POST' });

  const { data: { url } } = await apiClient(`/builder-profile/resume`, { method: 'GET' });
  return url;
}

// --- Builder profile ---

export async function createBuilderProfile(input: { username: string; headline?: string; bio?: string; location?: string; phone?: string; primarySkillCategoryId?: string }) {
  const res = await apiClient('/builder-profile', { method: 'POST', body: JSON.stringify(input) });
  return res.data;
}

export async function updateUserProfile(updates: { username?: string; headline?: string; bio?: string; location?: string; phone?: string; allowMessages?: boolean; primarySkillCategoryId?: string }) {
  return apiClient('/builder-profile', { method: 'PATCH', body: JSON.stringify(updates) });
}

export async function setBuilderSkills(skillIds: string[]) {
  return apiClient('/builder-profile/skills', { method: 'PUT', body: JSON.stringify({ skillIds }) });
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

export async function applyToOpportunity(opportunityId: string, input: { coverNote?: string; proofIds?: string[]; shareConsent?:boolean }) {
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
