/** Wording and stages for the challenge pages. Pure, so it can be tested. The builder and company apps hold the same file. */
import { money } from "./role-detail";

export type ChallengeStage = "DRAFT" | "UPCOMING" | "LIVE" | "JUDGING" | "RESULTS" | "ARCHIVED";
export function stageOf(status: string): ChallengeStage {
  if (status === "SUBMISSIONS_CLOSED" || status === "JUDGING") return "JUDGING";
  if (status === "RESULTS_ANNOUNCED" || status === "COMPLETED") return "RESULTS";
  return status === "DRAFT" || status === "UPCOMING" || status === "LIVE" ? status : "ARCHIVED";
}

type Step = { label: string; state: "done" | "current" | "todo" };
const ORDER: ChallengeStage[] = ["DRAFT", "UPCOMING", "LIVE", "JUDGING", "RESULTS"];
const STEP = ["Draft", "Opens soon", "Open", "Judging", "Results"];
/** The life of a challenge as a bar. Only the company sees the draft step. */
export function challengeSteps(status: string, withDraft: boolean): Step[] {
  const stage = stageOf(status), now = stage === "ARCHIVED" ? ORDER.length : ORDER.indexOf(stage);
  return STEP.map((label, i): Step => ({ label, state: i < now ? "done" : i === now ? "current" : "todo" })).slice(withDraft ? 0 : 1);
}

const DAY = 86400000;
/** What is left until a moment, down to the second on the last day. Null once it has passed. */
export function timeLeft(iso: string | null, now = Date.now()): string | null {
  const ms = iso ? new Date(iso).getTime() - now : 0;
  if (ms <= 0) return null;
  const days = Math.floor(ms / DAY), hours = Math.floor(ms / 3600000) % 24, minutes = Math.floor(ms / 60000) % 60, seconds = Math.floor(ms / 1000) % 60;
  return days ? `${days} ${days === 1 ? "day" : "days"} ${hours} h ${minutes} min` : `${hours} h ${minutes} min ${seconds} s`;
}

const PLACES = ["First place", "Second place", "Third place"];
export const placeName = (rank: number) => PLACES[rank - 1] ?? `Place ${rank}`;

export type Reward = { rank: number; label: string; amount?: number; currency: string };
/** The amount leads when there is one; the company's own words follow. */
export function rewardText(r: Reward): { value: string; detail: string } {
  const label = r.label.trim();
  return r.amount ? { value: money(r.amount, r.currency), detail: label } : { value: label || "Prize", detail: "" };
}
