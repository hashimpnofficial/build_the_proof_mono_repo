"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ArrowRight, Bookmark, Briefcase, CalendarDays, CheckCircle2, ChevronDown, FileText, IndianRupee, LayoutGrid, MapPin, Send, SignalHigh, Star, Users, Wallet } from "lucide-react";
import NextLink from "next/link";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { VStack } from "@astryxdesign/core/VStack";
import { EmptyState } from "@/components/common";
import { DetailSkeleton } from "@/components/common/skeleton";
import { ApiError } from "@/lib/api/client";
import { applyToOpportunity, getPublicOpportunity, useAuthProfile } from "@/lib/data";
import { deadlineInfo, fullDay } from "@/lib/dates";
import { proofAttachIssues } from "@/lib/proof-readiness";
import { listItems, payFact } from "@/lib/role-detail";
import { formatEnumLabel } from "@/lib/utils";
import type { ProofDto, PublicOpportunityDto } from "@/types";
import { More, State, useBookmarks, useCollection } from "./collections";
import { Unknown } from "./shared";
import { DeskArt, PlaneArt } from "./ui/art";
import { Chips, GridSkeleton } from "./ui/cards";
import type { FactTile } from "./ui/cover";
import { ProofPicker } from "./ui/proof-picker";

const MAX_PROOFS = 5, MAX_LETTER = 1000;
/** A description longer than the two lines in the header is also given in full under Job Details. */
const SHORT_TEXT = 110;

const isClosed = (o: PublicOpportunityDto) => Boolean(o.applicationDeadline) && new Date(o.applicationDeadline!).getTime() <= Date.now();

function roleFacts(o: PublicOpportunityDto): FactTile[] {
  const pay = payFact(o.compensation), closing = o.applicationDeadline ? deadlineInfo(o.applicationDeadline) : null;
  const place = o.location && o.workMode !== "REMOTE" ? [o.location.city, o.location.region ?? o.location.country].join(", ") : null;
  return [
    ...(pay ? [{ icon: o.compensation?.currency === "INR" ? <IndianRupee size={20} /> : <Wallet size={20} />, ...pay }] : []),
    { icon: <MapPin size={20} />, value: place ?? formatEnumLabel(o.workMode), label: place && o.workMode === "HYBRID" ? "Hybrid work" : "Work location" },
    { icon: <Briefcase size={20} />, value: formatEnumLabel(o.type), label: "Type" },
    { icon: <SignalHigh size={20} />, value: formatEnumLabel(o.experienceLevel), label: "Level" },
    ...(o.headcount ? [{ icon: <Users size={20} />, value: String(o.headcount), label: o.headcount === 1 ? "Opening" : "Openings" }] : []),
    ...(o.applicationDeadline ? [{ icon: <CalendarDays size={20} />, value: fullDay(o.applicationDeadline), label: isClosed(o) ? "Applications closed" : closing && /^Closes (in|today|tomorrow)/.test(closing.text) ? closing.text : "Last day to apply" }] : []),
  ];
}

