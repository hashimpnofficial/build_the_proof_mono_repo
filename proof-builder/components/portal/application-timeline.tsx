"use client";
/** The story of one application, and the newest updates about all of them. They sit beside the list of applications. */
import { useEffect, useId, useState } from "react";
import NextLink from "next/link";
import { ArrowRight, Bell, CalendarDays, Check, Clock3, Copy, Info, Link2, MapPin, Megaphone, Video, X } from "lucide-react";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { timeline, type Moment } from "@/lib/application-groups";
import { fullDay } from "@/lib/dates";
import { kindOf } from "@/lib/notification-groups";
import { howToJoin, interviewStatus, nextInterview } from "@/lib/role-detail";
import type { BuilderApplicationDto, InterviewDto } from "@/types";
import { State, useCollection } from "./collections";

const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const longDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long", year: "numeric" });

function CopyLink({ link }: { link: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => { if (state === "idle") return; const timer = setTimeout(() => setState("idle"), 2000); return () => clearTimeout(timer); }, [state]);
  async function copy() { try { await navigator.clipboard.writeText(link); setState("copied"); } catch { setState("failed"); } }
  return <>
    <IconButton variant="ghost" size="lg" label="Copy meeting link" icon={state === "copied" ? <Check size={17} /> : <Copy size={17} />} onClick={() => void copy()} />
    <span role="status" className="sr-only">{state === "copied" ? "Link copied" : state === "failed" ? "Could not copy the link" : ""}</span>
  </>;
}

