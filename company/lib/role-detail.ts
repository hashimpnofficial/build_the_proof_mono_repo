/** Wording for the job and application pages. Pure, so it can be tested. */
type Pay = { min: number; max: number; currency: string; period: string };

const PER: Record<string, string> = { HOURLY: "Pay each hour", DAILY: "Pay each day", MONTHLY: "Pay each month", YEARLY: "Pay each year", PROJECT: "Pay for the project" };

export function money(amount: number, currency: string) {
  // Lakh grouping for rupees, wherever the reader is. An unknown currency code must not break the page.
  try { return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); }
  catch { return `${currency} ${amount.toLocaleString("en-US")}`; }
}

export function payFact(pay: Pay | null | undefined): { value: string; label: string } | null {
  if (!pay) return null;
  const value = pay.min === pay.max ? money(pay.min, pay.currency) : `${money(pay.min, pay.currency)} to ${money(pay.max, pay.currency)}`;
  return { value, label: PER[pay.period] ?? "Pay" };
}

/** An interview place is free text. Only a real web address becomes a link. */
export function meetingLink(place: string | null | undefined): string | null {
  const text = place?.trim();
  if (!text || !/^https?:\/\//i.test(text)) return null;
  try { return new URL(text).href; } catch { return null; }
}

const MODE: Record<string, string> = { VIDEO: "Video call", PHONE: "Phone call", IN_PERSON: "In person", TECHNICAL: "Technical interview", PANEL: "Panel interview" };
/** How to join an interview: its link, what kind of meeting it is, and a place when that is not just the link again. */
export function howToJoin(i: { type: string; location: string | null; meetingUrl?: string | null }): { link: string | null; mode: string; place: string | null } {
  const placeLink = meetingLink(i.location), link = meetingLink(i.meetingUrl) ?? placeLink;
  const isMeet = link !== null && new URL(link).hostname === "meet.google.com";
  return { link, mode: isMeet ? "Google Meet" : MODE[i.type] ?? "Interview", place: placeLink ? null : i.location?.trim() || null };
}

type Meeting = { scheduledAt: string; durationMinutes: number; status: string };
/** The interview to get ready for: planned, and not finished yet. */
export function nextInterview<T extends Meeting>(list: readonly T[] | undefined, now = new Date()): T | null {
  return (list ?? [])
    .filter(i => (i.status === "SCHEDULED" || i.status === "RESCHEDULED") && new Date(i.scheduledAt).getTime() + i.durationMinutes * 60000 > now.getTime())
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())[0] ?? null;
}

/** How an interview stands today. One that was planned for a day now gone is over, whatever the record says. */
export function interviewStatus(i: Meeting, now = new Date()): string {
  const isOver = new Date(i.scheduledAt).getTime() + i.durationMinutes * 60000 <= now.getTime();
  if (i.status === "CANCELLED") return "Cancelled";
  return isOver || i.status === "COMPLETED" ? "Finished" : i.status === "RESCHEDULED" ? "Moved to this time" : "Planned";
}

/** Text typed as a list reads as one: a line each, without the dash or number people type in front. */
export function listItems(text: string | null | undefined): string[] {
  return (text ?? "").split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, "").trim()).filter(Boolean);
}