function RoleHeader({ opportunity: o, actions }: { opportunity: PublicOpportunityDto; actions: ReactNode }) {
  const closed = isClosed(o);
  return (
    <VStack as="header" data-testid="role-header" className="overflow-hidden rounded-3xl border border-border bg-surface">
      <VStack gap={3} align="start" className="wash-sky @container relative isolate overflow-hidden px-5 py-5 sm:min-h-72 sm:px-6">
        <HStack aria-hidden="true" className="pointer-events-none absolute inset-y-0 end-0 -z-10 hidden items-end sm:flex"><DeskArt className="h-auto w-[46cqw] max-w-[460px] overflow-visible" /></HStack>
        <HStack gap={2} wrap="wrap" className="w-full" justify="between"><Button size="lg" label="Back" aria-label="Back to all opportunities" icon={<ArrowRight size={16} className="rotate-180" />} href="/user/opportunities" className="rounded-full bg-surface px-5" />{actions}</HStack>
        <VStack gap={3} align="start" className="min-w-0 sm:max-w-[52%]">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 ${closed ? "bg-muted" : "bg-[#cdebd6] text-[#0b4a2b]"}`}><span aria-hidden="true" className={`size-2.5 rounded-full ${closed ? "bg-[#6b7191]" : "bg-[#0b9d5f]"}`} /><Text type="inherit" size="sm" weight="semibold">{closed ? "Applications closed" : "Open Opportunity"}</Text></span>
          <Heading level={1} type="display-1" weight="bold" textWrap="balance" className="[overflow-wrap:anywhere]">{o.title}</Heading>
          <HStack gap={3} align="center">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#0b0b45] text-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- API media uses signed URLs. */}
              {o.company.logoUrl ? <img src={o.company.logoUrl} alt="" className="size-full bg-white object-contain" /> : <Text type="inherit" weight="bold" className="type-card-title">{o.company.displayName.slice(0, 1).toUpperCase()}</Text>}
            </span>
            <Text type="large" weight="semibold" className="[overflow-wrap:anywhere]">{o.company.displayName}</Text>
          </HStack>
          {o.description && <Text as="p" maxLines={2} hasTruncateTooltip={false} className="max-w-md [overflow-wrap:anywhere]">{o.description}</Text>}
        </VStack>
      </VStack>
      <ul aria-label="About this role" className="grid list-none grid-cols-2 gap-2 p-3 sm:flex sm:flex-wrap xl:max-2xl:grid xl:max-2xl:grid-cols-3">
        {roleFacts(o).map(f => (
          <li key={f.label} className="flex min-w-0 items-center gap-2 rounded-2xl border border-border px-2.5 py-2.5 last:odd:col-span-full sm:flex-auto">
            <span aria-hidden="true" className="shrink-0 text-accent-bg">{f.icon}</span>
            <VStack className="min-w-0"><Text weight="semibold" className="[overflow-wrap:anywhere]">{f.value}</Text><Text size="sm" color="secondary">{f.label}</Text></VStack>
          </li>
        ))}
      </ul>
    </VStack>
  );
}

function DetailSection({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <VStack as="section" gap={2} className="border-t border-border py-4 first:border-t-0 first:pt-1">
      <HStack gap={3} align="center"><span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-muted text-accent-bg">{icon}</span><Heading level={3} weight="semibold">{title}</Heading></HStack>
      <div className="ps-9">{children}</div>
    </VStack>
  );
}

/** Text the company typed. Several lines read as a list; one paragraph stays a paragraph. */
function Written({ text }: { text: string }) {
  const items = listItems(text);
  if (items.length < 2) return <Text as="p" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{items[0] ?? text}</Text>;
  return <ul className="grid list-disc gap-1.5 ps-4 marker:text-primary">{items.map((item, i) => <li key={i}><Text className="[overflow-wrap:anywhere]">{item}</Text></li>)}</ul>;
}

/** Beside the form it takes the form's height and scrolls inside; on narrow screens it is as long as its text. */
function JobDetails({ opportunity: o }: { opportunity: PublicOpportunityDto }) {
  const [isOpen, setIsOpen] = useState(true), id = useId();
  const tick = <CheckCircle2 size={17} />;
  const sections = [
    (o.description?.length ?? 0) > SHORT_TEXT && <DetailSection key="about" title="About this role" icon={<FileText size={16} />}><Text as="p" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{o.description}</Text></DetailSection>,
    o.responsibilities?.trim() && <DetailSection key="do" title="Responsibilities" icon={tick}><Written text={o.responsibilities} /></DetailSection>,
    o.requirements?.trim() && <DetailSection key="need" title="Requirements" icon={tick}><Written text={o.requirements} /></DetailSection>,
    o.skills.length > 0 && <DetailSection key="skills" title="Skills" icon={<Star size={16} fill="currentColor" />}><Chips items={o.skills.map(s => s.name)} max={20} /></DetailSection>,
  ].filter(Boolean);
  return (
    <VStack as="section" aria-labelledby={id + "-title"} className={`overflow-hidden rounded-3xl border border-border bg-surface ${isOpen ? "xl:min-h-[420px] xl:flex-1" : ""}`}>
      <h2 id={id + "-title"} className="m-0">
        <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(v => !v)} className="flex w-full cursor-pointer items-center gap-4 bg-accent-muted px-5 py-3.5 text-start text-primary">
          <Briefcase size={26} aria-hidden="true" className="shrink-0 text-accent-bg" /><span className="flex-1">Job Details</span><ChevronDown size={22} aria-hidden="true" className={`shrink-0 text-accent-bg transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} />
        </button>
      </h2>
      {isOpen && (
        <div className="relative xl:flex-1">
          {/* It scrolls, so it takes the keyboard focus too. */}
          <div id={id} role="region" aria-labelledby={id + "-title"} tabIndex={0} className="px-5 py-3 xl:absolute xl:inset-0 xl:overflow-y-auto">
            {sections.length ? sections : <Text as="p" color="secondary">The company did not add more details.</Text>}
          </div>
        </div>
      )}
    </VStack>
  );
}

