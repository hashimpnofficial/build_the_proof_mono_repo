"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Bookmark, Briefcase, CalendarDays, Clock3, Eye, FileText, Users, Zap } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { fullDay } from "@/lib/dates";
import { publicAppHref } from "@/lib/role-apps";
import { formatEnumLabel } from "@/lib/utils";
import { More, State, useCollection, useDebounced, type BookmarkCounts, type BookmarkItem } from "./collections";
import { roleFacts } from "./opportunities-page";
import { Media, RecordCard, type Fact } from "./ui/cards";
import { Pick, SaveButton, SearchBox } from "./ui/controls";
import { CardFan, FanLabel } from "./ui/art";
import { Accent, CtaBanner, PageHero } from "./ui/hero";

const KIND = {
  proof: { label: "Proof", color: "green", action: "View proof", Icon: FileText },
  opportunity: { label: "Opportunity", color: "purple", action: "View details", Icon: Briefcase },
  challenge: { label: "Challenge", color: "orange", action: "View challenge", Icon: Zap },
} as const;

function factsOf(s: BookmarkItem): Fact[] {
  if (s.type === "proof") return [
    { icon: <Eye size={15} aria-hidden="true" />, label: `${s.details.views.toLocaleString()} view${s.details.views === 1 ? "" : "s"}` },
    { icon: <Bookmark size={15} aria-hidden="true" />, label: `${s.details.saves.toLocaleString()} save${s.details.saves === 1 ? "" : "s"}` },
    { icon: <CalendarDays size={15} aria-hidden="true" />, label: "Created on " + fullDay(s.details.createdAt) },
  ];
  if (s.type === "opportunity") return [{ icon: <Briefcase size={15} aria-hidden="true" />, label: formatEnumLabel(s.details.type) }, ...roleFacts(s.details)];
  return [
    { icon: <Zap size={15} aria-hidden="true" />, label: formatEnumLabel(s.status) },
    ...(s.details.deadline ? [{ icon: <Clock3 size={15} aria-hidden="true" />, label: "Deadline " + fullDay(s.details.deadline) }] : []),
    { icon: <Users size={15} aria-hidden="true" />, label: `${s.details.participantCount} joined` },
  ];
}

/** Proofs and challenges show their cover; roles show the company logo. */
function Picture({ s }: { s: BookmarkItem }) {
  const { Icon } = KIND[s.type];
  const cover = s.type === "proof" ? s.imageUrl : s.type === "challenge" ? s.details.coverUrl : null;
  if (cover) return <Media fit="cover" src={cover} fallback={null} />;
  return <HStack className="sm:[&>*]:w-44"><Media src={s.type === "proof" ? null : s.imageUrl} fallback={<Icon size={34} />} /></HStack>;
}

