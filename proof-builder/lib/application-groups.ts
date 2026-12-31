/** How builder applications are grouped into tabs and drawn as a progress track. Pure, so it can be tested. */
export type ApplicationGroup = "progress" | "shortlisted" | "hired" | "rejected" | "withdrawn";
export type TrackStep = { label: string; state: "done" | "current" | "todo" | "rejected"; date: string | null };
type Trackable = { stage: string; withdrawnAt: string | null; createdAt: string; stageEvents: { toStage: string; createdAt: string; message?: string | null }[] };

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

export type Moment = { key: string; title: string; state: TrackStep["state"]; at: string | null; text: string | null; message: string | null };
const MOMENTS: { stage: string; title: string; done: string; todo: string | null }[] = [
  { stage: "APPLIED", title: "Application submitted", done: "", todo: null },
  { stage: "UNDER_REVIEW", title: "Under review", done: "The company is reviewing your application.", todo: "The company has not started its review yet." },
  { stage: "SHORTLISTED", title: "Shortlisted", done: "Congratulations! You have been shortlisted.", todo: null },
  { stage: "INTERVIEW", title: "Interview", done: "You reached the interview stage.", todo: null },
];

/**
 * The same five steps as the track, told as a dated story. An application that ended keeps only the steps
 * it reached, then says how it ended. `proofs` is how many proofs were sent.
 */
export function timeline(a: Trackable, proofs: number): Moment[] {
  const eventOf = (stage: string) => a.stageEvents.find(e => e.toStage === stage);
  const steps = trackSteps(a), sent = proofs === 0 ? "Your application was sent." : `Your application and ${proofs === 1 ? "proof were" : `${proofs} proofs were`} sent.`;
  const isOver = Boolean(a.withdrawnAt) || a.stage === "REJECTED" || a.stage === "HIRED";
  const moments: Moment[] = MOMENTS.map((m, i) => {
    // A stage that was skipped has no date, and nothing to say.
    const { state, date } = steps[i]!, isTodo = state === "todo";
    return { key: m.stage, title: m.title, state, at: date, text: i === 0 ? sent : isTodo ? m.todo : date ? m.done : null, message: isTodo ? null : eventOf(m.stage)?.message ?? null };
  }).filter(m => !(isOver && m.state === "todo"));
  if (a.withdrawnAt) return [...moments, { key: "WITHDRAWN", title: "Withdrawn", state: "rejected", at: a.withdrawnAt, text: "You withdrew this application.", message: null }];
  const end = steps[4]!, said = eventOf(a.stage)?.message ?? null;
  if (a.stage === "HIRED") return [...moments, { key: "RESULT", title: "Hired", state: "done", at: end.date, text: "Congratulations! You got the job.", message: said }];
  if (a.stage === "REJECTED") return [...moments, { key: "RESULT", title: "Not selected", state: "rejected", at: end.date, text: "The company chose not to go ahead this time.", message: said }];
  return [...moments, { key: "RESULT", title: "Final result", state: "todo", at: null, text: a.stage === "INTERVIEW" ? "Comes after your interview." : "The company will share its decision here.", message: null }];
}
