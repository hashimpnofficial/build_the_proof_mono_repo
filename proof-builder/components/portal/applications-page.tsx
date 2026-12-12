"use client";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Briefcase, CalendarDays, Check, CircleCheck, CircleX, Clock3, Files, MapPin, MoreVertical, PartyPopper, Undo2, X, Zap } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { Token, type TokenColor } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { GROUP_LABEL, groupCounts, groupOf, trackSteps, type ApplicationGroup, type TrackStep } from "@/lib/application-groups";
import { fullDay, shortDay } from "@/lib/dates";
import { formatEnumLabel } from "@/lib/utils";
import type { BuilderApplicationDto } from "@/types";
import { More, State, useCollection } from "./collections";
import { Facts, Media, RecordCard, StatTile } from "./ui/cards";
import { Pick, SearchBox } from "./ui/controls";
import { CardFan, FanLabel, SheetsArt } from "./ui/art";
import { Accent, CtaBanner, PageHero } from "./ui/hero";

type Participation = "JOINED" | "SUBMITTED" | "UNDER_REVIEW" | "SHORTLISTED" | "WINNER" | "NOT_SELECTED";
type MyChallenge = { challengeId: string; title: string; company: { displayName: string; slug: string }; challengeStatus: string; deadline: string | null; joinedAt: string; submittedAt: string | null; participation: Participation; winnerRank: number | null };

const GROUPS: { id: ApplicationGroup; icon: React.ReactNode }[] = [
  { id: "shortlisted", icon: <CircleCheck size={22} className="text-[#0b9d5f]" /> },
  { id: "progress", icon: <Clock3 size={22} className="text-[#7a2ff0]" /> },
  { id: "hired", icon: <PartyPopper size={22} className="text-[#0062ff]" /> },
  { id: "rejected", icon: <CircleX size={22} className="text-[#e0202f]" /> },
  { id: "withdrawn", icon: <Undo2 size={22} className="text-secondary" /> },
];
const STAGE_COLOR: Record<string, TokenColor> = { APPLIED: "blue", UNDER_REVIEW: "orange", SHORTLISTED: "green", INTERVIEW: "green", HIRED: "green", REJECTED: "red" };
const stageLabel = (a: BuilderApplicationDto) => (a.withdrawnAt ? "Withdrawn" : a.stage === "REJECTED" ? "Not selected" : formatEnumLabel(a.stage));

/** Five steps from applied to result, dated from what the company actually did. */
function StageTrack({ steps, tone }: { steps: TrackStep[]; tone: string }) {
  const reached = (s: TrackStep | undefined) => s?.state === "done" || s?.state === "current";
  return (
    <HStack as="ol" aria-label="Application progress" className="w-full list-none flex-col gap-2 p-0 sm:flex-row sm:gap-0">
      {steps.map((s, i) => {
        const on = reached(s), strong = on || s.state === "rejected", next = steps[i + 1];
        return (
          <HStack as="li" key={s.label} gap={2} align="start" aria-current={s.state === "current" ? "step" : undefined} data-state={s.state} className={`min-w-0 ${next ? "sm:flex-1" : ""}`}>
            <HStack aria-hidden="true" align="center" justify="center" className={`size-5 shrink-0 rounded-full text-white ${s.state === "rejected" ? "bg-error" : on ? tone : "bg-[#a9afc6]"}`}>
              {s.state === "rejected" ? <X size={12} strokeWidth={3} /> : on ? <Check size={12} strokeWidth={3} /> : null}
            </HStack>
            <VStack className="shrink-0">
              <Text size="sm" weight={strong ? "semibold" : "normal"} color={strong ? "primary" : "secondary"}>{s.label}</Text>
              {s.date && <Text size="sm" color="secondary">{shortDay(s.date)}</Text>}
            </VStack>
            {next && <HStack aria-hidden="true" className={`mx-2 mt-2.5 hidden h-0.5 min-w-3 flex-1 rounded sm:block ${on && reached(next) ? tone : "bg-border-strong"}`} />}
          </HStack>
        );
      })}
    </HStack>
  );
}

