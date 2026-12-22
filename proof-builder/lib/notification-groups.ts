/** What a notification is about, and which day it belongs to. Pure, so it can be tested. */
export type NotificationKind = "application" | "message" | "challenge" | "job" | "proof" | "person" | "other";

const KINDS: [RegExp, NotificationKind][] = [
  [/^\/(user|company)\/applications(\/|\?|$)/, "application"], [/^\/(user|company)\/messages(\/|\?|$)/, "message"],
  [/^\/(user|company)\/challenges(\/|\?|$)/, "challenge"], [/^\/(user|company)\/opportunities(\/|\?|$)/, "job"],
  [/^\/user\/(proofs|explore)(\/|\?|$)/, "proof"], [/^\/user\/(builders|profile|following)(\/|\?|$)/, "person"],
];
/** The API sends only a title and a link, so the link says what it is about. */
export const kindOf = (href: string): NotificationKind => KINDS.find(([pattern]) => pattern.test(href))?.[1] ?? "other";

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function dayLabel(iso: string, now = new Date()): string {
  const days = Math.round((dayStart(now) - dayStart(new Date(iso))) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "Earlier this week" : "Older";
}

/** Keeps the order it is given and starts a new group when the day label changes. */
export function groupByDay<T extends { createdAt: string }>(items: readonly T[], now = new Date()): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const label = dayLabel(item.createdAt, now), last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item); else groups.push({ label, items: [item] });
  }
  return groups;
}
