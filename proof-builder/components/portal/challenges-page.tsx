/* eslint-disable @next/next/no-img-element -- Private signed challenge images. */
"use client";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Bell, BellRing, Building2, CalendarDays, Clock3, ListFilter, Trophy, Users, Zap } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Popover } from "@astryxdesign/core/Popover";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { deadlineInfo, fullDay, shortDay, span } from "@/lib/dates";
import type { ChallengeDto } from "@/types";
import { State, useBookmarks } from "./collections";
import { Chips, Facts, GridSkeleton, type Fact } from "./ui/cards";
import { Pick, SaveButton, SearchBox } from "./ui/controls";
import { CardFan, FanLabel, GlobeArt } from "./ui/art";
import { Accent, CtaBanner, PageHero } from "./ui/hero";

type Invitation = { id: string; message: string | null; status: string; challenge: { id: string; title: string; status: string; deadline: string | null; company: { displayName: string; slug: string } } };
type Phase = "live" | "upcoming" | "past";

const phaseOf = (c: ChallengeDto): Phase => (c.status === "LIVE" ? "live" : c.status === "UPCOMING" ? "upcoming" : "past");
const joinedCount = (c: ChallengeDto) => c._count?.participants ?? c.participantCount ?? 0;
const hrefOf = (c: ChallengeDto) => "/user/challenges/" + c.id;
const COVER_WASH = ["from-[#0c1d4d] to-[#2f6bff]", "from-[#4a1fb8] to-[#b48cff]", "from-[#0b5a4a] to-[#4fd1a5]", "from-[#8a3a0b] to-[#ffb45e]"];
const washFor = (id: string) => COVER_WASH[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COVER_WASH.length]!;

function statusText(c: ChallengeDto): string {
  if (c.status === "LIVE") return "Live";
  if (c.status === "UPCOMING") return c.startsAt ? "Opens " + shortDay(c.startsAt) : "Opens soon";
  if (c.resultsDelayed) return "Results delayed";
  return c.status === "RESULTS_ANNOUNCED" || c.status === "COMPLETED" ? "Results available" : "Judging";
}

function factsOf(c: ChallengeDto): Fact[] {
  const length = c.format === "SPRINT" ? "48h sprint" : span(c.startsAt, c.deadline);
  const closing = c.status === "LIVE" ? deadlineInfo(c.deadline) : null;
  return [
    { icon: <Building2 size={15} aria-hidden="true" />, label: c.company.displayName },
    ...(length ? [{ icon: <CalendarDays size={15} aria-hidden="true" />, label: length }] : []),
    ...(closing ? [{ icon: <Clock3 size={15} aria-hidden="true" />, label: closing.text }] : []),
    { icon: <Users size={15} aria-hidden="true" />, label: joinedCount(c).toLocaleString() + " joined" },
  ];
}

function ChallengeCard({ c, saved, isBusy, isNotified, onSave, onNotify }: { c: ChallengeDto; saved: boolean; isBusy: boolean; isNotified: boolean; onSave: () => void; onNotify: () => void }) {
  const phase = phaseOf(c);
  return (
    <Card padding={0} data-testid="challenge-card" className="flex min-w-0 flex-col overflow-hidden transition-shadow hover:shadow-med">
      <HStack className={`relative h-36 bg-linear-to-br ${washFor(c.id)}`}>
        {c.coverUrl
          ? <img src={c.coverUrl} alt="" loading="lazy" className="size-full object-cover" />
          : <HStack aria-hidden="true" align="center" justify="center" className="size-full text-white/70"><Zap size={46} strokeWidth={1.4} /></HStack>}
        <HStack className="absolute start-3 top-3"><Token label={statusText(c)} color={phase === "live" ? "green" : phase === "upcoming" ? "blue" : "gray"} className={phase === "live" ? "bg-[#087a3d]! text-white!" : ""} /></HStack>
        <HStack className="absolute end-3 top-3 rounded-md bg-surface/90"><SaveButton saved={saved} title={c.title} isDisabled={isBusy} onClick={onSave} /></HStack>
      </HStack>
      <VStack gap={2} padding={4} className="flex-1">
        <Heading level={3} weight="bold" maxLines={2} hasTruncateTooltip={false}><NextLink href={hrefOf(c)} className="hover:underline">{c.title}</NextLink></Heading>
        {c.brief?.objective && <Text as="p" size="sm" color="secondary" maxLines={2} hasTruncateTooltip={false}>{c.brief.objective}</Text>}
        <Chips items={c.brief?.skills ?? []} max={3} />
        <HStack className="mt-auto pt-1"><Facts items={factsOf(c)} /></HStack>
        <HStack gap={2}>
          {phase === "upcoming" && <Button size="lg" className="flex-1" label={(isNotified ? "Notifications on: " : "Notify me: ") + c.title} isDisabled={isNotified} icon={isNotified ? <BellRing size={16} /> : <Bell size={16} />} onClick={onNotify}>{isNotified ? "Notifications on" : "Notify me"}</Button>}
          <Button size="lg" className="flex-1" label={"View challenge: " + c.title} href={hrefOf(c)}><HStack as="span" gap={2} align="center">{phase === "upcoming" ? "View brief" : "View challenge"} <ArrowRight size={16} aria-hidden="true" /></HStack></Button>
        </HStack>
      </VStack>
    </Card>
  );
}

