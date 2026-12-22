"use client";
import { useEffect, useState } from "react";
import { Bookmark, Briefcase, CalendarClock, Laptop, MapPin, Send, SignalHigh, Users, Wallet } from "lucide-react";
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
import { payFact } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import type { ProofDto, PublicOpportunityDto } from "@/types";
import { More, State, useBookmarks, useCollection } from "./collections";
import { Unknown } from "./shared";
import { Chips, GridSkeleton } from "./ui/cards";
import { FactTiles, RoleCover, type FactTile } from "./ui/cover";
import { ProofPicker } from "./ui/proof-picker";
import { TypedText } from "./ui/typed-text";
import { useCompanyCover } from "./use-company-cover";

const MAX_PROOFS = 5;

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

function ApplyForm({ opportunity, onSent }: { opportunity: PublicOpportunityDto; onSent: (applicationId: string | null) => void }) {
  const [coverNote, setCoverNote] = useState(""), [shareConsent, setShareConsent] = useState(false), [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState(""), [busy, setBusy] = useState(false);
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
      {choices.length > 0 && <ProofPicker proofs={choices} selected={selected} isFull={selected.length >= MAX_PROOFS} onToggle={toggle} hasMore={Boolean(proofs.cursor)} more={<More collection={proofs} />} />}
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
        <TypedText title="What you will do" text={opportunity.responsibilities} />
        <TypedText title="What they look for" text={opportunity.requirements} />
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