/** When, how and where to join, for the interview that is coming. Times are in the reader's own time zone. */
export function InterviewDetails({ interview: i }: { interview: InterviewDto }) {
  const start = new Date(i.scheduledAt), end = new Date(start.getTime() + i.durationMinutes * 60000), { link, mode, place } = howToJoin(i);
  const rows = [
    { Icon: CalendarDays, text: longDay(start) }, { Icon: Clock3, text: `${clock(start)} – ${clock(end)}` }, { Icon: Video, text: mode },
    ...(place ? [{ Icon: MapPin, text: place }] : []),
  ];
  return (
    <VStack gap={3}>
      <ul className="grid list-none gap-1.5 p-0">{rows.map(({ Icon, text }) => <li key={text} className="flex items-start gap-3"><Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0" /><Text className="min-w-0 [overflow-wrap:anywhere]">{text}</Text></li>)}</ul>
      {link && (
        <HStack gap={2} align="center" className="rounded-xl border border-[#b9d2ff] bg-surface ps-3">
          <Link2 size={17} aria-hidden="true" className="shrink-0" />
          <Link href={link} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate py-2.5" label={"Open meeting link: " + link}>{link}</Link>
          <CopyLink link={link} />
        </HStack>
      )}
      {i.instructions && (
        <HStack gap={3} align="start">
          <Info size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-bg" />
          <VStack className="min-w-0"><Text size="sm" weight="semibold">Interview Instructions:</Text><Text as="p" size="sm" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{i.instructions}</Text></VStack>
        </HStack>
      )}
    </VStack>
  );
}

const MARK: Record<Moment["state"], string> = { done: "bg-[#0b9d5f] text-white", current: "border-2 border-accent-bg bg-surface", todo: "bg-[#a9afc6]", rejected: "bg-error text-white" };

function Step({ moment: m, interview, isLast }: { moment: Moment; interview: InterviewDto | null; isLast: boolean }) {
  const title = interview ? "Interview Scheduled" : m.title, day = m.at && new Date(m.at);
  const heading = <Heading level={4} weight="semibold" className="type-card-title">{title}</Heading>;
  return (
    <li data-state={m.state} aria-current={m.state === "current" ? "step" : undefined} className="relative flex gap-4 pb-4 last:pb-0">
      {!isLast && <span aria-hidden="true" className={`absolute bottom-0 start-[11px] top-6 w-0.5 ${m.state === "done" ? "bg-[#0b9d5f]" : "bg-border-strong"}`} />}
      <span aria-hidden="true" className={`relative grid size-6 shrink-0 place-items-center rounded-full ${MARK[m.state]}`}>{m.state === "done" ? <Check size={14} strokeWidth={3} /> : m.state === "rejected" ? <X size={14} strokeWidth={3} /> : m.state === "current" ? <span className="size-2.5 rounded-full bg-accent-bg" /> : null}</span>
      <VStack gap={0.5} className={`min-w-0 flex-1 ${interview ? "-mt-2 rounded-2xl bg-accent-muted p-3.5" : ""}`}>
        {interview ? <HStack justify="between" align="start" wrap="wrap" gap={2} className="mb-1.5">{heading}<span className="rounded-full bg-[#ffecc9] px-2.5 py-0.5 text-[#7a4600]"><Text type="inherit" size="sm" weight="semibold">Action Required</Text></span></HStack> : heading}
        {day && !interview && <Text size="sm" color="secondary">{fullDay(m.at!)} • {clock(day)}</Text>}
        {interview ? <InterviewDetails interview={interview} /> : m.text && <Text as="p" size="sm">{m.text}</Text>}
        {m.message && <Text as="p" size="sm" className="mt-1.5 whitespace-pre-wrap rounded-xl bg-muted px-3 py-2 [overflow-wrap:anywhere]"><Text type="inherit" weight="semibold">Message from the company: </Text>{m.message}</Text>}
      </VStack>
    </li>
  );
}

const BADGE = { open: "bg-accent-muted text-accent", good: "bg-[#cdebd6] text-[#0b4a2b]", bad: "bg-[#fbdcd9] text-[#8c1d18]", off: "bg-muted text-secondary" };

export function ApplicationTimeline({ application: a }: { application: BuilderApplicationDto }) {
  const id = useId(), moments = timeline(a, a.proofs.length);
  const isOpen = !a.withdrawnAt && a.stage !== "HIRED" && a.stage !== "REJECTED", next = isOpen ? nextInterview(a.interviews) : null;
  const [badge, look] = a.withdrawnAt ? ["Withdrawn", BADGE.off] : a.stage === "REJECTED" ? ["Not selected", BADGE.bad] : a.stage === "HIRED" ? ["Hired", BADGE.good] : ["In Progress", BADGE.open];
  const earlier = (a.interviews ?? []).filter(i => i.id !== next?.id);
  return (
    <VStack as="section" gap={4} aria-labelledby={id} data-testid="application-timeline" className="rounded-3xl border border-border bg-surface p-4">
      <HStack gap={3} align="start">
        <Clock3 size={24} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-bg" />
        <VStack className="min-w-0 flex-1"><Heading level={3} weight="semibold" id={id}>Application Timeline</Heading><Text size="sm" color="secondary" className="[overflow-wrap:anywhere]">{a.opportunity.title}, {a.opportunity.company.displayName}</Text></VStack>
        <span className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 ${look}`}><span aria-hidden="true" className="size-2 rounded-full bg-current" /><Text type="inherit" size="sm" weight="semibold">{badge}</Text></span>
      </HStack>
      <ol className="list-none p-0">{moments.map((m, i) => <Step key={m.key} moment={m} interview={m.key === "INTERVIEW" ? next : null} isLast={i === moments.length - 1} />)}</ol>
      {/* An interview planned before the company moved the stage still has to be seen. */}
      {next && !moments.some(m => m.key === "INTERVIEW") && <InterviewDetails interview={next} />}
      {earlier.length > 0 && <VStack gap={1}><Heading level={4} weight="semibold" className="type-card-title">{next ? "Other interviews" : "Interviews"}</Heading><ul className="list-none p-0">{earlier.map(i => <li key={i.id} className="flex flex-wrap justify-between gap-x-3"><Text size="sm">{fullDay(i.scheduledAt)}, {clock(new Date(i.scheduledAt))}</Text><Text size="sm" color="secondary">{interviewStatus(i)}</Text></li>)}</ul></VStack>}
      <Link href={"/user/applications/" + a.id} weight="semibold" label={"View full application: " + a.opportunity.title}><HStack as="span" gap={1.5} align="center" className="min-h-11">View full application <ArrowRight size={16} aria-hidden="true" /></HStack></Link>
    </VStack>
  );
}

type Update = { id: string; title: string; href: string; readAt: string | null; createdAt: string };
function ago(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  return minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : minutes < 10080 ? `${Math.floor(minutes / 1440)}d ago` : fullDay(iso);
}

/** The API names an update "Role at Company: What happened". What happened leads here, and the role explains it. */
function splitTitle(title: string): [string, string | null] {
  const at = title.lastIndexOf(": ");
  return at > 0 ? [title.slice(at + 2), title.slice(0, at)] : [title, null];
}

export function RecentUpdates() {
  const id = useId(), result = useCollection<Update>("/notifications?limit=30");
  const updates = result.items.filter(n => kindOf(n.href) === "application").slice(0, 3);
  return (
    <VStack as="section" gap={3} aria-labelledby={id} className="rounded-3xl border border-border bg-surface p-4">
      <HStack gap={3} align="center">
        <Bell size={24} aria-hidden="true" className="shrink-0 text-accent-bg" /><Heading level={3} weight="semibold" id={id} className="flex-1">Recent Updates</Heading>
        <Link href="/user/notifications" weight="semibold" label="View all updates"><HStack as="span" gap={1.5} align="center" className="min-h-11">View All <ArrowRight size={16} aria-hidden="true" /></HStack></Link>
      </HStack>
      <State loading={result.loading} error={result.error} empty={false} onRetry={result.reload} skeleton={<Text color="secondary" role="status">Loading updates…</Text>} />
      {!result.loading && !result.error && !updates.length && <Text as="p" color="secondary">News about your applications appears here.</Text>}
      {updates.length > 0 && (
        <ul className="grid list-none gap-3 p-0">{updates.map(n => {
          const [what, role] = splitTitle(n.title);
          return (
            <li key={n.id} className="relative flex gap-3">
              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-muted text-accent-bg"><Megaphone size={19} /></span>
              <VStack className="min-w-0">
                <Text weight="semibold" className="[overflow-wrap:anywhere]"><NextLink href={n.href} className="after:absolute after:inset-0 after:rounded-xl hover:underline">{what}</NextLink></Text>
                {role && <Text size="sm" className="[overflow-wrap:anywhere]">{role}</Text>}
                <Text size="sm" color="secondary">{ago(n.createdAt)}</Text>
              </VStack>
            </li>
          );
        })}</ul>
      )}
    </VStack>
  );
}