/** The live challenge with the nearest deadline. There is no "featured" flag, so it is labelled for what it is. */
function Spotlight({ c }: { c: ChallengeDto }) {
  return (
    <HStack as="section" aria-label="Closing soon" align="center" gap={4} className="wash-night relative isolate min-h-44 flex-col items-start overflow-hidden rounded-2xl p-6 text-white md:flex-row md:items-center">
      {c.coverUrl
        ? <img src={c.coverUrl} alt="" className="absolute inset-y-0 end-0 -z-10 hidden h-full w-1/2 object-cover opacity-35 [mask-image:linear-gradient(90deg,transparent,#000_60%)] md:block" />
        : <HStack aria-hidden="true" className="absolute inset-y-0 end-40 -z-10 hidden items-end md:flex"><GlobeArt className="h-full w-auto" /></HStack>}
      <VStack gap={2} className="flex-1 md:max-w-[60%]">
        <Token label="Closing soon" color="blue" className="self-start" />
        <Heading level={2} type="display-3" weight="bold" color="inherit">{c.title}</Heading>
        {c.brief?.objective && <Text as="p" color="inherit" maxLines={2} hasTruncateTooltip={false}>{c.brief.objective}</Text>}
        <HStack gap={5} wrap="wrap" className="gap-y-1 pt-1">{factsOf(c).map(f => <HStack key={f.label} gap={2} align="center">{f.icon}<Text size="sm" color="inherit">{f.label}</Text></HStack>)}</HStack>
      </VStack>
      <Button size="lg" label={"View challenge: " + c.title} href={hrefOf(c)} className="md:ms-auto"><HStack as="span" gap={2} align="center">View challenge <ArrowRight size={16} aria-hidden="true" /></HStack></Button>
    </HStack>
  );
}

function Invitations({ items, isBusy, onRespond }: { items: Invitation[]; isBusy: boolean; onRespond: (i: Invitation, status: "ACCEPTED" | "DECLINED") => void }) {
  return (
    <Card padding={4}>
      <VStack gap={3}>
        <Heading level={2} weight="bold">You’re invited to {items.length} challenge{items.length === 1 ? "" : "s"}</Heading>
        {items.map(i => (
          <HStack key={i.id} gap={3} align="center" wrap="wrap" className="border-t border-border pt-3">
            <VStack className="min-w-52 flex-1">
              <Text weight="semibold">{i.challenge.title}</Text>
              <Text size="sm" color="secondary">{i.challenge.company.displayName}{i.challenge.deadline ? " · Deadline " + fullDay(i.challenge.deadline) : ""}</Text>
              {i.message && <Text as="p" size="sm">{i.message}</Text>}
            </VStack>
            <HStack gap={2}>
              <Button variant="ghost" label={"View " + i.challenge.title} href={"/user/challenges/" + i.challenge.id}>View</Button>
              <Button label={"Decline " + i.challenge.title} isDisabled={isBusy} onClick={() => onRespond(i, "DECLINED")}>Decline</Button>
              <Button variant="primary" label={"Accept " + i.challenge.title} isDisabled={isBusy} onClick={() => onRespond(i, "ACCEPTED")}>Accept</Button>
            </HStack>
          </HStack>
        ))}
      </VStack>
    </Card>
  );
}

