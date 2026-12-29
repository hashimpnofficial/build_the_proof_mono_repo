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

export type Choice = { stage: ApplicationStageValue; label: string; text: string; /** Why it cannot be chosen now. */ blocked: string | null };
const CHOICES: [ApplicationStageValue, string, string][] = [
  ["UNDER_REVIEW", "Under Review", "Application is being evaluated."], ["SHORTLISTED", "Shortlisted", "Candidate selected for next round."],
  ["INTERVIEW", "Interview", "Schedule an interview."], ["HIRED", "Hired", "Candidate selected for the position."], ["REJECTED", "Rejected", "Application was not successful."],
];
/** The five choices of the status popup. The ones the rules do not allow stay visible and say why. */
export function statusChoices(stage: ApplicationStageValue): Choice[] {
  const next = nextStages(stage);
  return CHOICES.map(([to, label, text]) => {
    // Interview stays open at its own stage: that is how an interview is changed or another one planned.
    const isOpen = !isFinal(stage) && (to === "REJECTED" || next.includes(to) || (to === "INTERVIEW" && stage === to));
    return { stage: to, label, text, blocked: isOpen ? null : isFinal(stage) ? "This application is closed" : to === stage ? "Current status" : to === "HIRED" ? "Interview first" : "Only one step back at a time" };
  });
}

/** Names and counts for the five boxes and the stage tabs. Hired and rejected together are the result. */
export type StageKey = "APPLIED" | "UNDER_REVIEW" | "SHORTLISTED" | "INTERVIEW" | "RESULT";
export const STAGE_KEYS: [StageKey, string][] = [["APPLIED", "Applied"], ["UNDER_REVIEW", "Under Review"], ["SHORTLISTED", "Shortlisted"], ["INTERVIEW", "Interview"], ["RESULT", "Result"]];
export const STAGE_LABEL: Record<ApplicationStageValue, string> = { APPLIED: "Applied", UNDER_REVIEW: "Under Review", SHORTLISTED: "Shortlisted", INTERVIEW: "Interview", HIRED: "Hired", REJECTED: "Rejected" };
type Counts = Partial<Record<ApplicationStageValue, number>>;
export const stageCount = (counts: Counts | null | undefined, key: StageKey) => key === "RESULT" ? (counts?.HIRED ?? 0) + (counts?.REJECTED ?? 0) : counts?.[key] ?? 0;
export const totalCount = (counts: Counts | null | undefined) => STAGES.reduce((sum, s) => sum + (counts?.[s] ?? 0), 0);

/** Page numbers to show: the first, the last and the ones around the current page. 0 stands for a gap. */
export function pageNumbers(page: number, pages: number): number[] {
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return shown.flatMap((n, i) => i > 0 && n - shown[i - 1]! > 1 ? [0, n] : [n]);
}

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
