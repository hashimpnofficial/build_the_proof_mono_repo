/* eslint-disable @next/next/no-img-element -- API media uses signed URLs. */
"use client";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, ArrowRight, FileText, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DropdownMenu, DropdownMenuDivider, DropdownMenuGroup, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@astryxdesign/core/DropdownMenu";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { archiveProof, restoreProof, updateProof } from "@/lib/data";
import { formatEnumLabel } from "@/lib/utils";
import type { ProofDto } from "@/types";
import { More, State, useCollection, useDebounced } from "./collections";
import { DeleteProofDialog } from "./delete-proof-dialog";
import { GridSkeleton } from "./ui/cards";
import { Pick, SearchBox } from "./ui/controls";
import { WavesArt } from "./ui/art";
import { PageHero } from "./ui/hero";

const STATUS_COLOR = { DRAFT: "yellow", PUBLISHED: "green", FEATURED: "blue", ARCHIVED: "red" } as const;

const VISIBILITIES = ["PUBLIC", "UNLISTED", "PRIVATE"] as const;

/** What the owner can do with one proof. An archived proof has to be restored before it can be changed. */
function ProofCardMenu({ proof, isBusy, onRun, onDelete }: { proof: ProofDto; isBusy: boolean; onRun: (action: () => Promise<unknown>) => void; onDelete: () => void }) {
  const router = useRouter();
  return (
    <DropdownMenu alignment="end" hasChevron={false} menuWidth={200} menuMaxHeight={420} data-testid="proof-menu"
      button={{ label: "Actions for " + (proof.title || "untitled proof"), variant: "ghost", isIconOnly: true, icon: <MoreVertical size={18} />, isDisabled: isBusy }}>
      {proof.status === "ARCHIVED"
        ? <DropdownMenuItem label="Restore" icon={<ArchiveRestore size={16} />} onClick={() => onRun(() => restoreProof(proof.id))} />
        : <>
          <DropdownMenuItem label={proof.status === "DRAFT" ? "Continue draft" : "Edit proof"} icon={<Pencil size={16} />} onClick={() => router.push("/user/proofs/" + proof.id + "?edit=1")} />
          <DropdownMenuDivider />
          <DropdownMenuGroup title="Visibility">
            <DropdownMenuRadioGroup label="Visibility" value={proof.visibility} hasCloseOnSelect onChange={v => onRun(() => updateProof(proof.id, { visibility: v as ProofDto["visibility"] }))}>
              {VISIBILITIES.map(v => <DropdownMenuRadioItem key={v} value={v} label={formatEnumLabel(v)} />)}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuDivider />
          <DropdownMenuItem label="Archive" icon={<Archive size={16} />} onClick={() => onRun(() => archiveProof(proof.id))} />
        </>}
      <DropdownMenuItem label="Delete" icon={<Trash2 size={16} />} variant="destructive" onClick={onDelete} />
    </DropdownMenu>
  );
}