export function ChallengesPage() {
  const router = useRouter();
  const bookmarks = useBookmarks("challenge");
  const [challenges, setChallenges] = useState<ChallengeDto[]>([]), [invites, setInvites] = useState<Invitation[]>([]), [joinedIds, setJoinedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(""), [version, setVersion] = useState(0);
  const [error, setError] = useState(""), [success, setSuccess] = useState(""), [busy, setBusy] = useState(false), [notified, setNotified] = useState<string[]>([]);
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [domain, setDomain] = useState(""), [format, setFormat] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError("");
    Promise.all([
      apiClient("/public/challenges?limit=50"),
      apiClient("/challenge-invites?limit=20").catch(() => ({ data: [] })),
      apiClient("/me/challenges").catch(() => ({ data: [] })),
    ])
      .then(([list, invitations, mine]) => {
        if (!active) return;
        setChallenges(list.data ?? []); setInvites(invitations.data ?? []);
        setJoinedIds((mine.data as { challengeId: string }[]).map(m => m.challengeId));
      })
      .catch(e => { if (active) setLoadError(e instanceof Error ? e.message : "Could not load challenges."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return challenges.filter(c => {
      if (format && c.format !== format) return false;
      if (domain && !(c.brief?.skills ?? []).some(s => s.toLowerCase().includes(domain.toLowerCase()))) return false;
      return !needle || [c.title, c.company.displayName, c.brief?.objective ?? ""].some(text => text.toLowerCase().includes(needle));
    });
  }, [challenges, q, domain, format]);
  const isJoined = (c: ChallengeDto) => Boolean(c.joined) || joinedIds.includes(c.id);
  const inPhase = (phase: Phase) => filtered.filter(c => phaseOf(c) === phase);
  const narrowed = Boolean(q.trim() || domain || format);
  const closingSoon = challenges
    .filter(c => c.status === "LIVE" && c.deadline && new Date(c.deadline).getTime() > Date.now())
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  const total = tab === "all" ? filtered.length : tab === "joined" ? filtered.filter(isJoined).length : inPhase(tab as Phase).length;

  async function respond(invitation: Invitation, status: "ACCEPTED" | "DECLINED") {
    setBusy(true); setError(""); setSuccess("");
    try {
      await apiClient(`/challenges/${invitation.challenge.id}/invites/respond`, { method: "POST", body: JSON.stringify({ status }) });
      setInvites(old => old.filter(item => item.id !== invitation.id));
      if (status === "ACCEPTED") { router.push("/user/challenges/" + invitation.challenge.id); return; }
      setSuccess("Invitation declined.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not respond to this invitation."); }
    finally { setBusy(false); }
  }
  async function notify(c: ChallengeDto) {
    setError("");
    try { await apiClient(`/challenges/${c.id}/interest`, { method: "PUT" }); setNotified(old => [...old, c.id]); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not turn on notifications."); }
  }
  function reset() { setTab("all"); setQ(""); setDomain(""); setFormat(""); }

  const cards = (list: ChallengeDto[]) => (
    <Grid columns={{ minWidth: 250, max: 3 }} gap={4}>
      {list.map(c => <ChallengeCard key={c.id} c={c} saved={bookmarks.items.some(b => b.id === c.id)} isBusy={!!bookmarks.busy} isNotified={Boolean(c.interested) || notified.includes(c.id)} onSave={() => void bookmarks.toggle(c.id, "/challenges/" + c.id)} onNotify={() => void notify(c)} />)}
    </Grid>
  );
  const section = (phase: Phase, title: string, text: string): ReactNode => {
    const list = inPhase(phase), showAll = tab === phase;
    if (!list.length || (tab !== "all" && !showAll)) return null;
    return (
      <VStack as="section" gap={3} aria-label={title} key={phase}>
        <HStack justify="between" align="end" gap={3}>
          <VStack><Heading level={2} weight="bold" className="text-2xl!">{title}</Heading><Text color="secondary">{text}</Text></VStack>
          {!showAll && list.length > 6 && <Button variant="ghost" label={"View all: " + title} onClick={() => setTab(phase)} className="text-accent!"><HStack as="span" gap={1} align="center">View all <ArrowRight size={16} aria-hidden="true" /></HStack></Button>}
        </HStack>
        {cards(showAll ? list : list.slice(0, 6))}
      </VStack>
    );
  };

  return (
    <VStack gap={5}>
      <PageHero eyebrow="Challenges" title={<>Solve real problems.<br /><Accent>Build real proof.</Accent></>} text="Take part in challenges, create amazing work and get discovered by companies." art={<CardFan className="h-full w-auto"><FanLabel mark="bolt" lines={["Ideas", "to impact"]} /></CardFan>} note={["Real challenges", "Real skills", "Real opportunities"]} />
      {error && <Text as="p" className="text-error"><span role="alert">{error}</span></Text>}
      {bookmarks.error && <Text as="p" className="text-error"><span role="alert">{bookmarks.error}</span></Text>}
      {success && <Text as="p" className="text-success"><span role="status">{success}</span></Text>}
      <HStack gap={3} wrap="wrap" align="center" justify="between">
        <TabList value={tab} onChange={setTab} size="lg" aria-label="Challenge status">
          <Tab value="all" label="All challenges" /><Tab value="live" label="Live" /><Tab value="upcoming" label="Upcoming" /><Tab value="past" label="Completed" /><Tab value="joined" label="Joined" />
        </TabList>
        <HStack gap={2} className="max-w-full flex-1 basis-72 lg:max-w-md">
          <SearchBox label="Search challenges" placeholder="Search challenges…" value={q} onChange={setQ} className="min-w-0 flex-1" />
          <Popover label="Filter challenges" alignment="end" width={260} padding={4} content={
            <VStack gap={3}>
              <Pick label="Domain" isLabelHidden={false} width="100%" value={domain} onChange={setDomain} options={[{ value: "", label: "All domains" }, ...["Marketing", "Finance", "Programming"].map(d => ({ value: d, label: d }))]} />
              <Pick label="Format" isLabelHidden={false} width="100%" value={format} onChange={setFormat} options={[{ value: "", label: "All formats" }, { value: "STANDARD", label: "Standard challenge" }, { value: "SPRINT", label: "48h sprint" }]} />
              <Button variant="ghost" label="Clear filters" isDisabled={!domain && !format} onClick={() => { setDomain(""); setFormat(""); }} />
            </VStack>
          }>
            <Button size="lg" label={domain || format ? "Filter, on" : "Filter"} icon={<ListFilter size={17} />}>Filter{domain || format ? " •" : ""}</Button>
          </Popover>
        </HStack>
      </HStack>
      {invites.length > 0 && <Invitations items={invites} isBusy={busy} onRespond={(i, s) => void respond(i, s)} />}
      {!loading && tab === "all" && !narrowed && closingSoon && <Spotlight c={closingSoon} />}
      <State loading={loading} error={loadError} empty={!total} onRetry={() => setVersion(v => v + 1)} skeleton={<GridSkeleton label="Loading challenges" cards={6} height={340} minWidth={250} max={3} />}
        emptyTitle="No challenges found" emptyText={narrowed || tab !== "all" ? "Try another tab, filter or search." : "No challenges are open right now. Check back soon for new briefs."} emptyAction={narrowed || tab !== "all" ? <Button label="Reset filters" onClick={reset} /> : undefined} />
      {!loading && !loadError && (tab === "joined"
        ? cards(filtered.filter(isJoined))
        : <>{section("live", "Active challenges", "Challenges you can join right now.")}{section("upcoming", "Upcoming challenges", "Get ready for what’s next.")}{section("past", "Past challenges", "See the results, or follow the judging.")}</>)}
      <CtaBanner icon={<HStack align="center" justify="center" className="size-16 rounded-full bg-[#ffefc9] text-[#e08a00]"><Trophy size={32} /></HStack>} title="Turn your skills into real opportunities." text="Complete challenges, build proofs and get noticed by companies." action={<Button variant="primary" size="lg" label="Explore opportunities" href="/user/opportunities" className="px-6"><HStack as="span" gap={2} align="center">Explore opportunities <ArrowRight size={16} aria-hidden="true" /></HStack></Button>} />
    </VStack>
  );
}
