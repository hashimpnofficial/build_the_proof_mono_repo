"use client";
import { useEffect, useMemo, useState } from "react";
import { apiClient, getAccessToken, getRefreshToken, refreshAccessToken } from "./api/client";
import { keepIfUnchanged } from "./keep-if-unchanged";
import type {
  CompanyApplicationDto,
  CompanyDto,
  InviteDto,
  MemberDto,
  OfficeDto,
  OpportunityDto,
  PublicProofDto,
  SkillCategoryDto,
  SkillDto,
  StageCounts,
  User,
  } from "@/types";

export interface AppData {
  company: CompanyDto | null;
  offices: OfficeDto[];
  members: MemberDto[];
  invites: InviteDto[];
  opportunities: OpportunityDto[];
  applications: CompanyApplicationDto[];
  skillCategories: SkillCategoryDto[];
  skills: SkillDto[];
}

export const emptyAppData: AppData = {
  company: null,
  offices: [],
  members: [],
  invites: [],
  opportunities: [],
  applications: [],
  skillCategories: [],
  skills: [],
};

interface MeResponse {
  id: string;
  email: string;
  displayName: string;
  role: "BUILDER" | "MENTOR" | "PARTNER" | "COMPANY_USER";
  status: string;
  onboardingStep?: number;
  onboardingCompletedAt?: string | null;
}

// The frontend's role vocabulary predates the real backend's PlatformRole
// enum â€” this is the one place that translation has to happen, since every
// workspace guard (WrongWorkspace) compares against the frontend's strings.
const PLATFORM_ROLE_TO_FRONTEND_ROLE: Record<MeResponse["role"], User["role"]> = {
  BUILDER: "user",
  MENTOR: "mentor",
  PARTNER: "partner",
  COMPANY_USER: "company",
};

// The backend's /auth/me response (MeDto) is a thin identity record â€” it has
// none of the display fields (name/initials/headline/...) this frontend's
// User type expects, because those live on the Company entity, not on the
// bare platform user.
function toUserProfile(me: MeResponse): User {
  const initials = me.displayName
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";
  return {
    id: me.id,
    onboardingStep: me.onboardingStep,
    onboardingCompletedAt: me.onboardingCompletedAt,
    username: me.email.split("@")[0] ?? me.id,
    name: me.displayName,
    initials,
    headline: "",
    bio: "",
    location: "",
    categories: [],
    skills: [],
    proofCount: 0,
    certificateCount: 0,
    email: me.email,
    role: PLATFORM_ROLE_TO_FRONTEND_ROLE[me.role],
  };
}