function ProofCard({ proof, onChanged }: { proof: ProofDto; onChanged: () => void }) {
  const href = "/user/proofs/" + proof.id, title = proof.title || "Untitled proof";
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [isDeleting, setIsDeleting] = useState(false);
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await action(); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update this proof."); }
    finally { setBusy(false); }
  }
  return (
    <Card padding={0} data-testid="proof-card" className="relative flex min-w-0 flex-col overflow-visible transition-shadow hover:shadow-med">
      <NextLink href={href} tabIndex={-1} aria-hidden="true" className="block aspect-[5/3] overflow-hidden rounded-t-[15px] bg-muted">
        {proof.thumbnailUrl ? <img src={proof.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" /> : <HStack align="center" justify="center" className="size-full text-secondary"><FileText size={34} /></HStack>}
      </NextLink>
      <VStack gap={2} padding={3} className="flex-1">
        <HStack align="center" justify="between" gap={2}>
          <HStack align="center" gap={2} className="min-w-0 max-sm:hidden"><HStack aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#8b2cf5]" /><Text size="sm" weight="medium" maxLines={1} hasTruncateTooltip={false}>{proof.skillCategory?.name ?? "Uncategorized"}</Text></HStack>
          <HStack align="center" gap={1} className="max-sm:w-full max-sm:justify-between"><Token label={formatEnumLabel(proof.status)} color={STATUS_COLOR[proof.status as keyof typeof STATUS_COLOR] ?? "default"} /><ProofCardMenu proof={proof} isBusy={busy} onRun={action => void run(action)} onDelete={() => setIsDeleting(true)} /></HStack>
        </HStack>
        {error && <p role="alert" className="m-0 text-sm text-error">{error}</p>}
        <Heading level={2} weight="semibold" maxLines={2} hasTruncateTooltip={false} className="type-card-title"><NextLink href={href} className="hover:underline">{title}</NextLink></Heading>
        {proof.summary && <Text as="p" size="sm" color="secondary" maxLines={2} hasTruncateTooltip={false} className="max-sm:hidden">{proof.summary}</Text>}
        {proof.skills.length > 0 && <HStack gap={1} wrap="wrap" className="max-sm:hidden">{proof.skills.slice(0, 3).map(s => <Token key={s.id} label={s.name} size="sm" />)}</HStack>}
        <HStack align="center" justify="between" gap={2} className="mt-auto pt-2 max-sm:hidden">
          <Text size="sm" color="secondary">Updated {new Date(proof.updatedAt).toLocaleDateString()}</Text>
          <Link href={href} weight="semibold" size="sm" label={"View project: " + title}><HStack as="span" gap={1} align="center">View project <ArrowRight size={14} aria-hidden="true" /></HStack></Link>
        </HStack>
      </VStack>
      <DeleteProofDialog proof={proof} isOpen={isDeleting} onOpenChange={setIsDeleting} onDeleted={onChanged} />
    </Card>
  );
}

export function ProofsPage() {
  const [q, setQ] = useState(""), [status, setStatus] = useState(""), [sort, setSort] = useState("updatedAt:desc");
  const search = useDebounced(q).trim();
  const [by, order] = sort.split(":");
  const params = new URLSearchParams({ limit: "12", sort: by!, order: order! });
  if (search.length >= 2) params.set("q", search);
  if (status) params.set("status", status);
  const result = useCollection<ProofDto>("/proofs?" + params);
  const filtered = Boolean(search || status);
  const create = <Button variant="primary" size="lg" label="Create proof" icon={<Plus size={18} />} href="/user/proofs/new" className="h-11 px-6" />;
  return (
    <VStack gap={5}>
      <PageHero eyebrow="Your proof workspace" wash="wash-hero" title={<>My work. <Text type="inherit" weight="bold" className="text-brand-gradient">My proof.</Text></>} text="Keep your projects, evidence and publication history in one place." action={create} art={<WavesArt className="absolute inset-y-0 end-[-16px] h-full w-[560px] max-w-none" />} />
      <HStack gap={4} wrap="wrap" align="center" className="max-sm:[display:grid]! max-sm:grid-cols-2 max-sm:gap-3! max-sm:[&>*]:w-full! max-sm:[&>:first-child]:col-span-2">
        <SearchBox label="Search your proofs" placeholder="Search your projects…" value={q} onChange={setQ} />
        <Pick label="Proof status" width={200} value={status} onChange={setStatus} options={[{ value: "", label: "All statuses" }, ...["DRAFT", "PUBLISHED", "FEATURED", "ARCHIVED"].map(s => ({ value: s, label: formatEnumLabel(s) }))]} />
        <Pick label="Sort proofs" width={200} value={sort} onChange={v => setSort(v || "updatedAt:desc")} options={[{ value: "updatedAt:desc", label: "Latest updated" }, { value: "updatedAt:asc", label: "Oldest updated" }, { value: "createdAt:desc", label: "Newest created" }, { value: "createdAt:asc", label: "Oldest created" }]} />
      </HStack>
      <State loading={result.loading} error={result.error} empty={!result.items.length} onRetry={result.reload} skeleton={<GridSkeleton label="Loading your proofs" height={300} gridClass="proof-grid own" />}
        emptyTitle={filtered ? "No proofs match" : "Create your first proof"} emptyText={filtered ? "Try another search or status." : "Upload your work, add the details and show it to the world."} emptyAction={filtered ? undefined : create} />
      {!result.loading && !result.error && result.items.length > 0 && <div className="proof-grid own">{result.items.map(p => <ProofCard proof={p} key={p.id} onChanged={result.reload} />)}</div>}
      <More collection={result} />
    </VStack>
  );
}