function ApplicationCard({ a }: { a: BuilderApplicationDto }) {
  const router = useRouter();
  const { opportunity: o } = a, href = "/user/applications/" + a.id, group = groupOf(a);
  const tone = group === "shortlisted" || group === "hired" ? "bg-[#0b9d5f]" : a.withdrawnAt ? "bg-[#6b7191]" : "bg-accent-bg";
  return (
    <Card padding={4} data-testid="application-card">
      <VStack gap={4}>
        <HStack gap={4} align="start">
          <Media size="sm" src={o.company.logoUrl} fallback={<Briefcase size={24} />} />
          <VStack gap={1} className="min-w-0 flex-1">
            <Heading level={2} weight="bold" className="text-lg!"><NextLink href={href} className="hover:underline">{o.title}</NextLink></Heading>
            <Text weight="medium">{o.company.displayName}</Text>
            <Facts items={[
              { icon: <Briefcase size={15} aria-hidden="true" />, label: formatEnumLabel(o.type) },
              { icon: <MapPin size={15} aria-hidden="true" />, label: o.workMode === "REMOTE" || !o.location ? formatEnumLabel(o.workMode) : `${o.location.city}, ${o.location.country}` },
              { icon: <CalendarDays size={15} aria-hidden="true" />, label: "Applied on " + fullDay(a.createdAt) },
              { icon: <Files size={15} aria-hidden="true" />, label: `${a.proofs.length} proof${a.proofs.length === 1 ? "" : "s"} attached` },
            ]} />
          </VStack>
          <HStack gap={1} align="center" className="shrink-0">
            <Token label={stageLabel(a)} color={a.withdrawnAt ? "gray" : STAGE_COLOR[a.stage] ?? "default"} />
            <DropdownMenu alignment="end" hasChevron={false} button={{ label: "Actions for " + o.title, variant: "ghost", isIconOnly: true, icon: <MoreVertical size={18} /> }}
              items={[{ label: "View application", onClick: () => router.push(href) }, { label: "View role", onClick: () => router.push(`/user/opportunities/${o.company.slug}/${o.slug}`) }]} />
          </HStack>
        </HStack>
        <HStack gap={5} align="center" wrap="wrap">
          <HStack className={`min-w-0 flex-1 basis-full lg:basis-[520px] ${a.withdrawnAt ? "opacity-80" : ""}`}><StageTrack steps={trackSteps(a)} tone={tone} /></HStack>
          <Button size="lg" label={"View details: " + o.title} href={href}><HStack as="span" gap={2} align="center">View details <ArrowRight size={16} aria-hidden="true" /></HStack></Button>
        </HStack>
      </VStack>
    </Card>
  );
}

function ChallengeRow({ c }: { c: MyChallenge }) {
  const href = "/user/challenges/" + c.challengeId;
  return (
    <RecordCard title={c.title} href={href} by={c.company.displayName} media={<Media size="sm" src={null} fallback={<Zap size={24} />} />}
      facts={[
        { icon: <CalendarDays size={15} aria-hidden="true" />, label: "Joined " + fullDay(c.joinedAt) },
        ...(c.submittedAt ? [{ icon: <Check size={15} aria-hidden="true" />, label: "Submitted " + fullDay(c.submittedAt) }] : []),
        ...(c.deadline && c.participation === "JOINED" ? [{ icon: <Clock3 size={15} aria-hidden="true" />, label: "Deadline " + fullDay(c.deadline) }] : []),
      ]}
      aside={<Token color={c.participation === "WINNER" ? "green" : c.participation === "NOT_SELECTED" ? "red" : "blue"} label={c.participation === "WINNER" && c.winnerRank ? `Winner · #${c.winnerRank}` : formatEnumLabel(c.participation)} />}
      action={<Button label={"View challenge: " + c.title} href={href}>View challenge</Button>} />
  );
}

