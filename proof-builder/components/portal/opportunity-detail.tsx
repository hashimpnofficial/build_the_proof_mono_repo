"use client";
import { useEffect, useState } from "react";
import { Bookmark, Briefcase, CalendarClock, Check, Laptop, MapPin, Send, SignalHigh, Users, Wallet } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { VStack } from "@astryxdesign/core/VStack";
import { EmptyState } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import { ApiError } from "@/lib/api/client";
import { applyToOpportunity, getPublicOpportunity } from "@/lib/data";
import { deadlineInfo, fullDay } from "@/lib/dates";
import { proofAttachIssues } from "@/lib/proof-readiness";
import { listItems, payFact } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import type { ProofDto, PublicOpportunityDto } from "@/types";
import { More, State, useBookmarks, useCollection } from "./collections";
import { Unknown } from "./shared";
import { Chips, GridSkeleton } from "./ui/cards";
import { FactTiles, RoleCover, WorkArt, type FactTile } from "./ui/cover";
import { useCompanyCover } from "./use-company-cover";

const MAX_PROOFS = 5;
/** Enough to choose from while the note and Send stay close by. */
const FIRST_SHOWN = 8;

function roleTiles(o: PublicOpportunityDto): FactTile[] {
  const pay = payFact(o.compensation), closing = o.applicationDeadline ? deadlineInfo(o.applicationDeadline) : null;
  return [
    ...(pay ? [{ icon: <Wallet size={22} />, ...pay }] : []),
    ...(o.location ? [{ icon: <MapPin size={22} />, value: `${o.location.city}, ${o.location.country}`, label: "Where" }] : []),
    { icon: <Laptop size={22} />, value: formatEnumLabel(o.workMode), label: "How you work" },
    { icon: <Briefcase size={22} />, value: formatEnumLabel(o.type), label: "Type" },
    { icon: <SignalHigh size={22} />, value: formatEnumLabel(o.experienceLevel), label: "Level" },
    ...(o.headcount ? [{ icon: <Users size={22} />, value: String(o.headcount), label: o.headcount === 1 ? "Opening" : "Openings" }] : []),
    ...(o.applicationDeadline ? [{ icon: <CalendarClock size={22} />, value: fullDay(o.applicationDeadline), label: !closing ? "Applications closed" : /^Closes (in|today|tomorrow)/.test(closing.text) ? closing.text : "Last day to apply" }] : []),
  ];
}

