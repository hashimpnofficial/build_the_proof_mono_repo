"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlignLeft, ArrowLeft, ArrowRight, Briefcase, ChevronRight, Circle, CircleCheck, ClipboardCheck, Eye, Globe, Layers, LayoutList, Link2, Lock, Plus, Save, Send, Sparkles, Trophy, Type, UploadCloud, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { Selector } from "@astryxdesign/core/Selector";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import {
  createProof,
  updateProof,
  getProof,
  addEvidenceLink,
  submitProofForReview,
  createSkillCategory,
  type AppData,
  type ProofFormInput
} from "@/lib/data";
import type { ProofDto, SkillCategoryDto, SkillDto } from "@/types";
import { BlockEditor, type Block } from "./block-editor";
import { ProofMediaEditor } from "./proof-media-editor";
import { SkillPicker } from "./skill-picker";
import { proofChecklist, CHECKLIST_STEP, MAX_PROOF_SKILLS, type ChecklistId } from "@/lib/proof-checklist";
import { CLIENT_CONTEXTS, OTHER_CONTEXT, PROOF_TYPES, contextChoice, proofTypeLabel } from "@/lib/proof-options";
import type { GithubImport } from "@/lib/github";
import { GithubMissingPanel, missingSteps } from "./github-missing-panel";
import { ProofLivePreview } from "./proof-live-preview";

type EditorStep = 1 | 2 | 3 | 4;
const LAST_STEP: EditorStep = 4;

const STEPS: { num: EditorStep; label: string }[] = [
  { num: 1, label: "Basics and context" },
  { num: 2, label: "Upload your work" },
  { num: 3, label: "Skills and tools" },
  { num: 4, label: "Review and visibility" },
];

const VISIBILITY: { value: NonNullable<ProofFormInput["visibility"]>; label: string; text: string; Icon: typeof Globe }[] = [
  { value: "PUBLIC", label: "Public", text: "On your profile and in Explore, where companies search for talent.", Icon: Globe },
  { value: "UNLISTED", label: "Unlisted", text: "Hidden from search. Anyone with the link can open it.", Icon: Link2 },
  { value: "PRIVATE", label: "Private", text: "Only you can see it. Attach it to applications when you choose.", Icon: Lock },
];

/** How each missing publish item is named in the "Still needed" line on the last step. */
const NEEDED: Record<ChecklistId, string> = { title: "a title (5+ characters)", summary: "a summary (10+ characters)", evidence: "a file or link", category: "a category", skills: "a skill" };

/** The short name of each publish item in the Review card. */
const REVIEW_NAME: Record<ChecklistId, string> = { title: "Title", summary: "Summary", evidence: "Files and links", category: "Category", skills: "Skills" };

/** The most files and links one proof holds; the server enforces the same limit. */
const MAX_EVIDENCE = 20;

const LINK_TYPES = [
  { value: "LINK", label: "Website or demo" },
  { value: "DOCUMENT", label: "Document (PDF, doc)" },
  { value: "IMAGE", label: "Image or screenshot" },
  { value: "VIDEO", label: "Video" },
];

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const splitTools = (text: string) => text.split(",").map(t => t.trim()).filter(Boolean);

/** Form values taken from a GitHub import. Only fields the editor still asks for are filled in, so
 *  nothing is published that the builder cannot see and edit. */
function seedFromImport(imported: GithubImport): Partial<ProofFormInput> {
  const d = imported.draft;
  return { title: d.title, summary: d.summary, proofType: d.proofType, skillCategoryId: d.skillCategoryId, skillIds: d.skillIds, tools: d.tools };
}

/** The "Other" choice in the Category picker; picking it opens a box to name a new category. */
const OTHER_CATEGORY = "__other__";

/** One part of a step as a card: icon, title and a line of help, with the inputs below. Lifts on hover and lights up while you type in it. */
function FieldCard({ Icon, title, text, aside, children }: { Icon: LucideIcon; title: string; text: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <VStack as="section" gap={4} className="pe-field-card">
      <HStack gap={3} align="start">
        <HStack align="center" justify="center" className="pe-field-icon size-9 shrink-0 rounded-lg bg-accent-muted text-accent">
          <Icon size={18} aria-hidden="true" />
        </HStack>
        <VStack gap={0.5} className="min-w-0 flex-1">
          <Heading level={3} weight="semibold">{title}</Heading>
          <Text as="p" size="sm" color="secondary">{text}</Text>
        </VStack>
        {aside}
      </HStack>
      {children}
    </VStack>
  );
}