export function useAuthProfile() {
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;

    // `background` polls only keep the token fresh: they must never replace an unchanged profile
    // (that re-runs every effect keyed on it and unmounts the page, wiping unsaved forms) and must
    // not turn a passing network error into a full-screen failure.
    const fetchProfile = async (background = false) => {
      try {
        if (!cancelled && !background) setError(null);
        // Restore the cookie session before loading the profile.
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
        const res = await apiClient('/auth/me');
        if (!cancelled) setProfile((previous) => keepIfUnchanged(previous, toUserProfile(res.data)));
      } catch (e) {
        if (!cancelled && !background) setError(e instanceof Error ? e.message : 'Could not restore your session. Please retry.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchProfile();

    const interval = setInterval(() => void fetchProfile(true), 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [revision]);

  return { firebaseUser: profile, profile, loading, error, retry: () => { setLoading(true); setRevision(n => n + 1); } };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- stub until ticket 101's company-branding PATCH is wired up
export async function updateUserProfile(_userId: string, _updates: Partial<User>): Promise<void> {
  throw new Error("Saving a company profile isn't available yet.");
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
        const companiesRes = await apiClient('/companies?limit=1').catch(() => ({ data: [] }));
        const company: CompanyDto | null = companiesRes.data?.[0] ?? null;

        if (!company) {
          setData({ ...emptyAppData });
          return;
        }

        const companyId = company.id;
        const [officesRes, membersRes, invitesRes, opportunitiesRes, applicationsRes, categoriesRes, skillsRes] = await Promise.allSettled([
          apiClient(`/companies/${companyId}/offices`).catch(() => ({ data: [] })),
          apiClient(`/companies/${companyId}/members`).catch(() => ({ data: [] })),
          apiClient(`/companies/${companyId}/invites`).catch(() => ({ data: [] })),
          apiClient(`/companies/${companyId}/opportunities?limit=50`).catch(() => ({ data: [] })),
          apiClient(`/companies/${companyId}/applications?limit=50`).catch(() => ({ data: [] })),
          apiClient('/skill-categories').catch(() => ({ data: [] })),
          apiClient('/skills?limit=100').catch(() => ({ data: [] })),
        ]);

        const unwrap = <T,>(res: PromiseSettledResult<{ data: T }>, fallback: T): T =>
          res.status === 'fulfilled' ? res.value.data : fallback;

        setData({
          company,
          offices: unwrap(officesRes, []),
          members: unwrap(membersRes, []),
          invites: unwrap(invitesRes, []),
          opportunities: unwrap(opportunitiesRes, []),
          applications: unwrap(applicationsRes, []),
          skillCategories: unwrap(categoriesRes, []),
          skills: unwrap(skillsRes, []),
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

// --- Company ---

export interface CompanyFormInput {
  legalName: string;
  displayName: string;
  description?: string;
  website?: string;
  foundedYear?: number;
  industry?: string;
  sizeBand?: string;
}

export async function createCompany(input: CompanyFormInput): Promise<CompanyDto> {
  const res = await apiClient('/companies', { method: 'POST', body: JSON.stringify(input) });
  return res.data;
}

export async function updateCompany(companyId: string, input: Partial<CompanyFormInput> & { brandColor?: string }): Promise<CompanyDto> {
  const res = await apiClient(`/companies/${companyId}`, { method: 'PATCH', body: JSON.stringify(input) });
  return res.data;
}

export async function updateCareerPage(companyId: string, input: { careerHeadline?: string; careerAbout?: string; isCareerPageLive?: boolean }) {
  const res = await apiClient(`/companies/${companyId}/career-page`, { method: 'PATCH', body: JSON.stringify(input) });
  return res.data;
}

export async function uploadCompanyLogo(companyId: string, file: File) {
  const { data: { uploadUrl, objectId, uploadMethod, formData } } = await apiClient(`/companies/${companyId}/logo/upload-url`, {
    method: 'POST',
    body: JSON.stringify({ filename: file.name, mimeType: file.type || 'image/png', sizeBytes: file.size }),
  });
  
  if (uploadMethod === 'POST') {
    const body = new FormData();
    if (formData) {
      for (const [k, v] of Object.entries(formData)) {
        body.append(k, v as string);
      }
    }
    body.append('file', file);
    const response = await fetch(uploadUrl, { method: 'POST', body });
    if (!response.ok) throw new Error("Upload failed. Please try again.");
  } else {
    const response = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type || 'image/png' }, body: file });
    if (!response.ok) throw new Error("Upload failed. Please try again.");
  }
  
  const res = await apiClient(`/companies/${companyId}/logo/${objectId}/complete`, { method: 'POST' });
  return res.data as CompanyDto;
}

// --- Offices ---

export interface OfficeFormInput {
  label: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  region?: string;
  postalCode?: string;
  country: string;
  isPrimary?: boolean;
}

export async function createOffice(companyId: string, input: OfficeFormInput) {
  const res = await apiClient(`/companies/${companyId}/offices`, { method: 'POST', body: JSON.stringify(input) });
  return res.data as OfficeDto;
}

export async function updateOffice(companyId: string, officeId: string, input: Partial<OfficeFormInput>) {
  const res = await apiClient(`/companies/${companyId}/offices/${officeId}`, { method: 'PATCH', body: JSON.stringify(input) });
  return res.data as OfficeDto;
}

export async function deleteOffice(companyId: string, officeId: string) {
  await apiClient(`/companies/${companyId}/offices/${officeId}`, { method: 'DELETE' });
}

// --- Team & invites ---

export async function updateMemberRole(companyId: string, memberId: string, role: string) {
  const res = await apiClient(`/companies/${companyId}/members/${memberId}`, { method: 'PATCH', body: JSON.stringify({ role }) });
  return res.data as MemberDto;
}

export async function removeMember(companyId: string, memberId: string) {
  await apiClient(`/companies/${companyId}/members/${memberId}`, { method: 'DELETE' });
}

export async function transferOwnership(companyId: string, toUserId: string) {
  await apiClient(`/companies/${companyId}/transfer-ownership`, { method: 'POST', body: JSON.stringify({ toUserId }) });
}

export async function createInvite(companyId: string, email: string, role: string) {
  const res = await apiClient(`/companies/${companyId}/invites`, { method: 'POST', body: JSON.stringify({ email, role }) });
  return res.data as InviteDto;
}

export async function revokeInvite(companyId: string, inviteId: string) {
  await apiClient(`/companies/${companyId}/invites/${inviteId}`, { method: 'DELETE' });
}

// --- Verification ---

export interface OpportunityFormInput {
  title: string;
  description?: string;
  responsibilities?: string;
  requirements?: string;
  type: string;
  workMode: string;
  experienceLevel: string;
  officeId?: string;
  locationText?: string;
  skills?: { skillId: string; isRequired: boolean }[];
  compensationMin?: number;
  compensationMax?: number;
  compensationCurrency?: string;
  compensationPeriod?: string;
  headcount?: number;
  applicationDeadline?: string;
  skillCategoryId?: string;
  educationRequirement?: string;
}

export async function createOpportunity(companyId: string, input: OpportunityFormInput) {
  const res = await apiClient(`/companies/${companyId}/opportunities`, { method: 'POST', body: JSON.stringify(input) });
  return res.data as OpportunityDto;
}

export async function updateOpportunity(opportunityId: string, input: Partial<Omit<OpportunityFormInput, 'skills' | 'officeId' | 'locationText' | 'compensationMin' | 'compensationMax' | 'compensationCurrency' | 'compensationPeriod' | 'applicationDeadline' | 'skillCategoryId' | 'educationRequirement'>> & {officeId?:string|null;locationText?:string|null;compensationMin?:number|null;compensationMax?:number|null;compensationCurrency?:string|null;compensationPeriod?:string|null;applicationDeadline?:string|null;skillCategoryId?:string|null;educationRequirement?:string|null}) {
  const res = await apiClient(`/opportunities/${opportunityId}`, { method: 'PATCH', body: JSON.stringify(input) });
  return res.data as OpportunityDto;
}

export async function replaceOpportunitySkills(opportunityId: string, skills: { skillId: string; isRequired: boolean }[]) {
  const res = await apiClient(`/opportunities/${opportunityId}/skills`, { method: 'PUT', body: JSON.stringify({ skills }) });
  return res.data as OpportunityDto;
}

export async function deleteOpportunity(opportunityId: string) {
  await apiClient(`/opportunities/${opportunityId}`, { method: 'DELETE' });
}

export async function publishOpportunity(opportunityId: string) {
  const res = await apiClient(`/opportunities/${opportunityId}/publish`, { method: 'POST' });
  return res.data as OpportunityDto;
}

export async function closeOpportunity(opportunityId: string) {
  const res = await apiClient(`/opportunities/${opportunityId}/close`, { method: 'POST' });
  return res.data as OpportunityDto;
}

export async function archiveOpportunity(opportunityId: string) {
  const res = await apiClient(`/opportunities/${opportunityId}/archive`, { method: 'POST' });
  return res.data as OpportunityDto;
}

export async function restoreOpportunity(opportunityId: string) {
  const res = await apiClient(`/opportunities/${opportunityId}/restore`, { method: 'POST' });
  return res.data as OpportunityDto;
}

export async function duplicateOpportunity(opportunityId: string) {
  const res = await apiClient(`/opportunities/${opportunityId}/duplicate`, { method: 'POST' });
  return res.data as OpportunityDto;
}

// --- Applications (company side) ---

export async function listCompanyApplications(companyId: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  const res = await apiClient(`/companies/${companyId}/applications${query ? `?${query}` : ""}`);
  return res.data as CompanyApplicationDto[];
}

export async function getStageCounts(companyId: string, opportunityId?: string) {
  const query = opportunityId ? `?opportunityId=${opportunityId}` : "";
  const res = await apiClient(`/companies/${companyId}/applications/stage-counts${query}`);
  return res.data as StageCounts;
}

export async function getStageCountsByRole(companyId: string) {
  const res = await apiClient(`/companies/${companyId}/applications/stage-counts-by-role`);
  return res.data as Record<string, StageCounts>;
}

export async function updateApplicationStage(applicationId: string, toStage: string, expectedUpdatedAt: string, note?: string) {
  const res = await apiClient(`/applications/${applicationId}/stage`, { method: 'POST', body: JSON.stringify({ toStage, expectedUpdatedAt, note }) });
  return res.data as CompanyApplicationDto;
}

export async function rejectApplication(applicationId: string, reason: string, expectedUpdatedAt: string, candidateMessage?: string) {
  const res = await apiClient(`/applications/${applicationId}/reject`, { method: 'POST', body: JSON.stringify({ reason, expectedUpdatedAt, candidateMessage }) });
  return res.data as CompanyApplicationDto;
}

export async function updateApplicationNotes(applicationId: string, internalNote: string) {
  const res = await apiClient(`/applications/${applicationId}/notes`, { method: 'PATCH', body: JSON.stringify({ internalNote }) });
  return res.data as CompanyApplicationDto;
}

// --- Talent discovery (public proof directory, browsed from the company workspace) ---

export interface ListTalentProofsParams {
  q?: string;
  skillCategorySlug?: string;
  skillSlug?: string;
  sort?: 'verifiedAt' | 'views';
  cursor?: string;
  limit?: number;
}

export async function listTalentProofs(params: ListTalentProofsParams = {}) {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.skillCategorySlug) query.set('skillCategorySlug', params.skillCategorySlug);
  if (params.skillSlug) query.set('skillSlug', params.skillSlug);
  query.set('sort', params.sort ?? 'verifiedAt');
  query.set('limit', String(params.limit ?? 20));
  if (params.cursor) query.set('cursor', params.cursor);

  const res = await apiClient(`/public/proofs?${query.toString()}`);
  return { items: res.data as PublicProofDto[], hasMore: res.meta?.hasMore ?? false, nextCursor: res.meta?.nextCursor ?? null };
}

// INTERVIEWS & PROFILES (Added for Interview feature)
export async function scheduleInterview(applicationId: string, data: { scheduledAt: string; durationMinutes: number; type: string; location?: string; notes?: string }) {
  const res = await apiClient(`/applications/${applicationId}/interviews`, { method: 'POST', body: JSON.stringify(data) });
  return res.data;
}

export async function updateInterview(applicationId: string, interviewId: string, data: Record<string, unknown>) {
  const res = await apiClient(`/applications/${applicationId}/interviews/${interviewId}`, { method: 'PATCH', body: JSON.stringify(data) });
  return res.data;
}

export async function cancelInterview(applicationId: string, interviewId: string) {
  const res = await apiClient(`/applications/${applicationId}/interviews/${interviewId}`, { method: 'DELETE' });
  return res.data;
}

export async function getApplicantProfile(applicationId: string) {
  const res = await apiClient(`/applications/${applicationId}/applicant-profile`);
  return res.data;
}
