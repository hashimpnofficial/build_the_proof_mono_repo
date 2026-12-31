"use client";
/** The end of the challenge page: submit a proof, see what you sent, or read why submissions are closed. */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { stageOf } from "@/lib/challenge";
import { fullDay } from "@/lib/dates";
import { listItems } from "@/lib/role-detail";
import type { ChallengeDto, ChallengeSubmissionDto, ProofDto } from "@/types";
import { State } from "./collections";
import { GridSkeleton } from "./ui/cards";
import { WorkArt } from "./ui/cover";
import { ProofPicker } from "./ui/proof-picker";

const NOTE_MAX = 2000;
const message = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

/** Every proof, not one page: the one saved in a draft must be there to show. It comes first. */
function useProofs(firstId: string) {
  const [proofs, setProofs] = useState<ProofDto[] | null>(null), [error, setError] = useState(""), [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setProofs(null); setError("");
    (async () => {
      const all: ProofDto[] = [];
      let next: string | null = null;
      do {
        const page: { data: ProofDto[]; meta?: { nextCursor?: string | null } } = await apiClient("/proofs?limit=100" + (next ? "&cursor=" + next : ""));
        all.push(...page.data);
        next = page.meta?.nextCursor ?? null;
      } while (next && live);
      if (live) setProofs(all.filter(p => p.status !== "ARCHIVED").sort((a, b) => Number(b.id === firstId) - Number(a.id === firstId)));
    })().catch((e: unknown) => { if (live) setError(message(e, "Could not load your proofs.")); });
    return () => { live = false; };
  }, [firstId, version]);
  return { proofs, error, reload: useCallback(() => setVersion(n => n + 1), []) };
}

function SubmitForm({ challenge, submission, onSent, onCancel }: { challenge: ChallengeDto; submission: ChallengeSubmissionDto | null; onSent: (s: ChallengeSubmissionDto) => void; onCancel?: () => void }) {
  const draft = submission ? null : challenge.draft ?? null, company = challenge.company.displayName;
  const [startId] = useState(submission?.proofId ?? draft?.proofId ?? ""), { proofs, error: loadError, reload } = useProofs(startId);
  const [picked, setProofId] = useState(startId), [note, setNote] = useState(submission?.note ?? draft?.note ?? ""), [checked, setChecked] = useState<number[]>(draft?.checked ?? []);
  const [shareConsent, setShareConsent] = useState(Boolean(submission)), [busy, setBusy] = useState<"send" | "draft" | "">(""), [failure, setFailure] = useState(""), [saved, setSaved] = useState(draft ? "Your saved draft was restored." : "");
  // A proof picked earlier may have been deleted or archived since.
  const proofId = proofs?.some(p => p.id === picked) ? picked : "";
  const asked = listItems(challenge.brief.deliverables), hasAll = asked.every((_, i) => checked.includes(i)), noteTooLong = note.length > NOTE_MAX;
  const next = !proofs?.length ? "" : !proofId ? "Pick a proof first." : !hasAll ? "Tick everything in the list to send your proof." : !shareConsent ? "Agree to share the proof to send it." : "";
  const newProof = "/user/proofs/new?" + new URLSearchParams({ challengeId: challenge.id, challengeTitle: challenge.title, challengeCompany: company }).toString();

  async function run(kind: "send" | "draft", action: () => Promise<void>, fallback: string) {
    setBusy(kind); setFailure(""); setSaved("");
    try { await action(); } catch (e) { setFailure(message(e, fallback)); } finally { setBusy(""); }
  }
  function send(event: FormEvent) {
    event.preventDefault();
    if (!proofId || !shareConsent || !hasAll) return;
    if (challenge.deadline && new Date(challenge.deadline).getTime() <= Date.now()) { setFailure("The deadline has passed, so submissions are closed."); return; }
    void run("send", async () => {
      const res = await apiClient(`/challenges/${challenge.id}/submission`, { method: "PUT", body: JSON.stringify({ proofId, note, shareConsent: true }) });
      onSent({ ...res.data, thumbnailUrl: proofs?.find(p => p.id === proofId)?.thumbnailUrl ?? null });
    }, "Could not send your proof.");
  }
  // A draft is never visible to the company.
  const saveDraft = () => run("draft", async () => {
    await apiClient(`/challenges/${challenge.id}/draft`, { method: "PUT", body: JSON.stringify({ proofId: proofId || null, note, checked }) });
    setSaved("Draft saved. Only you can see it.");
  }, "Could not save your draft.");

  return (
    <form onSubmit={send}>
      <VStack gap={5}>
        <HStack justify="between" align="center" wrap="wrap" gap={2}>
          <Heading level={2} weight="semibold">{submission ? "Change your submission" : "Pick the proof you want to submit"}</Heading>
          <Button size="lg" label="Create a new proof for this" href={newProof} className="bg-surface" />
        </HStack>
        <State loading={!proofs && !loadError} error={loadError} empty={!proofs?.length} onRetry={reload} skeleton={<GridSkeleton label="Loading your proofs" cards={4} height={190} />} emptyTitle="You have no proofs yet" emptyText="Create one for this challenge, then come back here to send it." />
        {!!proofs?.length && <ProofPicker proofs={proofs} selected={proofId ? [proofId] : []} onToggle={id => setProofId(old => old === id ? "" : id)} />}
        <HStack align="start" wrap="wrap" className="gap-x-7 gap-y-5">
          <VStack className="min-w-0 flex-[2_1_340px]">
            <TextArea size="lg" width="100%" rows={5} label={"Note to " + company} isOptional maxLength={NOTE_MAX} placeholder="Say how you worked and why you chose this solution." value={note} onChange={setNote} />
          </VStack>
          <VStack gap={3} className="min-w-0 flex-[1_1_300px]">
            {asked.length > 0 && <VStack gap={2} role="group" aria-label="What to hand in">
              <Text weight="semibold">Check that your proof has everything</Text>
              {asked.map((item, i) => <CheckboxInput key={i} label={item} value={checked.includes(i)} onChange={on => setChecked(old => on ? [...old, i] : old.filter(n => n !== i))} />)}
            </VStack>}
            {proofId && <CheckboxInput label={`I agree to share a copy of this proof and its files with ${company}, even if it is unlisted or private.`} value={shareConsent} onChange={setShareConsent} />}
            {failure && <Banner role="alert" status="error" title={failure} />}
            {saved && <Banner role="status" status="success" title={saved} />}
            <Button type="submit" variant="primary" size="lg" label={busy === "send" ? "Sending…" : submission ? "Update submission" : "Submit to challenge"} icon={<Send size={17} />} isLoading={busy === "send"} isDisabled={Boolean(busy) || !proofId || !shareConsent || !hasAll || noteTooLong} className="h-11 w-full" />
            {next && <Text size="sm" color="secondary" role="status">{next}</Text>}
            {!submission && <Button size="lg" label="Save draft" isLoading={busy === "draft"} isDisabled={Boolean(busy) || noteTooLong} onClick={() => void saveDraft()} className="h-11 w-full bg-surface" />}
            {onCancel && <Button size="lg" label="Cancel" isDisabled={Boolean(busy)} onClick={onCancel} className="h-11 w-full bg-surface" />}
          </VStack>
        </HStack>
      </VStack>
    </form>
  );
}

