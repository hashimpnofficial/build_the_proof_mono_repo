"use client";
import { useEffect, useState } from "react";
import { Bell, Bookmark, Building2, CalendarClock, CalendarDays, CheckCircle2, Hourglass, MapPin, Trophy, Users, Zap } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { EmptyState } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import { MediaGallery } from "@/components/media-gallery";
import { ReportButton } from "@/components/report-button";
import { apiClient } from "@/lib/api/client";
import { challengeSteps, placeName, rewardText, stageOf, timeLeft } from "@/lib/challenge";
import { fullDay } from "@/lib/dates";
import { formatEnumLabel } from "@/lib/utils";
import type { ChallengeDto, ChallengeSubmissionDto } from "@/types";
import { ChallengeSubmit } from "./challenge-submit";
import { useBookmarks } from "./collections";
import { Chips } from "./ui/cards";
import { FactTiles, matAt, RoleCover, StageBar, WorkArt, type FactTile } from "./ui/cover";
import { TypedText } from "./ui/typed-text";
import { useCompanyArt } from "./use-company-cover";

/** Counts down on its own, so the page around it does not draw again every second. */
function Countdown({ until, onEnd }: { until: string; onEnd: () => void }) {
  const [text, setText] = useState(() => timeLeft(until));
  useEffect(() => {
    const timer = setInterval(() => {
      const next = timeLeft(until);
      setText(next);
      if (!next) { clearInterval(timer); onEnd(); }
    }, 1000);
    return () => clearInterval(timer);
  }, [until]); // eslint-disable-line react-hooks/exhaustive-deps -- onEnd only asks the page to draw again.
  return <span role="timer" className="tabular-nums">{text ?? "No time left"}</span>;
}

function tiles(c: ChallengeDto, onEnd: () => void): FactTile[] {
  const stage = stageOf(c.status), isOpen = stage === "LIVE" && c.deadline && timeLeft(c.deadline), first = c.brief.rewards?.find(r => r.rank === 1), prize = first && rewardText(first);
  return [
    ...(isOpen ? [{ icon: <Hourglass size={22} />, value: <Countdown until={c.deadline!} onEnd={onEnd} />, label: "Left to submit" }] : []),
    ...(stage === "UPCOMING" && c.startsAt ? [{ icon: <CalendarDays size={22} />, value: fullDay(c.startsAt), label: "Opens" }] : []),
    ...(c.deadline ? [{ icon: <CalendarClock size={22} />, value: fullDay(c.deadline), label: isOpen || stage === "UPCOMING" ? "Last day to submit" : "Submissions closed" }] : []),
    ...(c.resultsDueAt && stage !== "RESULTS" && stage !== "ARCHIVED" ? [{ icon: <CalendarDays size={22} />, value: fullDay(c.resultsDueAt), label: c.resultsDelayed ? "Results were due" : "Results expected" }] : []),
    ...(prize ? [{ icon: <Trophy size={22} />, value: prize.value, label: "First place" }] : []),
    { icon: <Zap size={22} />, value: c.format === "SPRINT" ? "Sprint" : c.brief.type || "Challenge", label: "Type" },
    ...(c.brief.experience ? [{ icon: <Users size={22} />, value: c.brief.experience, label: "Who can take part" }] : []),
    ...(c.brief.location ? [{ icon: <MapPin size={22} />, value: c.brief.location, label: "Where" }] : []),
  ].slice(0, 7);
}

function Winners({ challenge }: { challenge: ChallengeDto }) {
  const winners = challenge.winners ?? [];
  return (
    <VStack as="section" id="winners" gap={4} className="scroll-mt-20">
      <Heading level={2} weight="semibold">{winners.length === 1 ? "The winner" : "The winners"}</Heading>
      {winners.length ? <ul className="grid list-none gap-x-5 gap-y-6 p-0 sm:grid-cols-2 lg:grid-cols-3">{winners.map((w, i) => (
        <li key={w.rank} className="min-w-0">
          <WorkArt src={null} title={w.proofTitle} index={i + 1} />
          <HStack gap={2} align="center" className="mt-3"><Trophy size={20} aria-hidden="true" className={w.rank === 1 ? "text-[#b45309]" : "text-[#5b2a94]"} /><Text weight="semibold" className="min-w-0 [overflow-wrap:anywhere]">{w.builderName}</Text></HStack>
          <Text size="sm" color="secondary" className="block">{placeName(w.rank)}, with {w.proofTitle}</Text>
        </li>
      ))}</ul> : <Text as="p" color="secondary">{challenge.company.displayName} has not named the winners.</Text>}
    </VStack>
  );
}

