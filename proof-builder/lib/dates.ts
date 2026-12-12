/** Short, plain date wording used on cards. `now` is a parameter so the wording can be tested. */
const DAY = 86400000;
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

export const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
export const fullDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function postedAgo(iso: string, now = new Date()): string {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY));
  if (days === 0) return "Today";
  if (days < 14) return `${plural(days, "day")} ago`;
  if (days < 60) return `${plural(Math.floor(days / 7), "week")} ago`;
  return `${plural(Math.round(days / 30), "month")} ago`;
}

/** Closing within a week (and not already past) is flagged urgent. */
export function deadlineInfo(iso: string | null, now = new Date()): { urgent: boolean; text: string } | null {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY);
  if (days < 0) return null;
  return { urgent: days <= 7, text: days === 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : days <= 30 ? `Closes in ${days} days` : `Closes ${shortDay(iso)}` };
}

/** How long something runs, from real start and end dates. */
export function span(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const days = Math.round((new Date(end).getTime() - new Date(start).getTime()) / DAY);
  if (days < 1) return null;
  return days < 14 ? plural(days, "day") : plural(Math.round(days / 7), "week");
}
