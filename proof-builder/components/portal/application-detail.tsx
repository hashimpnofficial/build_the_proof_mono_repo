"use client";
import { useEffect, useState } from "react";
import { Briefcase, ExternalLink, Video } from "lucide-react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { DetailSkeleton } from "@/components/common/skeleton";
import { apiClient } from "@/lib/api/client";
import { trackSteps } from "@/lib/application-groups";
import { fullDay } from "@/lib/dates";
import { howToJoin, interviewStatus, nextInterview } from "@/lib/role-detail";
import { publicAppHref } from "@/lib/role-apps";
import { formatEnumLabel } from "@/lib/utils";
import type { BuilderApplicationDto, InterviewDto } from "@/types";
import { Media } from "./ui/cards";
import { RoleCover, StageBar, WorkArt } from "./ui/cover";
import { useCompanyCover } from "./use-company-cover";

const STAGE_TEXT: Record<string, string> = { APPLIED: "You applied", UNDER_REVIEW: "Your application is under review", SHORTLISTED: "You were shortlisted", INTERVIEW: "You reached the interview stage", HIRED: "You were hired", REJECTED: "You were not selected" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** The interview to get ready for: a calendar leaf, what it is, and the link when there is one. */
function InterviewTicket({ interview, company }: { interview: InterviewDto; company: string }) {
  const at = new Date(interview.scheduledAt), { link, mode, place } = howToJoin(interview);
  return (
    <HStack as="section" aria-label="Next interview" className="flex-col overflow-hidden rounded-2xl bg-accent-muted sm:flex-row">
      <VStack aria-hidden="true" justify="center" className="shrink-0 bg-accent-bg px-6 py-5 text-white">
        <Text type="inherit" weight="bold" className="font-heading text-4xl leading-none">{at.getDate()}</Text>
        <Text type="inherit" weight="semibold" className="mt-1">{at.toLocaleDateString(undefined, { month: "long" })}</Text>
      </VStack>
      <HStack gap={4} align="center" justify="between" wrap="wrap" className="min-w-0 flex-1 px-6 py-5">
        <VStack gap={0.5} className="min-w-0">
          <Heading level={2} weight="semibold">{mode === "Google Meet" ? "Interview on Google Meet" : `${formatEnumLabel(interview.type)} interview`}</Heading>
          <Text as="p">{when(interview.scheduledAt)}</Text>
          <Text as="p" color="secondary" className="[overflow-wrap:anywhere]">{interview.durationMinutes} minutes with {company}{place ? `. Place: ${place}` : ""}</Text>
          {interview.instructions && <Text as="p" className="mt-2 max-w-2xl whitespace-pre-wrap [overflow-wrap:anywhere]"><Text type="inherit" weight="semibold">Interview Instructions: </Text>{interview.instructions}</Text>}
        </VStack>
        {link && <Button variant="primary" size="lg" label="Open meeting link" icon={<Video size={18} />} href={link} target="_blank" rel="noreferrer" className="h-11 px-6" />}
      </HStack>
    </HStack>
  );
}

function SentWork({ proofs }: { proofs: BuilderApplicationDto["proofs"] }) {
  const columns = proofs.length === 1 ? "max-w-3xl" : proofs.length === 2 ? "md:grid-cols-[3fr_2fr]" : "sm:grid-cols-2 xl:grid-cols-3";
  return (
    <ul className={`grid list-none items-start gap-5 p-0 ${columns}`}>
      {proofs.map((p, i) => (
        <li key={p.proofId} data-testid="sent-proof" className="min-w-0">
          <WorkArt src={p.thumbnailUrl} title={p.snapshotTitle} index={i} />
          <Heading level={3} weight="semibold" className="mt-3">{p.snapshotTitle}</Heading>
          {p.snapshotSummary && <Text as="p" color="secondary" maxLines={2} hasTruncateTooltip={false}>{p.snapshotSummary}</Text>}
          {p.proofAvailable && <Link href={publicAppHref("/proofs/" + p.snapshotSlug)} target="_blank" rel="noreferrer" weight="semibold" label={"View proof: " + p.snapshotTitle}><HStack as="span" gap={1.5} align="center">View proof <ExternalLink size={14} aria-hidden="true" /></HStack></Link>}
        </li>
      ))}
    </ul>
  );
}

export function ApplicationDetail({ id }: { id: string }) {
  const [app, setApp] = useState<BuilderApplicationDto | null>(null), [error, setError] = useState("");
  const [busy, setBusy] = useState(false), [confirming, setConfirming] = useState(false);
  const cover = useCompanyCover(app?.opportunity.company.slug);
  useEffect(() => { apiClient("/applications/" + id).then(r => setApp(r.data)).catch(e => setError(e.message)); }, [id]);

  async function withdraw() {
    setBusy(true); setError("");
    try {
      const r = await apiClient("/applications/" + id + "/withdraw", { method: "POST" });
      if (r?.data) setApp(r.data);
      else setApp(a => (a ? { ...a, withdrawnAt: new Date().toISOString() } : a));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not withdraw."); }
    finally { setBusy(false); setConfirming(false); }
  }

  if (!app) {
    return error
      ? <VStack gap={4} align="start"><Banner role="alert" status="error" title="Could not load this application" description={error} /><Button size="lg" label="All applications" href="/user/applications" /></VStack>
      : <DetailSkeleton label="Loading application details" />;
  }

  const { opportunity: role } = app, company = role.company.displayName, isRejected = app.stage === "REJECTED";
  const place = role.workMode === "REMOTE" || !role.location ? formatEnumLabel(role.workMode) : `${role.location.city}, ${role.location.country}`;
  const isOpen = !app.withdrawnAt && !["HIRED", "REJECTED"].includes(app.stage);
  const next = isOpen ? nextInterview(app.interviews) : null;
  const others = (app.interviews ?? []).filter(i => i.id !== next?.id);
  const history = [
    ...(app.withdrawnAt ? [{ id: "withdrawn", text: "You withdrew your application", at: app.withdrawnAt, message: null }] : []),
    ...[...app.stageEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(e => ({ id: e.id, text: STAGE_TEXT[e.toStage] ?? formatEnumLabel(e.toStage), at: e.createdAt, message: e.message })),
  ];
  // Older applications have no event for the day they were sent.
  if (!app.stageEvents.some(e => e.toStage === "APPLIED")) history.push({ id: "applied", text: STAGE_TEXT.APPLIED!, at: app.createdAt, message: null });

  return (
    <VStack gap={8}>
      <RoleCover coverUrl={cover} logoUrl={role.company.logoUrl} backHref="/user/applications" backLabel="All applications" title={role.title}
        by={[company, formatEnumLabel(role.type), place].join(", ")}
        actions={<Button size="lg" label="View role" icon={<Briefcase size={17} />} href={`/user/opportunities/${role.company.slug}/${role.slug}`} className="h-11 px-5" />} />
      {error && <Banner role="alert" status="error" title={error} />}
      {app.withdrawnAt && <Banner status="info" title="You withdrew this application" description={`Withdrawn on ${fullDay(app.withdrawnAt)}. ${company} is no longer reviewing it.`} />}
      {isRejected && !app.withdrawnAt && <Banner status="info" title="You were not selected for this role" description={app.candidateMessage ? undefined : `${company} finished reviewing your application and did not add a message.`} />}
      <StageBar steps={trackSteps(app)} isClosed={Boolean(app.withdrawnAt)} />
      {next && <InterviewTicket interview={next} company={company} />}
      {app.candidateMessage && (
        <HStack as="section" aria-label={"Message from " + company} gap={4} align="start">
          <Media size="sm" src={role.company.logoUrl} fallback={<Briefcase size={24} />} />
          <VStack gap={1} className="min-w-0 max-w-3xl">
            <Heading level={2} weight="semibold" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{app.candidateMessage}</Heading>
            <Text color="secondary" size="sm">{company}, {fullDay(app.stageChangedAt)}</Text>
          </VStack>
        </HStack>
      )}
      <VStack as="section" gap={4} aria-labelledby="sent-work">
        <Heading level={2} weight="semibold" id="sent-work">The work you sent</Heading>
        {app.proofs.length ? <SentWork proofs={app.proofs} /> : <Text as="p" color="secondary">You applied without attaching a proof.</Text>}
      </VStack>
      <HStack wrap="wrap" align="start" className="gap-x-12 gap-y-7">
        {app.coverNote && (
          <VStack as="section" gap={2} className="min-w-0 flex-[3_1_340px]">
            <Heading level={2} weight="semibold">Your note</Heading>
            <Text as="p" type="large" className="max-w-2xl whitespace-pre-wrap [overflow-wrap:anywhere]">{app.coverNote}</Text>
          </VStack>
        )}
        <VStack as="section" gap={2} className="min-w-0 flex-[2_1_280px]">
          <Heading level={2} weight="semibold">What has happened</Heading>
          <ul className="list-none p-0">
            {history.map((h, i) => <li key={h.id} className="flex justify-between gap-4 border-b border-border py-2.5"><VStack className="min-w-0"><Text weight={i === 0 ? "semibold" : "normal"}>{h.text}</Text>{h.message && h.message !== app.candidateMessage && <Text size="sm" color="secondary" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{h.message}</Text>}</VStack><Text color="secondary" className="shrink-0">{fullDay(h.at)}</Text></li>)}
          </ul>
          {others.length > 0 && <>
            <Heading level={3} weight="semibold" className="mt-3">{next ? "Other interviews" : "Interviews"}</Heading>
            <ul className="list-none p-0">{others.map(i => <li key={i.id} className="flex flex-wrap justify-between gap-x-4 border-b border-border py-2.5"><Text>{formatEnumLabel(i.type)} interview, {when(i.scheduledAt)}</Text><Text color="secondary">{interviewStatus(i)}</Text></li>)}</ul>
          </>}
        </VStack>
      </HStack>
      {isOpen && (
        <HStack justify="between" align="center" wrap="wrap" gap={3} className="border-t border-border pt-4">
          <Text color="secondary">No longer interested in this role?</Text>
          <Button variant="ghost" size="lg" label="Withdraw application" onClick={() => setConfirming(true)} className="text-error!" />
        </HStack>
      )}
      <AlertDialog isOpen={confirming} onOpenChange={setConfirming} title="Withdraw this application?" description={`${company} will be told that you are no longer interested. This cannot be undone.`} cancelLabel="Keep application" actionLabel="Withdraw application" actionVariant="destructive" isActionLoading={busy} onAction={() => void withdraw()} />
    </VStack>
  );
}
