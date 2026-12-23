/** Decisions behind the challenge editor and review. Pure, so they can be tested. */
import { placeName } from "./challenge";

export type SubmissionFilter = "ALL" | "UNREVIEWED" | "REVIEWED" | "SHORTLISTED" | "NOT_SELECTED";
type Reviewed = { status: string; winnerRank: number | null; reviewNote: string | null };

export function submissionLabel(s: Reviewed): string {
  if (s.winnerRank) return placeName(s.winnerRank);
  if (s.status === "SHORTLISTED") return "Shortlisted";
  if (s.status === "NOT_SELECTED") return "Not selected";
  if (s.status === "DISQUALIFIED") return "Disqualified";
  return s.reviewNote ? "Reviewed" : "Not reviewed";
}
export const matchesFilter = (s: Reviewed, filter: SubmissionFilter) =>
  filter === "ALL" || (filter === "UNREVIEWED" ? submissionLabel(s) === "Not reviewed" : filter === "REVIEWED" ? submissionLabel(s) !== "Not reviewed" : s.status === filter);

const two = (n: number) => String(n).padStart(2, "0");
/** The day a date field shows. In the reader's own time: the stored moment is in UTC, where midnight in India is still the day before. */
export function localDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
export const localMinute = (iso: string) => { const d = new Date(iso); return `${localDay(iso)}T${two(d.getHours())}:${two(d.getMinutes())}`; };

type Draft = { objective: string; deliverables: string; criteria: string[]; skills: string[] };
/** What the server will still ask for before it publishes, in the order of the form. */
export function missingToPublish(brief: Draft, startsAt: string, deadline: string, now = new Date()): string[] {
  const end = deadline ? new Date(deadline + "T23:59:59") : null;
  return [
    ...(brief.skills.length ? [] : ["Choose at least one skill."]),
    ...(brief.objective.trim().length >= 20 ? [] : ["Write an objective of at least 20 characters."]),
    ...(brief.deliverables.trim() ? [] : ["Say what people should hand in."]),
    ...(brief.criteria.length ? [] : ["Choose how you will judge the work."]),
    ...(!end || end <= now ? ["Set a deadline in the future."] : startsAt && new Date(startsAt + "T00:00:00") >= end ? ["The deadline must be after the start date."] : []),
  ];
}
