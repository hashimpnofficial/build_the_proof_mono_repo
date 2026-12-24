"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Briefcase, BriefcaseBusiness, CalendarClock, GraduationCap, Laptop, MapPin, PenTool, SlidersHorizontal, Users, type LucideIcon } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Grid } from "@astryxdesign/core/Grid";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token, type TokenColor } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { deadlineInfo, postedAgo } from "@/lib/dates";
import { formatEnumLabel } from "@/lib/utils";
import type { PublicOpportunityDto } from "@/types";
import { More, State, useBookmarks, useCollection, useDebounced } from "./collections";
import { Media, RecordCard, type Fact } from "./ui/cards";
import { Pick, SaveButton, SearchBox } from "./ui/controls";
import { DoorArt } from "./ui/art";
import { Accent, PageHero } from "./ui/hero";

const CATEGORIES = [
  { id: "internships", label: "Internships", hint: "Gain real experience", Icon: GraduationCap, tint: "bg-[#dbe8ff] text-[#0062ff]", types: ["INTERNSHIP", "APPRENTICESHIP", "CAMPUS", "GRADUATE"] },
  { id: "jobs", label: "Jobs", hint: "Start your career", Icon: BriefcaseBusiness, tint: "bg-[#ffdcdc] text-[#e0202f]", types: ["FULL_TIME", "PART_TIME", "CONTRACT"] },
  { id: "freelance", label: "Freelance projects", hint: "Work on real projects", Icon: PenTool, tint: "bg-[#ffecc9] text-[#b86a00]", types: ["FREELANCE"] },
];
const LEVELS = ["INTERN", "ENTRY", "JUNIOR", "MID", "SENIOR", "LEAD"];
const TYPE_COLOR: Record<string, TokenColor> = { INTERNSHIP: "green", APPRENTICESHIP: "green", CAMPUS: "green", GRADUATE: "green", FREELANCE: "purple", CONTRACT: "orange" };

/** Place, work mode, deadline and openings, from stored fields only. Also used by Bookmarks. */
export function roleFacts(o: { workMode: string; location: { city: string; country: string } | null; applicationDeadline: string | null; headcount?: number }): Fact[] {
  const closing = deadlineInfo(o.applicationDeadline);
  return [
    ...(o.location ? [{ icon: <MapPin size={15} aria-hidden="true" />, label: `${o.location.city}, ${o.location.country}` }] : []),
    { icon: <Laptop size={15} aria-hidden="true" />, label: formatEnumLabel(o.workMode) },
    ...(closing ? [{ icon: <CalendarClock size={15} aria-hidden="true" />, label: closing.text }] : []),
    ...(o.headcount ? [{ icon: <Users size={15} aria-hidden="true" />, label: `${o.headcount} opening${o.headcount === 1 ? "" : "s"}` }] : []),
  ];
}

function Category({ label, hint, Icon, tint }: { label: string; hint: string; Icon: LucideIcon; tint: string }) {
  return (
    <HStack gap={3} align="center" className="text-start max-sm:flex-col! max-sm:gap-2! max-sm:text-center">
      <HStack aria-hidden="true" align="center" justify="center" className={`size-10 shrink-0 rounded-md ${tint}`}><Icon size={20} /></HStack>
      <VStack><Text weight="semibold" textWrap="balance">{label}</Text><Text size="sm" color="secondary" className="max-sm:hidden">{hint}</Text></VStack>
    </HStack>
  );
}

