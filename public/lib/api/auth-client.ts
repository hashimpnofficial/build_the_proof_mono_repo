import { ApiError, publicApiClient } from "./client";

// The signup wizard is a single, short-lived flow: register, then a couple
// more authenticated calls using the token it just received, then a redirect
// to the target app (which has its own, separate login/session handling —
// see proof-builder's and company's lib/api/client.ts). No token persistence
// is needed here.
async function authedApiClient(endpoint: string, accessToken: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  return publicApiClient(endpoint, { ...options, headers });
}

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
  role: "BUILDER" | "COMPANY_USER";
}

export async function registerAccount(input: RegisterInput): Promise<{ accessToken: string }> {
  const res = await publicApiClient("/auth/register", { method: "POST", body: JSON.stringify(input) });
  return res.data;
}

export interface SurveyInput {
  heardAboutSource: "SEARCH_ENGINE" | "SOCIAL_MEDIA" | "FRIEND_REFERRAL" | "COLLEGE_UNIVERSITY" | "JOB_BOARD" | "BLOG_ARTICLE" | "OTHER";
  heardAboutOther?: string;
}

/** Signs in with an email and password. The API sets the session cookie both workspaces read. */
export async function signIn(input: { email: string; password: string; otp?: string }): Promise<{ user: { role: string } }> {
  return (await publicApiClient("/auth/login", { method: "POST", body: JSON.stringify(input) })).data;
}

export async function submitSurvey(accessToken: string, input: SurveyInput): Promise<void> {
  await authedApiClient("/auth/survey", accessToken, { method: "POST", body: JSON.stringify(input) });
}

export interface SkillCategoryDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  colorToken: string;
}

export interface SkillDto {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
}

export async function listSkillCategories(): Promise<SkillCategoryDto[]> {
  const res = await publicApiClient("/skill-categories");
  return res.data;
}

export async function listSkillsByCategory(categoryId: string): Promise<SkillDto[]> {
  const res = await publicApiClient(`/skills?categoryId=${categoryId}&limit=100`);
  return res.data;
}

// Two-step upload (files.md's generic contract): get a presigned URL, PUT the
// bytes directly to storage, then hand the objectId to completeOnboarding —
// which finishes the upload server-side, since no BuilderProfile exists yet
// for builder-resume.service's normal /complete endpoint to attach it to.
export async function uploadResumeFile(accessToken: string, file: File): Promise<string> {
  const presign = await authedApiClient("/builder-profile/resume/upload-url", accessToken, {
    method: "POST",
    body: JSON.stringify({ filename: file.name, contentType: file.type || "application/pdf", sizeBytes: file.size }),
  });
  const { uploadUrl, objectId, uploadMethod, formData } = presign.data;

  let uploadRes: Response;
  if (uploadMethod === 'POST') {
    const body = new FormData();
    if (formData) {
      for (const [k, v] of Object.entries(formData)) {
        body.append(k, v as string);
      }
    }
    body.append('file', file);
    uploadRes = await fetch(uploadUrl, { method: 'POST', body });
  } else {
    uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type || "application/pdf" },
      body: file,
    });
  }
  
  if (!uploadRes.ok) {
    throw new ApiError(uploadRes.status, "Resume upload failed");
  }

  return objectId;
}

export interface OnboardingInput {
  username: string;
  headline?: string;
  bio?: string;
  location?: string;
  phone?: string;
  resumeObjectId?: string;
  /** Exactly one of these: a listed field, or the builder's own ("Other"). */
  primarySkillCategoryId?: string;
  customSkillCategory?: string;
  skillIds?: string[];
  customSkill?: string;
  builderType: "STUDENT" | "EXPERIENCED";
  education?: { institution: string; degree?: string; field?: string };
  experience?: { company: string; role: string; startDate: string };
}

export async function completeBuilderOnboarding(accessToken: string, input: OnboardingInput): Promise<void> {
  await authedApiClient("/builder-profile/onboarding", accessToken, { method: "POST", body: JSON.stringify(input) });
}

export interface CreateCompanyInput {
  legalName: string;
  displayName: string;
  industry?: string;
  sizeBand?: string;
}

export async function createCompanyAccount(accessToken: string, input: CreateCompanyInput): Promise<void> {
  await authedApiClient("/companies", accessToken, { method: "POST", body: JSON.stringify(input) });
}

export async function resumeSignupSession() {
  let response;
  try {response=await publicApiClient('/auth/refresh',{method:'POST',body:'{}'});} catch(e) {if(e instanceof ApiError&&e.status===401)return null;throw e;}
  const me=await authedApiClient('/auth/me',response.data.accessToken);
  return {accessToken:response.data.accessToken,user:me.data};
}
export async function finishCompanyOnboarding(accessToken:string) {
  await authedApiClient('/auth/onboarding',accessToken,{method:'POST',body:JSON.stringify({step:2,isComplete:true})});
}
