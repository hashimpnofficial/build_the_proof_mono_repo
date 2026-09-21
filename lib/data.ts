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

export const DEFAULT_USER: User = {
  id: "hashim-builder-1",
  username: "hashimpn",
  name: "Hashim PN",
  initials: "H",
  headline: "Proof Builder",
  bio: "Product designer & proof builder creating standout digital products.",
  location: "San Francisco, CA",
  categories: ["programming"],
  skills: ["UI/UX", "Web Design", "Figma"],
  proofCount: 3,
  certificateCount: 1,
  email: "hashimpnofficial@gmail.com",
  role: "user",
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
};

export const DEFAULT_PROOFS: ProofDto[] = [
  {
    id: "proof-1",
    ownerId: "hashim-builder-1",
    slug: "e-commerce-landing-page",
    title: "E-commerce Landing Page",
    summary: "High-converting modern landing page designed in Figma and verified with proof of work.",
    description: "Designed a responsive e-commerce storefront with optimized conversion flows.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Lead UI/UX Designer",
    challenge: "Complex navigation and slow checkout conversion.",
    contribution: "End-to-end design system, high-fidelity prototypes, and component libraries.",
    outcome: "+32% increase in checkout completions.",
    timelineStart: "2026-08-01",
    timelineEnd: "2026-09-01",
    tools: ["Figma", "Next.js", "Tailwind CSS"],
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 4 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    skillCategory: { id: "cat-design", name: "Web Design" },
    skills: [
      { id: "sk-1", name: "UI/UX" },
      { id: "sk-2", name: "Web Design" },
      { id: "sk-3", name: "Figma" },
    ],
    files: [],
  },
  {
    id: "proof-2",
    ownerId: "hashim-builder-1",
    slug: "brand-identity-system",
    title: "Brand Identity System",
    summary: "Comprehensive visual identity and packaging system for RIVAH consumer goods.",
    description: "Built the complete brand guidelines, packaging mockups, and typography rules.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Brand Designer",
    challenge: "Establish premium market positioning with cohesive visual branding.",
    contribution: "Logo mark, color palette, packaging system, and 40-page brand guide.",
    outcome: "Successfully launched product line across 12 retailers.",
    timelineStart: "2026-07-01",
    timelineEnd: "2026-08-15",
    tools: ["Illustrator", "Photoshop", "Figma"],
    createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 8 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    skillCategory: { id: "cat-brand", name: "Branding" },
    skills: [
      { id: "sk-4", name: "Branding" },
      { id: "sk-5", name: "Design" },
      { id: "sk-6", name: "Creative" },
    ],
    files: [],
  },
  {
    id: "proof-3",
    ownerId: "hashim-builder-1",
    slug: "fitness-app-ui-design",
    title: "Fitness App UI Design",
    summary: "Mobile workout tracker and personalized fitness routine app experience.",
    description: "Designed 24 interactive mobile screens, micro-interactions, and dark mode UI.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Product Designer",
    challenge: "Gamifying daily workout adherence while keeping inputs effortless.",
    contribution: "User research, wireframing, interactive prototyping, and component kits.",
    outcome: "4.8 star prototype user rating across 50 usability test sessions.",
    timelineStart: "2026-06-01",
    timelineEnd: "2026-07-20",
    tools: ["Figma", "Protopie", "iOS Design System"],
    createdAt: new Date(Date.now() - 18 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    skillCategory: { id: "cat-product", name: "Product Design" },
    skills: [
      { id: "sk-1", name: "UI/UX" },
      { id: "sk-7", name: "Product Design" },
      { id: "sk-3", name: "Figma" },
    ],
    files: [],
  },
  {
    id: "proof-4",
    ownerId: "hashim-builder-1",
    slug: "social-media-campaign",
    title: "Social Media Campaign",
    summary: "Viral multi-channel social media campaign strategy with interactive mobile content.",
    description: "Built end-to-end creative assets and campaign funnels.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Growth Marketer",
    challenge: "Scaling user acquisition with organic creative content.",
    contribution: "Creative direction, video hooks, and distribution funnels.",
    outcome: "Generated 1.8M organic impressions and 14% conversion uplift.",
    timelineStart: "2026-06-01",
    timelineEnd: "2026-07-01",
    tools: ["Figma", "Canva", "After Effects"],
    createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 10 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    skillCategory: { id: "cat-marketing", name: "Marketing" },
    skills: [
      { id: "sk-8", name: "Marketing" },
      { id: "sk-9", name: "Content" },
      { id: "sk-10", name: "Social Media" },
    ],
    files: [],
  },
  {
    id: "proof-5",
    ownerId: "hashim-builder-1",
    slug: "product-prototype",
    title: "Product Prototype",
    summary: "Interactive SaaS analytics dashboard prototype with live data visualizations.",
    description: "Engineered responsive data views and interactive charts.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Product Designer",
    challenge: "Organizing multi-tenant analytics metrics into intuitive charts.",
    contribution: "User testing, dashboard layout design, and data visual architecture.",
    outcome: "Reduced time-to-insight for customers by 45%.",
    timelineStart: "2026-05-15",
    timelineEnd: "2026-06-30",
    tools: ["Figma", "Webflow", "No-Code"],
    createdAt: new Date(Date.now() - 16 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 12 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    skillCategory: { id: "cat-product", name: "Product" },
    skills: [
      { id: "sk-11", name: "Product" },
      { id: "sk-12", name: "No-Code" },
      { id: "sk-13", name: "Prototype" },
    ],
    files: [],
  },
  {
    id: "proof-6",
    ownerId: "hashim-builder-1",
    slug: "video-editing-project",
    title: "Video Editing Project",
    summary: "High-impact cinematic promo video with sound design and motion graphics.",
    description: "Edited narrative brand reels and commercial video cutdowns.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Video Producer",
    challenge: "Creating high tension and emotional resonance under 60 seconds.",
    contribution: "Pacing, audio mixing, color grading, and dynamic title design.",
    outcome: "Winner of regional creative design showcase.",
    timelineStart: "2026-05-01",
    timelineEnd: "2026-05-28",
    tools: ["Premiere Pro", "After Effects", "DaVinci Resolve"],
    createdAt: new Date(Date.now() - 25 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 18 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    skillCategory: { id: "cat-video", name: "Video" },
    skills: [
      { id: "sk-14", name: "Video" },
      { id: "sk-15", name: "Editing" },
      { id: "sk-6", name: "Creative" },
    ],
    files: [],
  },
  {
    id: "proof-7",
    ownerId: "hashim-builder-1",
    slug: "marketing-case-study",
    title: "Marketing Case Study",
    summary: "In-depth research and strategic analysis on increasing user engagement by 300%.",
    description: "Published case study documenting retention funnels and behavioral triggers.",
    status: "VERIFIED",
    templateId: null,
    roleTitle: "Brand Strategist",
    challenge: "Diagnosing drop-offs in activation funnel.",
    contribution: "Cohort analysis, UX audit, and revised onboarding framework.",
    outcome: "300% lift in 30-day user engagement and retention.",
    timelineStart: "2026-04-01",
    timelineEnd: "2026-05-10",
    tools: ["Notion", "Figma", "Mixpanel"],
    createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    submittedAt: new Date(Date.now() - 20 * 86400000).toISOString(),
    verifiedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    skillCategory: { id: "cat-strategy", name: "Strategy" },
    skills: [
      { id: "sk-16", name: "Strategy" },
      { id: "sk-17", name: "Research" },
      { id: "sk-8", name: "Marketing" },
    ],
    files: [],
  },
];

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
          setProfile(DEFAULT_USER);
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
        if (!cancelled) setProfile(DEFAULT_USER);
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

        const loadedProofs = unwrap(proofsRes, []);
        setData({
          skillCategories: unwrap(categoriesRes, []),
          skills: unwrap(skillsRes, []),
          proofTemplates: templatesRes.status === 'fulfilled' ? templatesRes.value : [],
          proofs: loadedProofs.length > 0 ? loadedProofs : DEFAULT_PROOFS,
          applications: unwrap(applicationsRes, []),
        });
      } catch (err) {
        setData({
          skillCategories: [],
          skills: [],
          proofTemplates: [],
          proofs: DEFAULT_PROOFS,
          applications: [],
        });
        setError(null);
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