export function ApplicationsPage() {
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [standing, setStanding] = useState("");
  const result = useCollection<BuilderApplicationDto>("/applications?limit=100&includeWithdrawn=true");
  const [mine, setMine] = useState<MyChallenge[]>([]), [mineLoading, setMineLoading] = useState(true), [mineError, setMineError] = useState("");
  useEffect(() => {
    let active = true;
    apiClient("/me/challenges")
      .then(r => { if (active) setMine(r.data); })
      .catch(e => { if (active) setMineError(e instanceof Error ? e.message : "Could not load your challenges."); })
      .finally(() => { if (active) setMineLoading(false); });
    return () => { active = false; };
  }, []);
  const all = result.items, counts = groupCounts(all), plus = result.cursor ? "+" : "";
  // Hired is not in the design, so its tile and tab appear only once there is one to show.
  const groups = GROUPS.filter(g => g.id !== "hired" || counts.hired > 0);
  const needle = q.trim().toLowerCase(), hit = (text: string) => !needle || text.toLowerCase().includes(needle);
  const shown = all.filter(a => (tab === "all" || groupOf(a) === tab) && hit(a.opportunity.title + " " + a.opportunity.company.displayName));
  const challenges = mine.filter(c => (!standing || c.participation === standing) && hit(c.title + " " + c.company.displayName));
  const explore = <Button variant="primary" size="lg" label="Explore opportunities" href="/user/opportunities" className="px-6"><HStack as="span" gap={2} align="center">Explore opportunities <ArrowRight size={16} aria-hidden="true" /></HStack></Button>;

  return (
    <VStack gap={4}>
      <PageHero eyebrow="My applications" title={<>Track your journey.<br /><Accent>Big opportunities ahead.</Accent></>} text="View and manage all the opportunities you’ve applied for." art={<CardFan className="h-full w-auto"><FanLabel mark="plane" lines={["Apply", "Learn", "Grow"]} /></CardFan>} note={["Every", "application", "builds a", "bigger you."]} />
      <Grid columns={{ minWidth: 150, max: groups.length + 1 }} gap={3} aria-label="Application summary" role="group">
        <StatTile icon={<Files size={22} className="text-accent-bg" />} value={result.loading ? "–" : all.length + plus} label="Total applications" />
        {groups.map(g => <StatTile key={g.id} icon={g.icon} value={result.loading ? "–" : counts[g.id]} label={GROUP_LABEL[g.id]} />)}
      </Grid>
      <HStack gap={3} wrap="wrap" align="center" justify="between">
        <TabList value={tab} onChange={setTab} size="lg" aria-label="Applications and challenges">
          <Tab value="all" label={`All (${all.length}${plus})`} />
          {groups.map(g => <Tab key={g.id} value={g.id} label={`${GROUP_LABEL[g.id]} (${counts[g.id]})`} />)}
          <Tab value="challenges" label={`My challenges (${mine.length})`} />
        </TabList>
        <HStack gap={2} className="max-w-full flex-1 basis-60 lg:max-w-sm">
          <SearchBox label="Search applications" placeholder={tab === "challenges" ? "Search your challenges…" : "Search your applications…"} value={q} onChange={setQ} className="min-w-40 flex-1" />
          {tab === "challenges" && <Pick label="Challenge status" value={standing} onChange={setStanding} options={[{ value: "", label: "All statuses" }, ...["JOINED", "SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "WINNER", "NOT_SELECTED"].map(s => ({ value: s, label: formatEnumLabel(s) }))]} />}
        </HStack>
      </HStack>
      {tab !== "challenges" ? <>
        <State loading={result.loading} error={result.error} empty={!shown.length} onRetry={result.reload} emptyTitle={all.length ? "No applications match" : "No applications yet"} emptyText={all.length ? "Try another tab or search." : "When you apply for a role, you can follow its progress here."} />
        <VStack gap={3}>{shown.map(a => <ApplicationCard a={a} key={a.id} />)}</VStack>
        <More collection={result} />
      </> : <>
        <State loading={mineLoading} error={mineError} empty={!challenges.length} onRetry={() => window.location.reload()} emptyTitle={mine.length ? "No challenges match" : "No challenges yet"} emptyText={mine.length ? "Try another status or search." : "Challenges you join appear here."} emptyAction={mine.length ? undefined : <Button variant="primary" label="Browse challenges" href="/user/challenges" />} />
        <VStack gap={3}>{!mineLoading && challenges.map(c => <ChallengeRow c={c} key={c.challengeId} />)}</VStack>
      </>}
      <CtaBanner icon={<SheetsArt className="h-20 w-auto" />} title="Keep applying. Keep building." text="Every opportunity is a step towards your bigger future." action={explore} />
    </VStack>
  );
}
