/** What the status popup asks about an interview, and how that becomes an API request. Pure, so it can be tested. */
import type { InterviewDto } from "@/types";
import { meetingLink } from "./role-detail";

export type InterviewMode = "MEET" | "VIDEO" | "PHONE" | "IN_PERSON";
export type InterviewForm = { date: string; time: string; mode: InterviewMode; link: string; place: string; minutes: string };
export const MODES: [InterviewMode, string][] = [["MEET", "Google Meet"], ["VIDEO", "Other video call"], ["PHONE", "Phone call"], ["IN_PERSON", "In person"]];
export const LENGTHS: [string, string][] = [["15", "15 minutes"], ["30", "30 minutes"], ["45", "45 minutes"], ["60", "1 hour"], ["90", "1.5 hours"], ["120", "2 hours"]];
export const EMPTY_INTERVIEW: InterviewForm = { date: "", time: "", mode: "MEET", link: "", place: "", minutes: "30" };

const isOnline = (mode: InterviewMode) => mode === "MEET" || mode === "VIDEO";
const two = (n: number) => String(n).padStart(2, "0");
/** A date as the value of a date box, in the person's own time zone. */
export const dayValue = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** Lengths to offer. One saved earlier that is not on the list stays selectable. */
export const lengthOptions = (minutes: string) => LENGTHS.some(([m]) => m === minutes) ? LENGTHS : [...LENGTHS, [minutes, minutes + " minutes"] as [string, string]];

/** A planned interview, back in the form. Older ones kept their link in the place box. */
export function interviewForm(i: Pick<InterviewDto, "scheduledAt" | "durationMinutes" | "type" | "location" | "meetingUrl">): InterviewForm {
  const at = new Date(i.scheduledAt), placeLink = meetingLink(i.location), link = meetingLink(i.meetingUrl) ?? placeLink;
  const isMeet = link !== null && new URL(link).hostname === "meet.google.com";
  const mode = i.type === "PHONE" || i.type === "IN_PERSON" ? i.type : isMeet ? "MEET" : "VIDEO";
  return { date: dayValue(at), time: `${two(at.getHours())}:${two(at.getMinutes())}`, mode, link: link ?? "", place: placeLink ? "" : i.location ?? "", minutes: String(i.durationMinutes) };
}

export type InterviewData = { scheduledAt: string; durationMinutes: number; type?: string; location?: string | null; meetingUrl?: string | null; instructions?: string | null };
/** The request, or what still has to be filled in. `before` is the form of the interview being changed: what was cleared is sent as null. */
export function interviewData(f: InterviewForm, instructions: string, now: Date, before?: InterviewForm): { error: string } | { data: InterviewData } {
  const at = new Date(`${f.date}T${f.time}`), link = f.link.trim(), place = f.place.trim();
  if (!f.date || !f.time || Number.isNaN(at.getTime())) return { error: "Choose a date and a time." };
  if (at.getTime() <= now.getTime()) return { error: "Choose a time in the future." };
  if (isOnline(f.mode)) {
    const url = meetingLink(link);
    if (!url || new URL(url).protocol !== "https:") return { error: "Paste the full meeting link, starting with https://" };
    if (f.mode === "MEET" && new URL(url).hostname !== "meet.google.com") return { error: "A Google Meet link starts with https://meet.google.com/. For another service, choose Other video call." };
  }
  if (f.mode === "IN_PERSON" && !place) return { error: "Say where the interview takes place." };
  const type = isOnline(f.mode) ? "VIDEO" : f.mode, blank = before ? null : undefined;
  return { data: {
    scheduledAt: at.toISOString(), durationMinutes: Number(f.minutes),
    // An older technical or panel interview keeps its kind unless the way of meeting changes.
    ...(before?.mode === f.mode ? {} : { type }),
    location: place || blank, meetingUrl: (isOnline(f.mode) && link) || blank, instructions: instructions.trim() || blank,
  } };
}