function YourProfile() {
  const { profile } = useAuthProfile();
  if (!profile) return null;
  return (
    <VStack as="section" gap={2} aria-labelledby="your-profile">
      <Heading level={3} weight="semibold" id="your-profile">Your Profile</Heading>
      <HStack gap={4} align="center" className="rounded-2xl bg-accent-muted px-4 py-3">
        <Avatar src={profile.avatarUrl ?? undefined} name={profile.name} size={60} tooltip={false} />
        <VStack className="min-w-0 flex-1">
          <Text weight="semibold" className="type-card-title [overflow-wrap:anywhere]">{profile.name}</Text>
          {profile.location ? <HStack gap={1.5} align="center"><MapPin size={15} aria-hidden="true" className="shrink-0 text-accent-bg" /><Text size="sm">{profile.location}</Text></HStack> : profile.headline && <Text size="sm" maxLines={1} hasTruncateTooltip={false}>{profile.headline}</Text>}
        </VStack>
        {/* A new tab, so a letter that is half written stays here. */}
        <Link href="/user/profile" target="_blank" rel="noreferrer" weight="semibold" label="View Profile, opens in a new tab"><HStack as="span" gap={1.5} align="center" className="min-h-11 whitespace-nowrap">View Profile <ArrowRight size={16} aria-hidden="true" /></HStack></Link>
      </HStack>
    </VStack>
  );
}

