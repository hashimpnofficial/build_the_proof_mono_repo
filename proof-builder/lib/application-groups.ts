/** How builder applications are grouped into tabs and drawn as a progress track. Pure, so it can be tested. */
export type ApplicationGroup = "progress" | "shortlisted" | "hired" | "rejected" | "withdrawn";
export type TrackStep = { label: string; state: "done" | "current" | "todo" | "rejected"; date: string | null };
type Trackable = { stage: string; withdrawnAt: string | null; createdAt: string; stageEvents: { toStage: string; createdAt: string }[] };

export const GROUP_LABEL: Record<ApplicationGroup, string> = {
  progress: "In progress", shortlisted: "Shortlisted", hired: "Hired", rejected: "Not selected", withdrawn: "Withdrawn",
};
const BY_STAGE: Record<string, ApplicationGroup> = {
  APPLIED: "progress", UNDER_REVIEW: "progress", SHORTLISTED: "shortlisted", INTERVIEW: "shortlisted", HIRED: "hired", REJECTED: "rejected",
};

export function groupOf(a: Pick<Trackable, "stage" | "withdrawnAt">): ApplicationGroup {
  return a.withdrawnAt ? "withdrawn" : BY_STAGE[a.stage] ?? "progress";
}

export function groupCounts(list: Pick<Trackable, "stage" | "withdrawnAt">[]): Record<ApplicationGroup, number> {
  const counts: Record<ApplicationGroup, number> = { progress: 0, shortlisted: 0, hired: 0, rejected: 0, withdrawn: 0 };
  for (const a of list) counts[groupOf(a)]++;
  return counts;
}

const STAGES = ["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW"];
const LABELS = ["Applied", "Under review", "Shortlisted", "Interview"];

export function trackSteps(a: Trackable): TrackStep[] {
  const dateOf = (stage: string) => a.stageEvents.find(e => e.toStage === stage)?.createdAt ?? null;
  const rejected = a.stage === "REJECTED", hired = a.stage === "HIRED";
  // A closed application only shows the stages the company actually moved it through.
  const reached = hired ? STAGES.length - 1
    : rejected ? Math.max(0, ...STAGES.map((s, i) => (dateOf(s) ? i : 0)))
    : Math.max(0, STAGES.indexOf(a.stage));
  const open = !rejected && !hired && !a.withdrawnAt;
  const steps: TrackStep[] = STAGES.map((stage, i) => ({
    label: LABELS[i]!,
    state: i > reached ? "todo" : open && i === reached ? "current" : "done",
    date: i === 0 ? a.createdAt : i <= reached ? dateOf(stage) : null,
  }));
  steps.push(rejected ? { label: "Not selected", state: "rejected", date: dateOf("REJECTED") }
    : hired ? { label: "Hired", state: "done", date: dateOf("HIRED") }
    : { label: "Result", state: "todo", date: null });
  return steps;
}
