"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Trash2 } from "@/lib/icons";
import { useWorkspace, canRecruit } from "@/lib/workspace";
import { apiClient } from "@/lib/api/client";
import { csvCell, usePagedCollection, type TalentCandidate, type TalentProof } from "@/lib/workspace-api";
import { publicAppHref } from "@/lib/role-apps";
import { isFiltered, NO_FILTERS, proofFromTalent, readTalentSearch, talentParams, type TalentSearch } from "@/lib/talent-filters";
import { PageHero, SavedArt, TalentArt } from "./hero";
import { TalentRow } from "./talent-card";
import { TalentToolbar } from "./talent-filters";
import { TalentProofCard } from "./talent-proof-card";
import { Drawer, Empty, Feedback, Skeleton } from "./ui";

const NO_CHOICES = { category: "", skill: "", role: "", location: "", availability: "" };

/** What the list shows, a moment after the last keystroke. */
function useSettled(value: TalentSearch): TalentSearch {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), 250); return () => clearTimeout(timer); }, [value]);
  return settled;
}

function Heading({ text, search, onClear, children }: { text: string; search: TalentSearch; onClear: () => void; children: React.ReactNode }) {
  return <div className="results-heading"><h2 aria-live="polite">{text}</h2>{isFiltered(search) && <button type="button" className="text-link" onClick={onClear}>Clear all</button>}<div className="actions">{children}</div></div>;
}

/** Find Talent: published work first. A proof opens its own page, where the company can hire or see the builder. */
export function FindTalent() {
  const { data } = useWorkspace(), company = data.company!, params = useSearchParams(), pathname = usePathname();
  const [search, setSearch] = useState(() => readTalentSearch(params)), settled = useSettled(search);
  const address = useRef(talentParams(search));
  // The search box at the top of every page changes the address while this page is open.
  useEffect(() => {
    const next = readTalentSearch(new URLSearchParams(window.location.search)), key = talentParams(next);
    if (key !== address.current) { address.current = key; setSearch(next); }
  }, [params]);
  useEffect(() => {
    const key = talentParams(settled);
    if (key !== address.current) { address.current = key; window.history.replaceState(null, "", pathname + (key ? "?" + key : "")); }
  }, [settled, pathname]);
  const { items, total, cursor, loading, busy, error, more } = usePagedCollection<TalentProof>(`/companies/${company.id}/talent-proofs?${new URLSearchParams({ ...settled, limit: "20" })}`);
  return (
    <div className="page-stack">
      <PageHero eyebrow="Discover" title="Find Talent" text="See real project proofs first. Then connect with the right talent." art={<TalentArt />} />
      <TalentToolbar value={search} onChange={setSearch} searchLabel="Search proofs" placeholder="Search by project, skill or name…" categories={data.skillCategories.map(c => ({ value: c.slug, label: c.name }))} skills={data.skills.map(s => ({ value: s.slug, label: s.name }))} />
      <Feedback error message={error} />
      <Heading text={loading ? "Finding proofs…" : `${total.toLocaleString()} ${total === 1 ? "proof" : "proofs"} found`} search={search} onClear={() => setSearch(old => ({ ...old, ...NO_CHOICES }))}>
        <label className="sort-label">Sort by <select aria-label="Sort proofs" className="input" value={search.sort} onChange={e => setSearch(old => ({ ...old, sort: e.target.value }))}><option value="publishedAt">Newest</option><option value="views">Most viewed</option></select></label>
      </Heading>
      {loading ? <Skeleton />
        : items.length ? <div className="talent-proofs">{items.map(proof => <TalentProofCard key={proof.id} proof={proof} href={proofFromTalent(proof.owner.id, proof.id, settled)} />)}</div>
        : !error && <Empty title="No proofs match" description="Try a different search or clear your filters." action={<button type="button" className="btn btn-secondary" onClick={() => setSearch(NO_FILTERS)}>Clear search and filters</button>} />}
      {cursor && !loading && <button type="button" className="btn btn-secondary load-more" disabled={busy} onClick={() => void more()}>{busy ? "Loading…" : "Load more proofs"}</button>}
    </div>
  );
}