/** One challenge: the brief, joining it, and submitting a proof. The list lives in challenges-page.tsx. */
export function ChallengeDetail({ challengeId }: { challengeId: string }) {
  const saved = useBookmarks("challenge");
  const [challenge, setChallenge] = useState<ChallengeDto | null>(null), [submission, setSubmission] = useState<ChallengeSubmissionDto | null>(null), [standing, setStanding] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(""), [failure, setFailure] = useState(""), [done, setDone] = useState(""), [busy, setBusy] = useState(false), [, setEnded] = useState(false);
  const art = useCompanyArt(challenge?.company.slug);

  useEffect(() => {
    let live = true;
    setLoading(true); setLoadError(""); setDone(""); setFailure("");
    Promise.all([apiClient("/challenges/" + challengeId), apiClient(`/challenges/${challengeId}/submission`).catch(() => ({ data: null })), apiClient("/me/challenges").catch(() => ({ data: [] }))])
      .then(([one, sent, mine]) => {
        if (!live) return;
        setChallenge(one.data); setSubmission(sent.data);
        const own = (mine.data as { challengeId: string; participation: string; winnerRank: number | null }[]).find(m => m.challengeId === challengeId);
        setStanding(!own || own.participation === "JOINED" ? null : own.participation === "WINNER" && own.winnerRank ? "Winner, " + placeName(own.winnerRank).toLowerCase() : formatEnumLabel(own.participation));
      })
      .catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : "Something went wrong."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [challengeId]);

  if (loading) return <DetailSkeleton label="Loading challenge" />;
  if (!challenge) return <EmptyState title="Could not load this challenge" description={loadError || "It may have been removed."} action={<Button size="lg" label="Go to home" href="/user/dashboard" />} />;

  const { brief, company } = challenge, stage = stageOf(challenge.status), isOpen = stage === "LIVE" && !(challenge.deadline && !timeLeft(challenge.deadline)), canJoin = stage === "UPCOMING" || stage === "LIVE";
  const isSaved = saved.items.some(b => b.id === challenge.id), hasWinners = stage === "RESULTS" || Boolean(challenge.winners?.length), rewards = brief.rewards ?? [], resources = challenge.resources ?? [];

  async function act(path: string, method: string, change: Partial<ChallengeDto>, success: string) {
    setBusy(true); setFailure(""); setDone("");
    try { await apiClient(`/challenges/${challengeId}/${path}`, { method }); setChallenge(old => old && { ...old, ...change }); setDone(success); }
    catch (e) { setFailure(e instanceof Error ? e.message : "This did not work. Please try again."); }
    finally { setBusy(false); }
  }

  return (
    <VStack gap={8}>
      <RoleCover coverUrl={challenge.coverUrl ?? art.coverUrl} logoUrl={company.logoUrl ?? art.logoUrl} backHref="/user/notifications" backLabel="Notifications" title={challenge.title} by={company.displayName}
        actions={<>
          {challenge.joined && canJoin && <HStack gap={1.5} align="center" className="px-2 text-accent"><CheckCircle2 size={18} aria-hidden="true" /><Text weight="semibold">Joined</Text></HStack>}
          <Button size="lg" label={isSaved ? "Saved" : "Save"} aria-pressed={isSaved} icon={<Bookmark size={17} fill={isSaved ? "currentColor" : "none"} />} isDisabled={saved.busy === challenge.id} onClick={() => void saved.toggle(challenge.id, "/challenges/" + challenge.id)} className="h-11 px-5" />
          {stage === "UPCOMING" && <Button size="lg" label={challenge.interested ? "Notifications on" : "Notify me when open"} aria-pressed={Boolean(challenge.interested)} icon={<Bell size={17} fill={challenge.interested ? "currentColor" : "none"} />} isDisabled={busy} onClick={() => void act("interest", challenge.interested ? "DELETE" : "PUT", { interested: !challenge.interested }, challenge.interested ? "You will not get a notification for this challenge." : "We will tell you as soon as this challenge opens.")} className="h-11 px-5" />}
          {canJoin && !challenge.joined && <Button size="lg" variant={stage === "UPCOMING" ? "primary" : undefined} label="Join challenge" isDisabled={busy} onClick={() => void act("join", "POST", { joined: true }, stage === "UPCOMING" ? "You joined. We will tell you when it opens." : "You joined this challenge.")} className="h-11 px-5" />}
          {isOpen && <Button variant="primary" size="lg" label={submission ? "See my submission" : "Submit your work"} href="#submit" className="h-11 px-5" />}
          {hasWinners && <Button variant="primary" size="lg" label="See the winners" icon={<Trophy size={17} />} href="#winners" className="h-11 px-5" />}
        </>} />
      {(failure || saved.error) && <Banner role="alert" status="error" title={failure || saved.error} />}
      {done && <Banner role="status" status="success" title={done} />}
      {stage !== "ARCHIVED" && <StageBar label="Challenge progress" steps={challengeSteps(challenge.status, false)} />}
      <FactTiles label="About this challenge" items={tiles(challenge, () => setEnded(true))} />
      {hasWinners && <Winners challenge={challenge} />}
      {brief.objective && <Text as="p" type="large" className="max-w-3xl whitespace-pre-wrap [overflow-wrap:anywhere]">{brief.objective}</Text>}
      {resources.length > 0 && <VStack as="section" gap={0}>
        <Heading level={2} weight="semibold">Files from {company.displayName}</Heading>
        <MediaGallery files={resources} />
      </VStack>}
      <HStack wrap="wrap" align="start" className="gap-x-12 gap-y-7">
        <TypedText title="What to do" text={brief.requirements} />
        <TypedText title="What to hand in" text={brief.deliverables} />
        <TypedText title="How the work is judged" text={brief.criteria?.join("\n") || "People at the company look at each proof: how well it answers the brief, how good the work is, and how clearly you explain it."} />
        {brief.skills?.length > 0 && <VStack as="section" gap={2} className="min-w-0 flex-[1_1_220px]"><Heading level={2} weight="semibold">Skills</Heading><Chips items={brief.skills} max={20} /></VStack>}
      </HStack>
      {rewards.length > 0 && <VStack as="section" gap={3}>
        <Heading level={2} weight="semibold">Prizes</Heading>
        <ul className="grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">{rewards.map((r, i) => {
          const { value, detail } = rewardText(r);
          return <li key={r.rank} className={`min-w-0 rounded-2xl p-5 ${matAt(i)}`}><Trophy size={26} aria-hidden="true" className="mb-6" /><Text className="block">{placeName(r.rank)}</Text><Text type="large" weight="semibold" className="block [overflow-wrap:anywhere]">{value}</Text>{detail && <Text size="sm" className="block [overflow-wrap:anywhere]">{detail}</Text>}</li>;
        })}</ul>
        <HStack gap={2} align="center"><Building2 size={16} aria-hidden="true" className="shrink-0 text-secondary" /><Text size="sm" color="secondary">Prizes come from {company.displayName}, not from Build The Proof.</Text></HStack>
      </VStack>}
      <ChallengeSubmit challenge={challenge} submission={submission} standing={standing} onSent={sent => { setSubmission(sent); setStanding(null); setChallenge(old => old && { ...old, joined: true, draft: null }); }} />
      <HStack><ReportButton targetType="CHALLENGE" targetId={challenge.id} label="Report this challenge" /></HStack>
    </VStack>
  );
}