/** What you sent, by its picture. `standing` is null until the company has decided something you may see. */
function Sent({ submission, company, standing, isNew, onEdit }: { submission: ChallengeSubmissionDto; company: string; standing: string | null; isNew: boolean; onEdit?: () => void }) {
  const title = typeof submission.snapshot?.title === "string" ? submission.snapshot.title : "Your proof";
  return (
    <HStack align="center" wrap="wrap" className="gap-x-7 gap-y-5">
      <WorkArt src={submission.thumbnailUrl} title={title} pad="p-4" className="w-full sm:w-72" />
      <VStack gap={1} className="min-w-0 flex-1 basis-72">
        <Heading level={2} weight="semibold">You submitted {title}</Heading>
        <Text as="p" color="secondary">Sent {fullDay(submission.updatedAt)}. Only {company} can see it.</Text>
        {standing && <Text as="p" weight="semibold">Your status: {standing}</Text>}
        {submission.note && <Text as="p" className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{submission.note}</Text>}
        {isNew && <Banner role="status" status="success" title={`Your submission has been saved. ${company} can now look at it.`} className="mt-3" />}
      </VStack>
      {onEdit && <Button size="lg" label="Change my submission" onClick={onEdit} className="h-11 bg-surface px-5" />}
    </HStack>
  );
}

export function ChallengeSubmit({ challenge, submission, standing, onSent }: { challenge: ChallengeDto; submission: ChallengeSubmissionDto | null; standing: string | null; onSent: (s: ChallengeSubmissionDto) => void }) {
  const [isEditing, setIsEditing] = useState(false), [isNew, setIsNew] = useState(false);
  const stage = stageOf(challenge.status), isPast = Boolean(challenge.deadline && new Date(challenge.deadline).getTime() <= Date.now()), isOpen = stage === "LIVE" && !isPast, company = challenge.company.displayName;
  const closed = stage === "UPCOMING" ? { title: "Submissions are not open yet", text: challenge.startsAt ? `You can send your proof from ${fullDay(challenge.startsAt)}.` : `${company} will open this challenge soon.` }
    : stage === "LIVE" || stage === "JUDGING" ? { title: "Submissions are closed", text: stage === "LIVE" ? "The deadline has passed." : challenge.resultsDelayed ? `${company} is looking at the work. The results are late.` : `${company} is looking at the work.` } : null;
  if (!isOpen && !submission && !closed) return null;
  return (
    <VStack as="section" id="submit" aria-label="Your submission" className="scroll-mt-20 rounded-3xl bg-muted p-4 sm:p-7">
      {isOpen && (!submission || isEditing) ? <SubmitForm challenge={challenge} submission={submission} onSent={s => { setIsEditing(false); setIsNew(true); onSent(s); }} onCancel={submission ? () => setIsEditing(false) : undefined} />
        : submission ? <Sent submission={submission} company={company} standing={standing} isNew={isNew} onEdit={isOpen ? () => { setIsNew(false); setIsEditing(true); } : undefined} />
          : closed && <VStack gap={0.5}><Heading level={2} weight="semibold">{closed.title}</Heading><Text as="p" color="secondary">{closed.text}</Text></VStack>}
    </VStack>
  );
}
