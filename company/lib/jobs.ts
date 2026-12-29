/** Pure decisions behind the job cards and the Post a job form, kept out of the components so they can be tested. */
export const JOB_STATUSES = ["PUBLISHED", "DRAFT", "CLOSED", "ARCHIVED"] as const;

/** A published job is the one taking applications, so people see "Active". */
export function jobStatusLabel(status: string): string {
  return status === "PUBLISHED" ? "Active" : status.charAt(0) + status.slice(1).toLowerCase();
}

export type JobAction = "edit" | "publish" | "close" | "archive" | "restore" | "duplicate";
/** What this person can do to a job in this state. Hiring managers run their own jobs but cannot create new ones. */
export function jobActions(status: string, rights: { manage: boolean; recruit: boolean }): JobAction[] {
  const byStatus: Record<string, JobAction[]> = { DRAFT: ["edit", "publish"], PUBLISHED: ["close"], CLOSED: ["archive"], ARCHIVED: ["restore"] };
  return [...(rights.manage ? byStatus[status] ?? [] : []), ...(rights.recruit ? ["duplicate" as const] : [])];
}

/** The API leaves archived jobs out unless asked, and only searches from two letters. */
export function jobListQuery({ q, status, sort }: { q: string; status: string; sort: string }): string {
  const params = new URLSearchParams({ limit: "24", sort });
  for (const s of status ? [status] : JOB_STATUSES) params.append("status", s);
  if (q.trim().length >= 2) params.set("q", q.trim());
  return params.toString();
}

export type JobLook = { icon: "code" | "megaphone" | "chart" | "pen" | "image" | "video" | "cube" | "briefcase"; tone: "blue" | "violet" | "green" | "amber" | "red" };
const LOOKS: [RegExp, JobLook][] = [
  [/market|advertis|sales|social|\bseo\b|communicat/i, { icon: "megaphone", tone: "green" }],
  [/content|video|film|motion|animat|youtube/i, { icon: "video", tone: "red" }],
  [/product/i, { icon: "cube", tone: "amber" }],
  [/graphic|illustrat|photo|visual|brand/i, { icon: "image", tone: "violet" }],
  [/design|\bui\b|\bux\b|creative/i, { icon: "pen", tone: "blue" }],
  [/data|analy|financ|account|research/i, { icon: "chart", tone: "violet" }],
  [/develop|engineer|program|software|web|cloud|devops|\bai\b|machine/i, { icon: "code", tone: "green" }],
];
/** Icon and tint for a job card, read from its category and title. */
export const jobLook = (text: string): JobLook => LOOKS.find(([words]) => words.test(text))?.[1] ?? { icon: "briefcase", tone: "blue" };

type Skill = { id: string; name: string; categoryId?: string | null };
/** Skills to offer: matches for what was typed (names that start with it first), or the job category's skills before typing. */
export function suggestSkills<T extends Skill>(skills: T[], chosen: string[], query: string, categoryId: string, limit = 8): T[] {
  const q = query.trim().toLowerCase();
  const open = [...new Map(skills.map(s => [s.id, s])).values()].filter(s => !chosen.includes(s.id));
  if (q) {
    const starts = (s: T) => Number(!s.name.toLowerCase().startsWith(q));
    return open.filter(s => s.name.toLowerCase().includes(q)).sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name)).slice(0, limit);
  }
  const inCategory = open.filter(s => s.categoryId === categoryId);
  return (inCategory.length ? inCategory : open).slice(0, limit);
}