export function OpportunitiesPage() {
  const [q, setQ] = useState(() => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("q") ?? ""));
  const [category, setCategory] = useState(""), [workMode, setWorkMode] = useState(""), [city, setCity] = useState("");
  const [skill, setSkill] = useState(""), [level, setLevel] = useState(""), [sort, setSort] = useState("publishedAt");
  const [actionError, setActionError] = useState(""), [skills, setSkills] = useState<{ slug: string; name: string }[]>([]);
  const search = useDebounced(q).trim(), place = useDebounced(city).trim(), saved = useBookmarks("opportunity");
  useEffect(() => { apiClient("/skills?limit=100").then(r => setSkills(r.data)).catch(() => setSkills([])); }, []);

  const params = new URLSearchParams({ limit: "12", sort });
  if (search.length >= 2) params.set("q", search);
  if (place) params.set("city", place);
  if (workMode) params.set("workMode", workMode);
  if (skill) params.set("skillSlug", skill);
  if (level) params.set("experienceLevel", level);
  for (const type of CATEGORIES.find(c => c.id === category)?.types ?? []) params.append("type", type);
  const result = useCollection<PublicOpportunityDto>("/public/opportunities?" + params);
  const filtered = Boolean(search.length >= 2 || place || workMode || skill || level || category);

  const [isFiltersOpen, setFiltersOpen] = useState(false), inPanel = [place, workMode, skill, level].filter(Boolean).length;

  function reset() { setQ(""); setCity(""); setWorkMode(""); setSkill(""); setLevel(""); setCategory(""); setSort("publishedAt"); }
  async function bookmark(item: PublicOpportunityDto) {
    setActionError("");
    try {
      // The public list leaves ids out, so saving looks the role up first.
      const r = await apiClient("/public/companies/" + item.company.slug + "/opportunities/" + item.slug);
      await saved.toggle(r.data.id, "/opportunities/" + item.company.slug + "/" + item.slug);
    } catch (e) { setActionError(e instanceof Error ? e.message : "Could not save role."); }
  }
  const tile = "w-full rounded-2xl bg-muted px-4 py-3.5 max-sm:px-2 transition-shadow hover:shadow-low";

  return (
    <VStack gap={4}>
      <PageHero eyebrow="Opportunities" title={<>Your skills can<br />open <Accent>new doors.</Accent></>} text="Explore internships, jobs and freelance projects from real companies." art={<DoorArt className="h-full w-auto" />} note={["Build", "Apply", "Grow"]} />
      <Grid columns={{ minWidth: 165, max: 3 }} gap={3} role="group" aria-label="Opportunity categories" className="max-sm:grid-cols-3! max-sm:gap-2!">
        {CATEGORIES.map(c => (
          <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(category === c.id ? "" : c.id)} className={`${tile} ${category === c.id ? "ring-2 ring-accent-bg" : ""}`}>
            <Category {...c} />
          </button>
        ))}
      </Grid>
      <HStack gap={3} wrap="wrap" align="center">
        <SearchBox label="Search opportunities by role" placeholder="Search by role…" value={q} onChange={setQ} />
        <HStack gap={2} align="center" className="max-sm:w-full">
          <Text aria-hidden="true" className="max-sm:hidden">Sort by</Text>
          <Pick label="Sort opportunities" value={sort} onChange={v => setSort(v || "publishedAt")} options={[{ value: "publishedAt", label: "Latest" }, { value: "applicationDeadline", label: "Closing soon" }]} />
          <Button size="lg" className="sm:hidden" label={inPanel ? `Filters, ${inPanel} in use` : "Filters"} icon={<SlidersHorizontal size={16} />} aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>{inPanel ? `Filters (${inPanel})` : "Filters"}</Button>
        </HStack>
        <Drawer isOpen={isFiltersOpen} onOpenChange={setFiltersOpen} label="Filter opportunities" width={400} padding={0} experimental={{ isFullWidthOnMobile: true }}>
          <VStack className="min-h-full">
            <VStack gap={5} padding={6} className="flex-1">
              <HStack justify="between" align="center" gap={3}>
                <Heading level={2} weight="semibold">Filters</Heading>
                <Button size="lg" variant="ghost" label="Close" onClick={() => setFiltersOpen(false)} />
              </HStack>
              <TextInput label="Location" size="lg" width="100%" placeholder="City" value={city} onChange={setCity} />
              <Pick label="Work mode" isLabelHidden={false} width="100%" value={workMode} onChange={setWorkMode} options={[{ value: "", label: "Any work mode" }, ...["REMOTE", "HYBRID", "ON_SITE"].map(s => ({ value: s, label: formatEnumLabel(s) }))]} />
              <Pick label="Skill" isLabelHidden={false} width="100%" hasSearch value={skill} onChange={setSkill} options={[{ value: "", label: "Any skill" }, ...skills.map(s => ({ value: s.slug, label: s.name }))]} />
              <Pick label="Experience level" isLabelHidden={false} width="100%" value={level} onChange={setLevel} options={[{ value: "", label: "Any level" }, ...LEVELS.map(s => ({ value: s, label: formatEnumLabel(s) }))]} />
            </VStack>
            <HStack gap={3} justify="between" className="sticky bottom-0 border-t border-border bg-surface px-6 py-4">
              <Button size="lg" label="Clear all" isDisabled={!inPanel} onClick={() => { setCity(""); setWorkMode(""); setSkill(""); setLevel(""); }} />
              <Button size="lg" variant="primary" label="Show opportunities" onClick={() => setFiltersOpen(false)} />
            </HStack>
          </VStack>
        </Drawer>
      </HStack>
      <HStack gap={2} wrap="wrap" align="center">
        <HStack gap={2} wrap="wrap" className="max-sm:hidden">
          <TextInput label="Location" isLabelHidden size="lg" width={140} placeholder="City" value={city} onChange={setCity} />
          <Pick label="Work mode" width={170} value={workMode} onChange={setWorkMode} options={[{ value: "", label: "Any work mode" }, ...["REMOTE", "HYBRID", "ON_SITE"].map(s => ({ value: s, label: formatEnumLabel(s) }))]} />
          <Pick label="Skill" width={170} hasSearch value={skill} onChange={setSkill} options={[{ value: "", label: "Any skill" }, ...skills.map(s => ({ value: s.slug, label: s.name }))]} />
          <Pick label="Experience level" width={150} value={level} onChange={setLevel} options={[{ value: "", label: "Any level" }, ...LEVELS.map(s => ({ value: s, label: formatEnumLabel(s) }))]} />
        </HStack>
        {filtered && <Button variant="ghost" size="lg" label="Clear filters" onClick={reset} />}
        {!result.loading && !result.error && <Text color="secondary" size="sm" className="ms-auto"><span role="status">Showing {result.items.length}{result.cursor ? "+" : ""} {result.items.length === 1 ? "opportunity" : "opportunities"}</span></Text>}
      </HStack>
      {(saved.error || actionError) && <Text as="p" className="text-error"><span role="alert">{saved.error || actionError}</span></Text>}
      <Heading level={2} className="sr-only">Open opportunities</Heading>
      <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload}
        emptyTitle={filtered ? "No opportunities match" : "No open opportunities right now"}
        emptyText={filtered ? "Try removing a filter or searching for something broader." : "New roles appear here as companies publish them."}
        emptyAction={filtered ? <Button label="Clear all filters" onClick={reset} /> : undefined} />
      <VStack gap={3}>
        {result.items.map(o => {
          const path = "/opportunities/" + o.company.slug + "/" + o.slug, href = "/user" + path;
          return (
            <RecordCard key={path} title={o.title} href={href} by={o.company.displayName} text={o.description} chips={o.skills.map(s => s.name)} facts={roleFacts(o)}
              media={<Media src={o.company.logoUrl} fallback={<Briefcase size={34} />} />}
              badges={<><Token label={formatEnumLabel(o.type)} color={TYPE_COLOR[o.type] ?? "blue"} />{deadlineInfo(o.applicationDeadline)?.urgent && <Token label="Urgent" color="red" />}</>}
              aside={<><Text size="sm" color="secondary">{postedAgo(o.publishedAt)}</Text><SaveButton saved={saved.items.some(s => s.href === path)} title={o.title} isDisabled={!!saved.busy} onClick={() => void bookmark(o)} /></>}
              action={<Button variant="primary" size="lg" label={"Apply now: " + o.title} href={href + "#apply"} className="px-5"><HStack as="span" gap={2} align="center">Apply now <ArrowRight size={16} aria-hidden="true" /></HStack></Button>} />
          );
        })}
      </VStack>
      <More collection={result} />
    </VStack>
  );
}
