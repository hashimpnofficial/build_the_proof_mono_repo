/** Decisions behind the job page and candidate review. Pure, so they can be tested. */
import type { ApplicationStageValue } from "@/types";

export const STAGES: ApplicationStageValue[] = ["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW", "HIRED", "REJECTED"];
export const isFinal = (stage: ApplicationStageValue) => stage === "HIRED" || stage === "REJECTED";

/** Where an application can go next: any later stage, or one step back. Hiring needs an interview first; rejecting has its own form. */
export function nextStages(stage: ApplicationStageValue): ApplicationStageValue[] {
  if (isFinal(stage)) return [];
  const now = STAGES.indexOf(stage);
  return STAGES.filter((s, i) => s !== "REJECTED" && (s === "HIRED" ? stage === "INTERVIEW" : i > now || i === now - 1));
}
/** The API wants a reason when an application moves back. */
export const isMoveBack = (from: ApplicationStageValue, to: ApplicationStageValue) => STAGES.indexOf(to) < STAGES.indexOf(from);

export type Step = { label: string; state: "done" | "current" | "todo" | "rejected" };
type Tracked = { stage: ApplicationStageValue; stageEvents: { toStage: ApplicationStageValue }[] };
/** Five steps for the progress bar. A rejected application keeps the steps it really reached. */
export function reviewSteps({ stage, stageEvents }: Tracked): Step[] {
  const reached = stage === "REJECTED"
    ? Math.max(0, ...stageEvents.filter(e => e.toStage !== "REJECTED").map(e => STAGES.indexOf(e.toStage)))
    : STAGES.indexOf(stage);
  return ["Applied", "Review", "Shortlist", "Interview", "Result"].map((label, i) => {
    if (i === 4 && isFinal(stage)) return { label, state: stage === "HIRED" ? "done" : "rejected" };
    if (stage === "REJECTED") return { label, state: i <= reached && i < 4 ? "done" : "todo" };
    return { label, state: i < reached ? "done" : i === reached ? "current" : "todo" };
  });
}

const longDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
export const dayText = (iso: string) => longDay(new Date(iso));

/** The last day to apply, and how long is left. */
export function deadlineFact(iso: string | null, now = new Date()): { value: string; label: string } {
  if (!iso) return { value: "No deadline", label: "Open until you close it" };
  const end = new Date(iso), start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (end.getTime() <= now.getTime()) return { value: dayText(iso), label: "Deadline has passed" };
  const days = Math.round((start(end) - start(now)) / 86400000);
  return { value: "Closes " + dayText(iso), label: days === 0 ? "Last day today" : days === 1 ? "1 day left" : days + " days left" };
}

type Place = { workMode: string; office: { city: string } | null; locationText: string | null };
const MODE: Record<string, string> = { REMOTE: "Remote", HYBRID: "Hybrid", ON_SITE: "On site" };
export function placeFact(job: Place): { value: string; label: string } {
  const mode = MODE[job.workMode] ?? job.workMode, place = job.office?.city ?? job.locationText?.trim();
  return place && job.workMode !== "REMOTE" ? { value: place, label: mode } : { value: mode, label: place || "Where" };
}