/** Saved Talent: one row per builder, like the builder app's Bookmarks. */
export function SavedTalent() {
  const { data } = useWorkspace(), company = data.company!, router = useRouter(), recruit = canRecruit(company);
  const [search, setSearch] = useState<TalentSearch>({ ...NO_FILTERS, sort: "savedAt" }), settled = useSettled(search), [revision, setRevision] = useState(0);
  const [skillCounts, setSkillCounts] = useState<{ slug: string; name: string; count: number }[]>([]);
  const [selected, setSelected] = useState<string[]>([]), [confirmRemove, setConfirmRemove] = useState(false), [working, setWorking] = useState(false), [failure, setFailure] = useState(""), [message, setMessage] = useState("");
  const { items, total, cursor, loading, busy, error, more } = usePagedCollection<TalentCandidate>(`/companies/${company.id}/talent?${new URLSearchParams({ ...settled, saved: "true", limit: "18" })}`, true, revision);
  useEffect(() => setSelected([]), [settled, revision]);
  useEffect(() => {
    let on = true;
    apiClient("/companies/" + company.id + "/saved-talent/skill-counts").then(r => { if (on) setSkillCounts(r.data); }).catch(() => { if (on) setSkillCounts([]); });
    return () => { on = false; };
  }, [company.id, revision]);
  async function run(action: () => Promise<unknown>, problem: string, done?: string) {
    setWorking(true); setFailure(""); setMessage("");
    try { await action(); if (done) { setMessage(done); setRevision(n => n + 1); } } catch (e) { setFailure(e instanceof Error ? e.message : problem); } finally { setWorking(false); }
  }
  const remove = (c: TalentCandidate) => run(() => apiClient("/companies/" + company.id + "/saved-talent/" + c.id, { method: "DELETE" }), "Could not remove this candidate.", "Candidate removed from saved talent.");
  const removeSelected = () => run(async () => { await apiClient("/companies/" + company.id + "/saved-talent/bulk-remove", { method: "POST", body: JSON.stringify({ builderIds: selected }) }); setConfirmRemove(false); }, "Could not remove candidates.", "Selected candidates removed.");
  const openChat = (c: TalentCandidate) => run(async () => { const r = await apiClient("/companies/" + company.id + "/conversations", { method: "POST", body: JSON.stringify({ builderId: c.id }) }); router.push("/company/messages?conversation=" + r.data.id); }, "Could not start conversation.");
  function exportSelected() {
    const rows = items.filter(c => selected.includes(c.id) && !c.unavailable);
    const csv = [["Name", "Headline", "Location", "Skills", "Profile"], ...rows.map(c => [c.name, c.headline ?? "", c.location ?? "", c.skills.map(s => s.name).join(", "), publicAppHref("/builders/" + c.username)])].map(row => row.map(csvCell).join(",")).join("\r\n");
    const href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
    a.href = href; a.download = "saved-talent.csv"; a.click(); URL.revokeObjectURL(href);
  }
  const narrowed = Boolean(search.q || isFiltered(search));
  return (
    <div className="page-stack">
      <PageHero eyebrow="Shortlist" title="Saved Talent" text="Your saved candidates, ready for the next opportunity." art={<SavedArt />} />
      <TalentToolbar value={search} onChange={setSearch} searchLabel="Search saved talent" placeholder="Search your saved talent…" categories={data.skillCategories.map(c => ({ value: c.slug, label: c.name }))} skills={skillCounts.length ? skillCounts.map(s => ({ value: s.slug, label: `${s.name} (${s.count})` })) : data.skills.map(s => ({ value: s.slug, label: s.name }))} />
      <Feedback error message={failure || error} /><Feedback message={message} />
      <Heading text={loading ? "Loading saved talent…" : `${total.toLocaleString()} saved ${total === 1 ? "candidate" : "candidates"}`} search={search} onClear={() => setSearch(old => ({ ...old, ...NO_CHOICES }))}>
        <label className="sort-label">Sort by <select aria-label="Sort candidates" className="input" value={search.sort} onChange={e => setSearch(old => ({ ...old, sort: e.target.value }))}><option value="savedAt">Most recently saved</option><option value="publishedAt">Newest published work</option><option value="views">Most viewed work</option></select></label>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!selected.length} onClick={exportSelected}><Download size={17} /> Export</button>
        {recruit && <button type="button" className="btn btn-secondary btn-sm" disabled={!selected.length || working} onClick={() => setConfirmRemove(true)}><Trash2 size={17} /> Remove {selected.length || ""}</button>}
      </Heading>
      {loading ? <Skeleton />
        : items.length ? <div className="talent-rows">{items.map(c => <TalentRow key={c.id} candidate={c} selected={selected.includes(c.id)} toggleSelected={() => setSelected(old => old.includes(c.id) ? old.filter(id => id !== c.id) : [...old, c.id])} onRemove={() => void remove(c)} canSave={recruit} busy={working} onMessage={() => void openChat(c)} />)}</div>
        : !error && (narrowed ? <Empty title="No saved talent matches" description="Try a different search or clear your filters." action={<button type="button" className="btn btn-secondary" onClick={() => setSearch({ ...NO_FILTERS, sort: search.sort })}>Clear search and filters</button>} />
          : <Empty title="Build your talent shortlist" description="Save candidates from Find Talent to keep their work close at hand." action={<button type="button" className="btn btn-secondary" onClick={() => router.push("/company/talent")}>Find Talent</button>} />)}
      {cursor && !loading && <button type="button" className="btn btn-secondary load-more" disabled={busy} onClick={() => void more()}>{busy ? "Loading…" : "Load more candidates"}</button>}
      {confirmRemove && <Drawer title="Remove saved candidates" onClose={() => setConfirmRemove(false)}><p>Remove {selected.length} candidates from your company’s saved list? You can still find their work in Find Talent.</p><div className="actions"><button type="button" className="btn btn-secondary" onClick={() => setConfirmRemove(false)}>Cancel</button><button type="button" className="btn btn-danger" disabled={working} onClick={() => void removeSelected()}>Remove candidates</button></div></Drawer>}
    </div>
  );
}