export function BookmarksPage() {
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [sort, setSort] = useState("newest"), [error, setError] = useState(""), [busy, setBusy] = useState("");
  const [pendingProof, setPendingProof] = useState<string | null>(null);
  const search = useDebounced(q).trim();
  const result = useCollection<BookmarkItem>("/bookmarks?limit=12&sort=" + sort + (tab === "all" ? "" : "&type=" + tab) + (search ? "&q=" + encodeURIComponent(search) : ""));
  // Keep the last numbers on the tabs while the next list loads, so they don't flash to zero.
  const [counts, setCounts] = useState<BookmarkCounts>({ proof: 0, opportunity: 0, challenge: 0 });
  useEffect(() => { if (result.counts) setCounts(result.counts); }, [result.counts]);
  // Signing in from a public proof's Save button lands here with the proof to confirm.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("saveProof");
    if (id && /^[0-9a-f-]{36}$/i.test(id)) setPendingProof(id);
  }, []);

  async function savePending() {
    if (!pendingProof) return;
    try {
      await apiClient("/bookmarks/proof/" + pendingProof, { method: "PUT" });
      setPendingProof(null);
      window.history.replaceState(null, "", "/user/bookmarks");
      result.reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save proof."); }
  }
  async function remove(item: BookmarkItem) {
    setBusy(item.id); setError("");
    try { await apiClient("/bookmarks/" + item.type + "/" + item.id, { method: "DELETE" }); result.reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not remove bookmark."); }
    finally { setBusy(""); }
  }
  const explore = <Button variant="primary" size="lg" label="Explore opportunities" href="/user/opportunities" className="px-6"><HStack as="span" gap={2} align="center">Explore opportunities <ArrowRight size={16} aria-hidden="true" /></HStack></Button>;

  return (
    <VStack gap={4}>
      <PageHero eyebrow="Bookmarks" title={<>Your <Accent>saved opportunities.</Accent></>} text="Keep track of the opportunities, proofs and challenges you’re interested in." art={<CardFan className="h-full w-auto"><FanLabel mark="bookmark" lines={[]} /></CardFan>} note={["Save today.", "Build tomorrow."]} />
      {pendingProof && (
        <Card padding={4}>
          <HStack gap={3} align="center" wrap="wrap">
            <Heading level={2} className="flex-1">Save the proof you just viewed?</Heading>
            <Button variant="primary" label="Save this proof" onClick={() => void savePending()} />
            <Button label="Cancel" onClick={() => setPendingProof(null)} />
          </HStack>
        </Card>
      )}
      <HStack gap={3} wrap="wrap" align="center" justify="between">
        <TabList value={tab} onChange={setTab} size="lg" aria-label="Saved item types">
          <Tab value="all" label={`All (${counts.proof + counts.opportunity + counts.challenge})`} />
          <Tab value="opportunity" label={`Opportunities (${counts.opportunity})`} />
          <Tab value="proof" label={`Saved proofs (${counts.proof})`} />
          <Tab value="challenge" label={`Challenges (${counts.challenge})`} />
        </TabList>
        <HStack gap={2} align="center" className="max-w-full flex-1 basis-80 lg:max-w-lg">
          <SearchBox label="Search bookmarks" placeholder="Search your bookmarks…" value={q} onChange={setQ} className="min-w-0 flex-1" />
          <Text aria-hidden="true" textWrap="nowrap" className="hidden sm:inline">Sort by</Text>
          <Pick label="Sort bookmarks" width={130} value={sort} onChange={v => setSort(v || "newest")} options={[{ value: "newest", label: "Latest" }, { value: "oldest", label: "Oldest" }]} />
        </HStack>
      </HStack>
      {error && <Text as="p" className="text-error"><span role="alert">{error}</span></Text>}
      <Heading level={2} className="sr-only">Saved items</Heading>
      <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload} emptyTitle={search ? "No bookmarks match" : "Nothing saved here yet"} emptyText={search ? "Try another search." : "Use the bookmark button on any proof, role or challenge to keep it here."} />
      <VStack gap={3}>
        {result.items.map(s => {
          const kind = KIND[s.type], href = s.type === "proof" ? publicAppHref(s.href) : "/user" + s.href;
          return (
            <RecordCard key={s.type + s.id} title={s.title} href={href} by={s.author} text={s.description} chips={s.skills} facts={factsOf(s)} media={<Picture s={s} />}
              badges={<Token label={kind.label} color={kind.color} />}
              aside={<><Text size="sm" color="secondary">Saved on {fullDay(s.savedAt)}</Text><SaveButton saved title={s.title} isDisabled={busy === s.id} onClick={() => void remove(s)} /></>}
              action={<Button size="lg" label={kind.action + ": " + s.title} href={href}><HStack as="span" gap={2} align="center">{kind.action} <ArrowRight size={16} aria-hidden="true" /></HStack></Button>} />
          );
        })}
      </VStack>
      <More collection={result} />
      <CtaBanner icon={<HStack align="center" justify="center" className="size-16 rounded-2xl bg-surface shadow-low"><Bookmark size={32} fill="currentColor" className="text-accent-bg" /></HStack>} title="Keep exploring. Save what matters." text="Build your future by keeping track of the best opportunities, proofs and challenges." action={explore} />
    </VStack>
  );
}
