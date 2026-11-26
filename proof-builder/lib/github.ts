import { apiClient } from "./api/client";

export interface GithubStatus { configured: boolean; connected: boolean; login: string | null; avatarUrl: string | null }
export interface GithubRepo { fullName: string; name: string; private: boolean; description: string | null; language: string | null; pushedAt: string; fork: boolean; stars: number }

export type MissingFieldId = "title" | "summary" | "contribution" | "category" | "skills" | "story" | "outcomes" | "challenge" | "approach" | "solution" | "roleTitle" | "clientType";
export interface MissingField { field: MissingFieldId; label: string; required: boolean }

export interface GithubDraft {
  title: string; summary: string; description: string; proofType: "CODE_REPOSITORY"; roleTitle: string; contribution: string;
  challenge: string; approach: string; solution: string; keyOutcomes: string; durationText: string;
  tools: string[]; links: { url: string; label: string }[]; skillCategoryId: string | null; skillIds: string[];
}
export interface GithubImport {
  draft: GithubDraft;
  missing: MissingField[];
  repo: { fullName: string; private: boolean; url: string };
  sources: { readme: boolean; manifests: string[]; contributors: boolean };
}

export async function getGithubStatus(): Promise<GithubStatus> {
  return (await apiClient("/github/status")).data;
}

/** Asks the API for GitHub's authorize URL (it carries a signed state) and leaves for it. */
export async function connectGithub(returnTo: string): Promise<void> {
  const res = await apiClient(`/github/connect?returnTo=${encodeURIComponent(returnTo)}`);
  window.location.assign((res.data as { url: string }).url);
}

export async function disconnectGithub(): Promise<void> {
  await apiClient("/github/connection", { method: "DELETE" });
}

export async function listGithubRepos(q: string, page = 1): Promise<{ repos: GithubRepo[]; hasMore: boolean }> {
  return (await apiClient(`/github/repos?q=${encodeURIComponent(q)}&page=${page}`)).data;
}

export async function importGithubRepo(fullName: string): Promise<GithubImport> {
  const [owner, repo] = fullName.split("/");
  return (await apiClient(`/github/repos/${encodeURIComponent(owner ?? "")}/${encodeURIComponent(repo ?? "")}/import`, { method: "POST" })).data;
}