/** The step number, heading and one line of help at the top of each step. */
function StepIntro({ step, title, text }: { step: EditorStep; title: string; text: string }) {
  return (
    <VStack gap={1.5} className="pb-2">
      <Text type="label" size="xsm" weight="medium" color="accent" className="uppercase tracking-wider">Step {step} of {LAST_STEP}</Text>
      <Heading level={2} weight="semibold" className="pe-step-title">{title}</Heading>
      <Text as="p" color="secondary">{text}</Text>
    </VStack>
  );
}

export function ProofEditor({ data, initial, prefill }: { data: AppData; initial?: ProofDto; prefill?: GithubImport }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read possible challenge attribution from URL params
  const challengeIdFromUrl = searchParams.get("challengeId");
  const challengeTitleFromUrl = searchParams.get("challengeTitle");
  const challengeCompanyFromUrl = searchParams.get("challengeCompany");

  const [currentStep, setCurrentStep] = useState<EditorStep>(1);
  const [proof, setProof] = useState<ProofDto | undefined>(initial);

  // Fields the editor no longer shows (role, contribution, duration and the story) are still carried,
  // so saving an older proof keeps what it already holds.
  const [values, setValues] = useState<ProofFormInput>(() => ({
    title: initial?.title ?? "",
    summary: initial?.summary ?? "",
    description: initial?.description ?? "",
    skillCategoryId: initial?.skillCategory?.id ?? null,
    skillIds: initial?.skills.map(s => s.id) ?? [],
    proofType: initial?.proofType ?? "",
    clientType: initial?.clientType ?? "",
    clientName: initial?.clientName ?? "",
    showClientName: initial?.showClientName ?? false,
    durationText: initial?.durationText ?? "",
    roleTitle: initial?.roleTitle ?? "",
    contribution: initial?.contribution ?? "",
    challenge: initial?.challenge ?? "",
    approach: initial?.approach ?? "",
    solution: initial?.solution ?? "",
    outcome: initial?.outcome ?? "",
    keyOutcomes: initial?.keyOutcomes ?? "",
    methods: initial?.methods ?? "",
    tools: initial?.tools ?? [],
    // New proofs start private so nothing becomes public by accident; the builder chooses on the
    // last step. (A proof made for a challenge stays private until after results, too.)
    visibility: initial?.visibility ?? "PRIVATE",
    sourceChallengeId: initial?.sourceChallengeId ?? challengeIdFromUrl ?? null,
    sourceChallengeTag: initial?.sourceChallengeTag ?? (challengeTitleFromUrl ? `Challenge: ${challengeTitleFromUrl}${challengeCompanyFromUrl ? ` · ${challengeCompanyFromUrl}` : ""}`.slice(0, 100) : null),
    ...(!initial && prefill ? seedFromImport(prefill) : {}),
  }));
  // Which client/context option is picked. "Other" is kept apart from the text, so it stays picked
  // while its box is still empty.
  const [contextPick, setContextPick] = useState(() => contextChoice(initial?.clientType));
  // The repository and live-demo links are attached as evidence on the first save.
  const [pendingLinks, setPendingLinks] = useState(() => (!initial && prefill ? prefill.draft.links : []));

  const [blocks, setBlocks] = useState<Block[]>(initial?.contentBlocks ?? []);

  // Every known skill: the loaded list, this proof's own skills, and any the builder adds here.
  const [addedSkills, setAddedSkills] = useState<SkillDto[]>([]);
  const allSkills = useMemo(() => {
    const byId = new Map<string, SkillDto>();
    for (const skill of data.skills) byId.set(skill.id, skill);
    for (const skill of initial?.skills ?? []) if (!byId.has(skill.id)) byId.set(skill.id, { ...skill, slug: "", categoryId: initial?.skillCategory?.id ?? "" });
    for (const skill of addedSkills) byId.set(skill.id, skill);
    return [...byId.values()];
  }, [data.skills, initial, addedSkills]);
  // Every known category: the loaded list, this proof's own (even if since retired), and any added here.
  const [addedCategories, setAddedCategories] = useState<SkillCategoryDto[]>([]);
  const allCategories = useMemo(() => {
    const byId = new Map<string, SkillCategoryDto>();
    for (const cat of data.skillCategories) byId.set(cat.id, cat);
    if (initial?.skillCategory && !byId.has(initial.skillCategory.id)) byId.set(initial.skillCategory.id, { id: initial.skillCategory.id, slug: "", name: initial.skillCategory.name });
    for (const cat of addedCategories) byId.set(cat.id, cat);
    return [...byId.values()];
  }, [data.skillCategories, initial, addedCategories]);
  const categoryOptions = [...allCategories.map(cat => ({ value: cat.id, label: cat.name })), { value: OTHER_CATEGORY, label: "Other (add your own)" }];
  const categoryName = allCategories.find(cat => cat.id === values.skillCategoryId)?.name ?? null;
  const [categoryOther, setCategoryOther] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [toolsString, setToolsString] = useState(initial?.tools?.join(", ") ?? (prefill ? prefill.draft.tools.join(", ") : ""));
  const [toolDraft, setToolDraft] = useState("");
  const tools = splitTools(toolsString);

  // Evidence link form state
  const [evidenceLabel, setEvidenceLabel] = useState("");
  const [evidenceDescription, setEvidenceDescription] = useState("");
  const [presentation, setPresentation] = useState("LINK");
  const [linkUrl, setLinkUrl] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Track dirty state
  // An import is unsaved work from the start, so leaving the page warns.
  const [savedSnapshot, setSavedSnapshot] = useState(() => (!initial && prefill ? "" : JSON.stringify({ values, blocks, toolsString })));
  const isDirty = JSON.stringify({ values, blocks, toolsString }) !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function change<K extends keyof ProofFormInput>(key: K, value: ProofFormInput[K]) {
    setValues(v => ({ ...v, [key]: value }));
    setMessage("");
  }

  function pickContext(option: string | null) {
    const next = option ?? "";
    setContextPick(next);
    change("clientType", next === OTHER_CONTEXT ? "" : next);
  }

  function pickCategory(option: string | null) {
    setCategoryError("");
    if (option === OTHER_CATEGORY) {
      // A new category replaces the old one, so its suggestions don't linger while it is being named.
      setCategoryOther(true);
      change("skillCategoryId", null);
      return;
    }
    setCategoryOther(false);
    change("skillCategoryId", option || null);
  }

  async function addCategory() {
    const name = categoryDraft.trim().replace(/\s+/g, " ");
    if (name.length < 2 || addingCategory) return;
    setAddingCategory(true);
    setCategoryError("");
    try {
      const category = await createSkillCategory(name);
      setAddedCategories(old => [...old.filter(item => item.id !== category.id), category]);
      setCategoryOther(false);
      setCategoryDraft("");
      change("skillCategoryId", category.id);
    } catch (err: unknown) {
      setCategoryError(errorMessage(err, "Could not add that category."));
    } finally {
      setAddingCategory(false);
    }
  }

  function addTool() {
    const added = splitTools(toolDraft).filter(t => !tools.some(old => old.toLowerCase() === t.toLowerCase()));
    if (added.length) setToolsString([...tools, ...added].slice(0, 20).join(", "));
    setToolDraft("");
  }

  // One rule for the progress count and the Publish button (lib/proof-checklist.ts), so they cannot disagree.
  const hasEvidence = (proof?.files?.length ?? 0) > 0 || pendingLinks.length > 0 || blocks.some(block => block.type === "video" ? Boolean(block.objectId || block.url?.trim()) : block.type === "image" ? Boolean(block.objectId) : Boolean(block.value?.trim()));
  const checklist = useMemo(() => proofChecklist({ ...values, hasEvidence }), [values, hasEvidence]);
  const canPublish = checklist.canPublish;
  const stillNeeded = checklist.items.filter(item => !item.done);

  // saveDraft clears `busy` between saving and publishing, so `busy` alone cannot stop a second click.
  const publishLock = useRef(false);
  const [publishing, setPublishing] = useState(false);

  async function saveDraft(): Promise<ProofDto> {
    setBusy(true);
    setError("");
    try {
      // The API rejects the whole save for one bad video link, so say which block is wrong instead.
      if (blocks.some(block => block.type === "video" && !block.objectId && block.url?.trim() && !isHttpsUrl(block.url.trim()))) {
        setCurrentStep(2);
        throw new Error("Video links must be full https:// links (e.g. https://youtube.com/watch?v=...). Fix or remove the video block, then save again.");
      }
      const contentBlocks = blocks.filter(block => block.type !== "video" || Boolean(block.objectId || block.url?.trim())).map(block => {
        if (block.type === "image") {
          return { id: block.id, type: block.type, objectId: block.objectId, ...(block.caption ? { caption: block.caption } : {}) };
        }
        if (block.type === "video") {
          // An uploaded video is stored by its file id; its signed url is only for display.
          const source = block.objectId ? { objectId: block.objectId } : { url: block.url?.trim() ?? "" };
          return { id: block.id, type: block.type, ...source, ...(block.caption ? { caption: block.caption } : {}) };
        }
        return { id: block.id, type: block.type, value: block.value ?? "" };
      });
      const payload: ProofFormInput = {
        ...values,
        // An unpicked type is saved as "Other"; an "Other" context left blank is saved as just that.
        proofType: values.proofType || "OTHER",
        clientType: contextPick === OTHER_CONTEXT && !values.clientType?.trim() ? OTHER_CONTEXT : values.clientType,
        // On an existing proof, null clears the category; undefined would leave the old one.
        skillCategoryId: values.skillCategoryId || (proof ? null : undefined),
        tools,
        contentBlocks,
      };

      const isNew = !proof;
      let saved = proof ? await updateProof(proof.id, payload) : await createProof(payload);
      if (isNew) {
        // Move the address to the saved draft, so a refresh reopens it instead of a blank form
        // (and saving again cannot create a second copy). No navigation, so nothing remounts.
        window.history.replaceState(null, "", `/user/proofs/${saved.id}?edit=1`);
      }
      if (pendingLinks.length) {
        // The proof now exists, so a failed link must never lose it (a retry would create a duplicate).
        const remaining = [...pendingLinks];
        try {
          while (remaining.length) {
            const link = remaining[0]!;
            await addEvidenceLink(saved.id, link.url, link.label, { presentation: "LINK", description: "" });
            remaining.shift();
          }
        } catch {
          setError("Your draft is saved, but the GitHub link could not be attached yet. Save again to retry.");
        }
        setPendingLinks(remaining);
        saved = await getProof(saved.id).catch(() => saved);
      }
      setProof(saved);
      setSavedSnapshot(JSON.stringify({ values, blocks, toolsString }));
      setMessage(saved.status === "PUBLISHED" ? "Changes saved." : "Draft saved.");
      return saved;
    } catch (err: unknown) {
      setError(errorMessage(err, "Failed to save draft."));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (publishLock.current) return;
    const missing = checklist.items.find(item => !item.done);
    if (missing) {
      setError(`Before publishing: ${missing.label.charAt(0).toLowerCase()}${missing.label.slice(1)}.`);
      setCurrentStep(CHECKLIST_STEP[missing.id]);
      return;
    }
    publishLock.current = true;
    setPublishing(true);
    try {
      const saved = await saveDraft();
      await submitProofForReview(saved.id);
      router.push(`/user/proofs/${saved.id}`);
      router.refresh();
    } catch (err: unknown) {
      setError(errorMessage(err, "Could not publish proof. Please complete the required fields."));
      publishLock.current = false;
      setPublishing(false);
    }
  }

  async function handleAddLink() {
    if (!linkUrl.trim()) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const current = await saveDraft();
      await addEvidenceLink(current.id, linkUrl.trim(), evidenceLabel || linkUrl.trim(), {
        description: evidenceDescription,
        presentation,
      });
      const reloaded = await getProof(current.id);
      setProof(reloaded);
      setMessage("Link added.");
      setLinkUrl("");
      setEvidenceLabel("");
      setEvidenceDescription("");
    } catch (err: unknown) {
      setError(errorMessage(err, "Could not add the link."));
    } finally {
      setBusy(false);
    }
  }

  const stepsWithGaps = prefill && !initial ? missingSteps(prefill.missing, values) : new Set<number>();
  // An older proof may carry a type that is no longer offered; keep it selectable so it still shows.
  const typeOptions = [
    ...PROOF_TYPES.map(t => ({ value: t.value, label: t.label })),
    ...(values.proofType && !PROOF_TYPES.some(t => t.value === values.proofType) ? [{ value: values.proofType, label: proofTypeLabel(values.proofType) }] : []),
  ];
  const editTitle = initial?.title?.trim() || "Untitled proof";
  const isDraft = !proof || proof.status === "DRAFT";
  const isWide = useMediaQuery("(min-width: 900px)");

  const isDone = (id: ChecklistId) => checklist.items.some(item => item.id === id && item.done);
  const evidenceCount = (proof?.files.length ?? 0) + (proof ? 0 : pendingLinks.length);
  // What the builder entered for each publish item, shown in the Review card.
  const reviewValue: Record<ChecklistId, string> = {
    title: values.title,
    summary: values.summary,
    evidence: [evidenceCount && `${evidenceCount} ${evidenceCount === 1 ? "file or link" : "files and links"}`, blocks.length && `${blocks.length} content ${blocks.length === 1 ? "block" : "blocks"}`].filter(Boolean).join(", "),
    category: categoryName ?? proof?.skillCategory?.name ?? "",
    skills: values.skillIds.map(id => allSkills.find(skill => skill.id === id)?.name).filter(Boolean).join(", "),
  };

  // One quiet status in the top bar, so the builder always knows whether the work is safe.
  const saveState: { label: string; color: "default" | "orange" | "green" | "blue" } =
    publishing ? { label: "Publishing…", color: "blue" }
      : busy ? { label: "Saving…", color: "blue" }
        : isDirty ? { label: proof ? "Unsaved changes" : "Not saved yet", color: "orange" }
          : proof?.status === "PUBLISHED" ? { label: "Published", color: "green" }
            : proof ? { label: "All changes saved", color: "default" }
              : { label: "New draft", color: "default" };

  return (
    <VStack gap={5} className="proof-editor mx-auto w-full max-w-[1440px]">
      {/* Top bar: where you are, whether it's saved, and the actions that apply to the whole proof. */}
      <HStack as="header" gap={4} align="center" justify="between" wrap="wrap" className="pe-bar">
        <VStack gap={0.5} className="min-w-0 flex-1 basis-72">
          <HStack gap={1.5} align="center" className="min-w-0">
            <Link href="/user/proofs">My proofs</Link>
            <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-text-secondary" />
            <Text size="sm" color="secondary" maxLines={1}>{initial ? "Edit proof" : "New proof"}</Text>
          </HStack>
          <HStack gap={3} align="center" wrap="wrap" className="min-w-0">
            <Heading level={1} weight="semibold" maxLines={1} className="pe-title">{initial ? editTitle : "Create a new proof"}</Heading>
            <Token label={saveState.label} color={saveState.color} />
          </HStack>
        </VStack>
        <HStack gap={2} align="center" wrap="wrap" justify="end">
          <Button variant="ghost" label="Exit" href={proof ? `/user/proofs/${proof.id}` : "/user/proofs"}>Exit</Button>
          {isDraft ? (
            <>
              <Button variant="secondary" label="Save draft" icon={<Save size={16} />} isDisabled={busy || publishing} onClick={() => void saveDraft()}>{busy ? "Saving…" : "Save draft"}</Button>
              <Button variant="primary" label="Publish proof" icon={<Send size={16} />} isDisabled={busy || publishing || !canPublish} onClick={() => void handlePublish()}>
                {publishing ? "Publishing…" : "Publish proof"}
              </Button>
            </>
          ) : (
            <Button variant="primary" label="Save changes" icon={<Save size={16} />} isDisabled={busy} onClick={() => void saveDraft()}>Save changes</Button>
          )}
        </HStack>
      </HStack>

      {prefill && !initial && <GithubMissingPanel imported={prefill} values={values} onGo={step => setCurrentStep(step as EditorStep)} />}

      {error && <Text as="p" className="notice notice-danger"><span role="alert">{error}</span></Text>}
      {message && <Text as="p" className="notice notice-success"><span role="status">{message}</span></Text>}

      {/* Steps on the left, the form in the middle, and the live preview on the right, which follows every keystroke. */}
      <section className="editor-layout" aria-label="Proof editor">
        <VStack as="aside" gap={5} className="pe-rail" aria-label="Progress">
          <Stepper label="Proof steps" orientation={isWide ? "vertical" : "horizontal"} activeStep={currentStep - 1} onStepClick={i => setCurrentStep((i + 1) as EditorStep)} density="compact" horizontalOptions={{ minimumStepWidth: 120, collapsedVariant: "withLabelAndControls" }}>
            {STEPS.map(step => (
              <Step key={step.num} step={step.num - 1} label={step.label} indicator="number"
                status={stepsWithGaps.has(step.num) ? "warning" : undefined}
                endContent={stepsWithGaps.has(step.num) ? <Text className="sr-only">Needs your input</Text> : undefined} />
            ))}
          </Stepper>
          <VStack gap={2} className="pe-readiness">
            <ProgressBar label="Ready to publish" value={checklist.completedCount} max={checklist.total} variant={canPublish ? "success" : "accent"} hasValueLabel formatValueLabel={(v, max) => `${v} of ${max}`} />
            {isDraft && (canPublish ? (
              <Text as="p" size="sm" color="secondary">Everything needed is in. Publish when you&apos;re ready.</Text>
            ) : (
              <VStack gap={1} className="pe-needed-list">
                <Text as="p" size="sm" color="secondary">Still needed to publish:</Text>
                {/* Plain text, not buttons: an "Add a summary" label would also match the Summary field by name. */}
                <VStack as="ul" gap={1} className="pe-needed list-none p-0">
                  {stillNeeded.map(item => (
                    <HStack as="li" key={item.id} gap={2} align="center" className="pe-needed-item"><Text size="sm">{NEEDED[item.id]}</Text></HStack>
                  ))}
                </VStack>
              </VStack>
            ))}
          </VStack>
        </VStack>

        <Card padding={8} className="pe-canvas min-w-0">
          <VStack gap={6}>
            {(values.sourceChallengeId || values.sourceChallengeTag) && (
              <HStack gap={3} align="center" wrap="wrap" className="pe-challenge">
                <Trophy size={18} aria-hidden="true" className="shrink-0 text-accent" />
                <Text size="sm" className="min-w-0 flex-1">This proof is tagged for <Text size="sm" weight="semibold">{values.sourceChallengeTag || "a challenge"}</Text>.</Text>
                {values.sourceChallengeId && <Button variant="ghost" size="sm" label="View the challenge brief" href={`/user/challenges/${values.sourceChallengeId}`}>View brief</Button>}
              </HStack>
            )}

            {currentStep === 1 && (
              <VStack gap={5}>
                <StepIntro step={1} title="Basics and context" text="Name your proof, sum it up in a line, and say what kind of work it is." />

                <FieldCard Icon={Type} title="Project title" text="The first thing people read. Say what you made, in plain words."
                  aside={isDone("title") ? <Token label="Added" color="blue" /> : <Token label="Required" />}>
                  <TextInput label="Project title" isLabelHidden isRequired placeholder="e.g. Analytics dashboard for a fintech app" value={values.title} onChange={v => change("title", v.slice(0, 100))} width="100%" />
                </FieldCard>

                <FieldCard Icon={AlignLeft} title="Summary" text="One or two sentences. Shown on your proof card and in search."
                  aside={isDone("summary") ? <Token label="Added" color="blue" /> : <Token label="Required" />}>
                  <TextArea label="Summary" isLabelHidden isRequired rows={3} maxLength={200} placeholder="What you made and the problem it solved"
                    value={values.summary} onChange={v => change("summary", v)} width="100%" />
                </FieldCard>

                <FieldCard Icon={Briefcase} title="Type and context" text="What kind of work this is, and who it was for. Optional.">
                  <Grid columns={{ minWidth: 200, max: 2 }} gap={4}>
                    <Selector label="Proof type" placeholder="Select a type" options={typeOptions} value={values.proofType || undefined} onChange={v => change("proofType", v ?? "")} width="100%" />
                    <Selector label="Client or context" placeholder="Who was it for?" options={[...CLIENT_CONTEXTS, OTHER_CONTEXT].map(c => ({ value: c, label: c }))} value={contextPick || undefined} onChange={pickContext} width="100%" />
                  </Grid>
                  {contextPick === OTHER_CONTEXT && (
                    <VStack className="pe-inset">
                      <TextInput label="Describe the context" isOptional placeholder="e.g. University course, open source, internship" value={values.clientType ?? ""} onChange={v => change("clientType", v.slice(0, 100))} width="100%" />
                    </VStack>
                  )}
                </FieldCard>
              </VStack>
            )}

            {currentStep === 2 && (
              <VStack gap={5}>
                <StepIntro step={2} title="Upload your work" text="Add the files, links and examples that show the work itself. One is enough to publish." />

                <FieldCard Icon={UploadCloud} title="Files" text="Images, videos, PDFs, slides, spreadsheets or a zip. The first image becomes the cover."
                  aside={<Token label={`${evidenceCount}/${MAX_EVIDENCE}`} color={evidenceCount ? "blue" : "default"} />}>
                  <ProofMediaEditor proof={proof} ensureProof={saveDraft} onChange={setProof} onBusy={setBusy} />
                </FieldCard>

                <FieldCard Icon={Link2} title="Links" text="A repository, live demo, Figma file, Google Drive or video link. Links must start with https://.">
                  <HStack gap={2} align="end" wrap="wrap">
                    <TextInput type="url" label="Link" placeholder="https://" value={linkUrl} onChange={setLinkUrl} onEnter={() => void handleAddLink()} containerClassName="min-w-60 flex-1" />
                    <Button variant="secondary" label="Add link" icon={<Plus size={16} />} isDisabled={!linkUrl.trim() || busy} onClick={() => void handleAddLink()}>Add link</Button>
                  </HStack>
                  <Grid columns={{ minWidth: 200, max: 2 }} gap={4}>
                    <TextInput label="Link title" isOptional placeholder="e.g. Live demo" value={evidenceLabel} onChange={v => setEvidenceLabel(v.slice(0, 200))} />
                    <Selector label="Link type" options={LINK_TYPES} value={presentation} onChange={v => setPresentation(v ?? "LINK")} width="100%" />
                  </Grid>
                  <TextArea label="What it shows" isOptional rows={2} maxLength={500} placeholder="e.g. My API design and error handling" value={evidenceDescription} onChange={setEvidenceDescription} />
                </FieldCard>

                <FieldCard Icon={LayoutList} title="Content blocks" text="Write headings and short notes, or place images and videos in the order you want them read. Optional."
                  aside={blocks.length ? <Token label={String(blocks.length)} color="blue" /> : undefined}>
                  <BlockEditor proofId={proof?.id} blocks={blocks} onChange={setBlocks} />
                  {!proof && <Text as="p" size="sm" color="secondary">Save a draft first to add images or upload a video here.</Text>}
                </FieldCard>
              </VStack>
            )}

            {currentStep === 3 && (
              <VStack gap={5}>
                <StepIntro step={3} title="Skills and tools" text="Tag the skills this work proves, so companies find you when they search." />

                <FieldCard Icon={Layers} title="Category" text="The field this work belongs to. Pick Other to add your own."
                  aside={categoryName ? <Token label={categoryName} color="blue" /> : <Token label="Required" />}>
                  <Selector label="Category" isLabelHidden isRequired placeholder="Select a category" options={categoryOptions}
                    value={categoryOther ? OTHER_CATEGORY : (values.skillCategoryId ?? undefined)} onChange={pickCategory} width="100%" />
                  {categoryOther && (
                    <VStack gap={2} className="pe-inset">
                      <HStack gap={2} align="end" wrap="wrap">
                        <TextInput label="Name your category" placeholder="e.g. Data science, UI/UX design, Content writing" value={categoryDraft}
                          onChange={v => { setCategoryDraft(v.slice(0, 40)); setCategoryError(""); }} onEnter={() => void addCategory()} containerClassName="min-w-60 flex-1" />
                        <Button variant="primary" label="Add category" icon={<Plus size={16} />} isDisabled={categoryDraft.trim().length < 2 || addingCategory} onClick={() => void addCategory()}>
                          {addingCategory ? "Adding…" : "Add category"}
                        </Button>
                      </HStack>
                      {categoryError
                        ? <Text as="p" size="sm" className="text-error"><span role="alert">{categoryError}</span></Text>
                        : <Text as="p" size="sm" color="secondary">If it already exists under another spelling, we&apos;ll use that one.</Text>}
                    </VStack>
                  )}
                </FieldCard>

                <FieldCard Icon={Sparkles} title="Skills" text="What this work proves you can do. Pick from the suggestions or search."
                  aside={<Token label={`${values.skillIds.length}/${MAX_PROOF_SKILLS}`} color={values.skillIds.length ? "blue" : "default"} />}>
                  <SkillPicker
                    skills={allSkills}
                    categoryId={values.skillCategoryId}
                    selectedIds={values.skillIds}
                    onChange={ids => change("skillIds", ids)}
                    onSkillCreated={skill => setAddedSkills(old => [...old.filter(item => item.id !== skill.id), skill])}
                    max={MAX_PROOF_SKILLS}
                    label="Relevant skills"
                    required
                    isHeadHidden
                  />
                </FieldCard>

                <FieldCard Icon={Wrench} title="Tools and frameworks" text="The software, languages and libraries you used. Optional."
                  aside={tools.length ? <Token label={String(tools.length)} /> : undefined}>
                  <HStack gap={2} align="end" wrap="wrap">
                    <TextInput label="Tools and frameworks" isLabelHidden isOptional placeholder="e.g. Figma, Python, Excel — press Enter to add"
                      value={toolDraft} onChange={setToolDraft} onEnter={addTool} containerClassName="min-w-60 flex-1" />
                    <Button variant="secondary" label="Add tool" icon={<Plus size={16} />} isDisabled={!toolDraft.trim()} onClick={addTool}>Add</Button>
                  </HStack>
                  {tools.length > 0 ? (
                    <HStack as="ul" gap={2} wrap="wrap" aria-label="Tools added" className="list-none p-0">
                      {tools.map(tool => <HStack as="li" key={tool}><Token label={tool} onRemove={() => setToolsString(tools.filter(t => t !== tool).join(", "))} /></HStack>)}
                    </HStack>
                  ) : (
                    <Text as="p" size="sm" color="secondary">Paste a comma-separated list to add several at once.</Text>
                  )}
                </FieldCard>
              </VStack>
            )}

            {currentStep === 4 && (
              <VStack gap={5}>
                <StepIntro step={4} title="Review and visibility" text="Check what you have, then choose who can see it. You can change both at any time." />

                <FieldCard Icon={ClipboardCheck} title="Review" text={canPublish ? "Everything needed is in. Check it over before you share it." : "What this proof still needs before it can be published."}
                  aside={<Token label={`${checklist.completedCount}/${checklist.total}`} color={canPublish ? "green" : "default"} />}>
                  <VStack as="ul" className="pe-review list-none p-0">
                    {checklist.items.map(({ id, done }) => (
                      <HStack as="li" key={id} gap={3} align="center" className="pe-review-row">
                        {done
                          ? <CircleCheck size={18} aria-hidden="true" className="shrink-0 text-success" />
                          : <Circle size={18} aria-hidden="true" className="shrink-0 text-text-secondary" />}
                        <VStack className="min-w-0 flex-1">
                          <Text size="sm" weight="medium">{REVIEW_NAME[id]}<Text className="sr-only">{done ? " (done)" : " (missing)"}</Text></Text>
                          <Text size="sm" color="secondary" maxLines={1}>{done ? reviewValue[id] : `Add ${NEEDED[id]}`}</Text>
                        </VStack>
                        <Button variant="ghost" size="sm" label={`${done ? "Edit" : "Add"} ${REVIEW_NAME[id].toLowerCase()}`} onClick={() => setCurrentStep(CHECKLIST_STEP[id])}>{done ? "Edit" : "Add"}</Button>
                      </HStack>
                    ))}
                  </VStack>
                </FieldCard>

                <FieldCard Icon={Eye} title="Visibility" text="Who can open this proof. New proofs start private."
                  aside={<Token label={VISIBILITY.find(v => v.value === (values.visibility ?? "PRIVATE"))?.label ?? "Private"} color="blue" />}>
                  <Grid role="group" aria-label="Who can see this proof?" columns={{ minWidth: 160, max: 3 }} gap={3}>
                    {VISIBILITY.map(({ value, label, text, Icon }) => {
                      const isSelected = (values.visibility ?? "PRIVATE") === value;
                      return (
                        <SelectableCard key={value} label={label} isSelected={isSelected} onChange={() => change("visibility", value)} padding={4} height="100%">
                          <VStack gap={2}>
                            <HStack align="center" justify="center" className={`size-9 rounded-lg ${isSelected ? "bg-accent-bg text-white" : "bg-accent-muted text-accent"}`}>
                              <Icon size={18} aria-hidden="true" />
                            </HStack>
                            <Heading level={4} weight="semibold">{label}</Heading>
                            <Text as="p" size="sm" color="secondary">{text}</Text>
                          </VStack>
                        </SelectableCard>
                      );
                    })}
                  </Grid>
                  <Text as="p" size="sm" color="secondary" className="pe-inset">
                    When you attach this proof to an application or challenge, that company receives a copy of it as it is then, with your consent.
                  </Text>
                </FieldCard>
              </VStack>
            )}

            {/* Only step movement lives here; saving and publishing are in the top bar. */}
            <HStack gap={3} align="center" justify="between" wrap="wrap" className="pe-footer">
              {currentStep > 1
                ? <Button variant="ghost" label="Back" icon={<ArrowLeft size={16} />} onClick={() => setCurrentStep((currentStep - 1) as EditorStep)}>Back</Button>
                : <Text size="sm" color="secondary">Saved drafts stay private.</Text>}
              {currentStep < LAST_STEP ? (
                <Button variant="primary" label="Next" endContent={<ArrowRight size={16} /> as never} onClick={() => setCurrentStep((currentStep + 1) as EditorStep)}>Next</Button>
              ) : isDraft ? (
                <Button variant="primary" label="Publish now" icon={<Send size={16} />} isDisabled={busy || publishing || !canPublish} onClick={() => void handlePublish()}>
                  {publishing ? "Publishing…" : "Publish"}
                </Button>
              ) : null}
            </HStack>
          </VStack>
        </Card>
        <ProofLivePreview
          values={values}
          blocks={blocks}
          files={proof?.files ?? []}
          thumbnailUrl={proof?.thumbnailUrl}
          skills={values.skillIds.map(id => allSkills.find(item => item.id === id)).filter((s): s is SkillDto => Boolean(s))}
          categoryName={categoryName ?? proof?.skillCategory?.name ?? null}
          tools={tools}
          checklist={checklist}
        />
      </section>
    </VStack>
  );
}