/** Text the company typed. Several lines read as a list; one paragraph stays a paragraph. */
function RoleText({ title, text }: { title: string; text: string | null | undefined }) {
  const items = listItems(text);
  if (!items.length) return null;
  return (
    <VStack as="section" gap={2} className="min-w-0 flex-[1_1_300px]">
      <Heading level={2} weight="semibold">{title}</Heading>
      {items.length === 1 ? <Text as="p" className="[overflow-wrap:anywhere]">{items[0]}</Text>
        : <ul className="grid list-none gap-2 p-0">{items.map((item, i) => <li key={i} className="flex gap-2.5"><Check size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-accent-bg" /><Text className="min-w-0 [overflow-wrap:anywhere]">{item}</Text></li>)}</ul>}
    </VStack>
  );
}

/** One proof to choose. The whole picture is the button; a proof that is not finished says what is missing. */
function ProofChoice({ proof, index, isSelected, isFull, onToggle }: { proof: ProofDto; index: number; isSelected: boolean; isFull: boolean; onToggle: () => void }) {
  const title = proof.title || "Untitled proof", issues = proofAttachIssues(proof), isBlocked = issues.length > 0;
  return (
    <li className="min-w-0">
      <button type="button" aria-pressed={isSelected} disabled={isBlocked || (isFull && !isSelected)} onClick={onToggle} data-testid="proof-choice" className="group block w-full cursor-pointer text-start disabled:cursor-not-allowed">
        <span className={`relative block rounded-2xl transition-shadow group-disabled:opacity-55 ${isSelected ? "ring-3 ring-accent-bg ring-offset-2" : "group-hover:not-disabled:shadow-med"}`}>
          <WorkArt src={proof.thumbnailUrl} title={title} index={index} pad="p-3.5 sm:p-5" />
          {!isBlocked && <span aria-hidden="true" className={`absolute end-2.5 top-2.5 grid size-8 place-items-center rounded-full border-2 ${isSelected ? "border-accent-bg bg-accent-bg text-white" : "border-[#8fa1c4] bg-surface"}`}>{isSelected && <Check size={18} strokeWidth={3} />}</span>}
        </span>
        <Text weight="semibold" className="mt-3 block [overflow-wrap:anywhere]">{title}</Text>
        <Text size="sm" color="secondary" className="block">{isBlocked ? `Finish this proof first: ${issues.join(", ")}.` : proof.skills.slice(0, 2).map(s => s.name).join(", ")}</Text>
      </button>
    </li>
  );
}

function ApplyForm({ opportunity, onSent }: { opportunity: PublicOpportunityDto; onSent: (applicationId: string | null) => void }) {
  const [coverNote, setCoverNote] = useState(""), [shareConsent, setShareConsent] = useState(false), [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState(""), [busy, setBusy] = useState(false), [isShowingAll, setIsShowingAll] = useState(false);
  const proofs = useCollection<ProofDto>("/proofs?limit=50");
  const choices = proofs.items.filter(p => p.status !== "ARCHIVED"), company = opportunity.company.displayName;
  const toggle = (id: string) => setSelected(prev => (prev.includes(id) ? prev.filter(p => p !== id) : prev.length >= MAX_PROOFS ? prev : [...prev, id]));

  async function apply() {
    if (!opportunity.id) return;
    setBusy(true); setFailure("");
    try {
      const sent = await applyToOpportunity(opportunity.id, { coverNote: coverNote || undefined, proofIds: selected, shareConsent });
      onSent(sent?.id ?? null);
    } catch (error) { setFailure(error instanceof Error ? error.message : "Could not send your application."); }
    finally { setBusy(false); }
  }

  return (
    <VStack gap={5}>
      <HStack justify="between" align="center" wrap="wrap" gap={2}>
        <Heading level={2} weight="semibold">Pick the work that fits this role</Heading>
        <Text color="secondary" role="status">{selected.length} of {MAX_PROOFS} chosen</Text>
      </HStack>
      <State loading={proofs.loading} error={proofs.error} empty={!choices.length} onRetry={proofs.reload} skeleton={<GridSkeleton label="Loading your proofs" cards={4} height={190} />}
        emptyTitle="You have no proofs yet" emptyText="A proof shows the company what you can do. You can also apply with only a note." emptyAction={<Button size="lg" label="Create a proof" href="/user/proofs/new" />} />
      {choices.length > 0 && <ul className="grid list-none grid-cols-2 gap-x-4 gap-y-6 p-0 md:grid-cols-3 xl:grid-cols-4">{(isShowingAll ? choices : choices.slice(0, FIRST_SHOWN)).map((p, i) => <ProofChoice key={p.id} proof={p} index={i} isSelected={selected.includes(p.id)} isFull={selected.length >= MAX_PROOFS} onToggle={() => toggle(p.id)} />)}</ul>}
      {!isShowingAll && choices.length > FIRST_SHOWN ? <HStack justify="center"><Button size="lg" label={`Show all ${choices.length}${proofs.cursor ? "+" : ""} proofs`} onClick={() => setIsShowingAll(true)} className="bg-surface" /></HStack> : <More collection={proofs} />}
      <HStack align="end" wrap="wrap" className="gap-x-7 gap-y-4">
        <VStack className="min-w-0 flex-[2_1_340px]">
          <TextArea id="application-cover-note" size="lg" width="100%" rows={4} label={"Note to " + company} isOptional placeholder="Say who you are and which proof fits this role best." value={coverNote} onChange={setCoverNote} />
        </VStack>
        <VStack gap={3} className="min-w-0 flex-[1_1_280px]">
          {selected.length > 0 && <CheckboxInput label={`I agree to share a copy of the chosen proofs and their files with ${company}, even if they are unlisted or private.`} value={shareConsent} onChange={setShareConsent} />}
          {failure && <Banner role="alert" status="error" title={failure} />}
          <Button variant="primary" size="lg" label={busy ? "Sending application…" : "Send application"} icon={<Send size={17} />} isLoading={busy} isDisabled={selected.length > 0 && !shareConsent} onClick={() => void apply()} className="h-11 w-full" />
        </VStack>
      </HStack>
    </VStack>
  );
}

export function OpportunityDetail({ companySlug, slug }: { companySlug: string; slug: string }) {
  const [opportunity, setOpportunity] = useState<PublicOpportunityDto | null>(null), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState("");
  const [sent, setSent] = useState<{ id: string | null } | null>(null);
  const cover = useCompanyCover(companySlug), saved = useBookmarks("opportunity");

  useEffect(() => {
    let cancelled = false;
    getPublicOpportunity(companySlug, slug)
      .then(res => { if (!cancelled) setOpportunity(res); })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Only "no such role" is a not-found; a network or server problem must not look like one.
        if (error instanceof ApiError && error.status === 404) setOpportunity(null);
        else setLoadError(error instanceof Error ? error.message : "Something went wrong.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [companySlug, slug]);

  // "Apply now" on the list links to #apply, which is not on the page yet when the browser looks for it.
  useEffect(() => { if (opportunity && window.location.hash === "#apply") document.getElementById("apply")?.scrollIntoView(); }, [opportunity]);

  if (loading) return <DetailSkeleton label="Loading opportunity" />;
  if (loadError) return <EmptyState title="Could not load this opportunity" description={`${loadError} Reload the page to try again.`} />;
  if (!opportunity) return <Unknown />;

  const { company, id } = opportunity, hasApplied = Boolean(opportunity.viewer?.hasApplied) || Boolean(sent);
  const applicationId = sent?.id ?? opportunity.viewer?.applicationId, trackHref = applicationId ? "/user/applications/" + applicationId : "/user/applications";
  const isSaved = saved.items.some(s => s.id === id);

  return (
    <VStack gap={8}>
      <RoleCover coverUrl={cover} logoUrl={company.logoUrl} backHref="/user/opportunities" backLabel="All opportunities" title={opportunity.title} by={company.displayName}
        actions={<>
          {id && <Button size="lg" label={isSaved ? "Saved" : "Save"} aria-pressed={isSaved} icon={<Bookmark size={17} fill={isSaved ? "currentColor" : "none"} />} isDisabled={saved.busy === id} onClick={() => void saved.toggle(id, `/opportunities/${companySlug}/${slug}`)} className="h-11 px-5" />}
          {hasApplied ? <Button variant="primary" size="lg" label="View my application" href={trackHref} className="h-11 px-5" /> : <Button variant="primary" size="lg" label="Apply with your work" href="#apply" className="h-11 px-5" />}
        </>} />
      {saved.error && <Banner role="alert" status="error" title={saved.error} />}
      <FactTiles label="About this role" items={roleTiles(opportunity)} />
      {opportunity.description && <Text as="p" type="large" className="max-w-3xl whitespace-pre-wrap [overflow-wrap:anywhere]">{opportunity.description}</Text>}
      <HStack wrap="wrap" align="start" className="gap-x-12 gap-y-7">
        <RoleText title="What you will do" text={opportunity.responsibilities} />
        <RoleText title="What they look for" text={opportunity.requirements} />
        {opportunity.skills.length > 0 && <VStack as="section" gap={2} className="min-w-0 flex-[1_1_220px]"><Heading level={2} weight="semibold">Skills</Heading><Chips items={opportunity.skills.map(s => s.name)} max={20} /></VStack>}
      </HStack>
      <VStack as="section" id="apply" aria-label="Apply" className="scroll-mt-20 rounded-3xl bg-muted p-4 sm:p-7">
        {hasApplied ? (
          <HStack gap={4} align="center" justify="between" wrap="wrap" role={sent ? "status" : undefined}>
            <VStack gap={0.5} className="min-w-0 flex-1 basis-72"><Heading level={2} weight="semibold">{sent ? "Your application was sent" : "You applied for this role"}</Heading><Text as="p" color="secondary">Follow its progress and see what {company.displayName} says in your applications.</Text></VStack>
            <Button variant="primary" size="lg" label="Track this application" href={trackHref} className="h-11 px-6" />
          </HStack>
        ) : <ApplyForm opportunity={opportunity} onSent={applicationId => setSent({ id: applicationId })} />}
      </VStack>
    </VStack>
  );
}