function ApplyForm({ opportunity, onSent }: { opportunity: PublicOpportunityDto; onSent: (applicationId: string | null) => void }) {
  const [coverNote, setCoverNote] = useState(""), [shareConsent, setShareConsent] = useState(false), [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState(""), [busy, setBusy] = useState(false);
  const proofs = useCollection<ProofDto>("/proofs?limit=50"), company = opportunity.company.displayName;
  // Only a few fit beside the job, so the ones that can be sent come first.
  const open = proofs.items.filter(p => p.status !== "ARCHIVED"), isReady = (p: ProofDto) => proofAttachIssues(p).length === 0;
  const choices = [...open.filter(isReady), ...open.filter(p => !isReady(p))];
  const toggle = (id: string) => setSelected(prev => (prev.includes(id) ? prev.filter(p => p !== id) : prev.length >= MAX_PROOFS ? prev : [...prev, id]));

  async function apply() {
    if (!opportunity.id) return;
    setBusy(true); setFailure("");
    try {
      const sent = await applyToOpportunity(opportunity.id, { coverNote: coverNote.trim() || undefined, proofIds: selected, shareConsent });
      onSent(sent?.id ?? null);
    } catch (error) { setFailure(error instanceof Error ? error.message : "Could not send your application."); }
    finally { setBusy(false); }
  }

  return (
    <VStack gap={5}>
      <TextArea id="application-cover-note" size="lg" width="100%" rows={4} label="Cover Letter" isOptional placeholder="Explain why you’re the best fit for the job…" value={coverNote} onChange={setCoverNote} maxLength={MAX_LETTER} htmlMaxLength={MAX_LETTER} />
      <VStack gap={3}>
        <HStack justify="between" align="center" wrap="wrap" gap={2}>
          <HStack gap={3} align="center"><LayoutGrid size={22} aria-hidden="true" className="text-accent-bg" /><Heading level={3} weight="semibold">Pick the work that fits this role</Heading></HStack>
          <Text size="sm" role="status">{selected.length} of {MAX_PROOFS} chosen</Text>
        </HStack>
        <State loading={proofs.loading} error={proofs.error} empty={!choices.length} onRetry={proofs.reload} skeleton={<GridSkeleton label="Loading your proofs" cards={3} height={150} minWidth={120} max={3} />}
          emptyTitle="You have no proofs yet" emptyText="A proof shows the company what you can do. You can also apply with only a cover letter." emptyAction={<Button size="lg" label="Create a proof" href="/user/proofs/new" />} />
        {choices.length > 0 && <ProofPicker isCompact proofs={choices} selected={selected} isFull={selected.length >= MAX_PROOFS} onToggle={toggle} hasMore={Boolean(proofs.cursor)} more={<More collection={proofs} />} />}
        {selected.length > 0 && <CheckboxInput label={`I agree to share a copy of the chosen proofs and their files with ${company}, even if they are unlisted or private.`} value={shareConsent} onChange={setShareConsent} />}
      </VStack>
      <YourProfile />
      {failure && <Banner role="alert" status="error" title={failure} />}
      <VStack gap={1}>
        <Button variant="primary" size="lg" label={busy ? "Sending application…" : "Send Application"} icon={<Send size={18} />} isLoading={busy} isDisabled={selected.length > 0 && !shareConsent} onClick={() => void apply()} className="h-12 w-full rounded-2xl" />
        <Button variant="ghost" size="lg" label="Cancel" href="/user/opportunities" className="h-11 w-full" />
      </VStack>
    </VStack>
  );
}

function ApplyPanel({ title, text, children, isShort = false, ...rest }: { title: string; text: string; children: ReactNode; /** Ends after its button instead of matching the height of the job. */ isShort?: boolean; role?: "status" }) {
  return (
    <VStack as="section" id="apply" aria-label="Apply" className={`scroll-mt-20 overflow-hidden rounded-3xl border border-border bg-surface ${isShort ? "self-start" : ""}`}>
      <VStack gap={1.5} className="wash-sky relative isolate px-5 pb-6 pt-8 sm:pt-12" {...rest}>
        <PlaneArt className="pointer-events-none absolute end-4 top-4 -z-10 h-20 w-auto max-sm:hidden" />
        <Heading level={2} weight="bold">{title}</Heading>
        <Text as="p">{text}</Text>
      </VStack>
      <div className="px-5 pb-5 pt-4">{children}</div>
    </VStack>
  );
}

export function OpportunityDetail({ companySlug, slug }: { companySlug: string; slug: string }) {
  const [opportunity, setOpportunity] = useState<PublicOpportunityDto | null>(null), [loading, setLoading] = useState(true), [loadError, setLoadError] = useState("");
  const [sent, setSent] = useState<{ id: string | null } | null>(null);
  const saved = useBookmarks("opportunity");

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
  // Beside the job the form is already in view, so only the one-column page has to move.
  useEffect(() => { if (opportunity && window.location.hash === "#apply" && !window.matchMedia("(min-width: 1280px)").matches) document.getElementById("apply")?.scrollIntoView(); }, [opportunity]);

  if (loading) return <DetailSkeleton label="Loading opportunity" />;
  if (loadError) return <EmptyState title="Could not load this opportunity" description={`${loadError} Reload the page to try again.`} />;
  if (!opportunity) return <Unknown />;

  const { company, id } = opportunity, hasApplied = Boolean(opportunity.viewer?.hasApplied) || Boolean(sent);
  const applicationId = sent?.id ?? opportunity.viewer?.applicationId, trackHref = applicationId ? "/user/applications/" + applicationId : "/user/applications";
  const isSaved = saved.items.some(s => s.id === id);

  return (
    <VStack gap={4}>
      {saved.error && <Banner role="alert" status="error" title={saved.error} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <VStack gap={4} className="min-w-0">
          <RoleHeader opportunity={opportunity} actions={<HStack gap={2}>
            {id && <Button size="lg" label={isSaved ? "Saved" : "Save"} aria-pressed={isSaved} icon={<Bookmark size={17} fill={isSaved ? "currentColor" : "none"} />} isDisabled={saved.busy === id} onClick={() => void saved.toggle(id, `/opportunities/${companySlug}/${slug}`)} className="rounded-full bg-surface px-5" />}
            {!hasApplied && !isClosed(opportunity) && <NextLink href="#apply" className="inline-flex min-h-10 items-center rounded-full bg-accent-bg px-5 font-semibold text-white xl:hidden">Apply</NextLink>}
          </HStack>} />
          <JobDetails opportunity={opportunity} />
        </VStack>
        {hasApplied ? (
          <ApplyPanel isShort role={sent ? "status" : undefined} title={sent ? "Your application was sent" : "You applied for this role"} text={`Follow its progress and see what ${company.displayName} says in your applications.`}>
            <Button variant="primary" size="lg" label="Track this application" href={trackHref} className="h-12 w-full rounded-2xl" />
          </ApplyPanel>
        ) : isClosed(opportunity) ? (
          <ApplyPanel isShort title="Applications are closed" text={`The last day to apply was ${fullDay(opportunity.applicationDeadline!)}.`}>
            <Button variant="primary" size="lg" label="See other opportunities" href="/user/opportunities" className="h-12 w-full rounded-2xl" />
          </ApplyPanel>
        ) : <ApplyPanel title="Apply for this Job" text="Showcase your best work and tell us why you’re a great fit."><ApplyForm opportunity={opportunity} onSent={applicationId => setSent({ id: applicationId })} /></ApplyPanel>}
      </div>
    </VStack>
  );
}
