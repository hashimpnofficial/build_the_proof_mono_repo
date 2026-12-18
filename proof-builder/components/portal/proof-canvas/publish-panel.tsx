"use client";
/** Everything about a proof that is not the work itself: cover, category, skills, tools, context, and who can see it. */
import { useMemo, useState } from "react";
import { Globe, Link2, Lock, Plus, Send } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { MediaImage } from "@/components/media-gallery";
import { createSkillCategory, type AppData } from "@/lib/data";
import { placedImages } from "@/lib/proof-canvas";
import { CHECKLIST_PLACE, MAX_PROOF_SKILLS, type ChecklistId } from "@/lib/proof-checklist";
import { CLIENT_CONTEXTS, contextChoice, OTHER_CONTEXT, PROOF_TYPES, proofTypeLabel } from "@/lib/proof-options";
import type { SkillCategoryDto, SkillDto } from "@/types";
import { SkillPicker } from "../skill-picker";
import type { ProofDraft } from "./use-proof-draft";

const VISIBILITY = [
  { value: "PUBLIC", label: "Public", text: "On your profile and in Explore, where companies search.", Icon: Globe },
  { value: "UNLISTED", label: "Unlisted", text: "Hidden from search. Anyone with the link can open it.", Icon: Link2 },
  { value: "PRIVATE", label: "Private", text: "Only you. Attach it to applications when you choose.", Icon: Lock },
] as const;
const OTHER_CATEGORY = "__other__";
const NEEDED: Record<ChecklistId, string> = { title: "a title", summary: "a summary", evidence: "some of your work", category: "a category", skills: "a skill" };
const splitTools = (text: string) => text.split(",").map(tool => tool.trim().slice(0, 100)).filter(Boolean);

function Part({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return <VStack as="section" gap={2} id={id} tabIndex={-1} className="outline-none"><Heading level={3} weight="semibold">{title}</Heading>{children}</VStack>;
}

/** Skills and categories the builder can pick, including any they add here. */
export function useCatalogue(data: AppData, draft: ProofDraft) {
  const [addedSkills, setAddedSkills] = useState<SkillDto[]>([]), [addedCategories, setAddedCategories] = useState<SkillCategoryDto[]>([]);
  const own = draft.proof;
  const skills = useMemo(() => [...new Map([
    ...(own?.skills ?? []).map(skill => ({ ...skill, slug: "", categoryId: own?.skillCategory?.id ?? "" })), ...data.skills, ...addedSkills,
  ].map(skill => [skill.id, skill as SkillDto])).values()], [data.skills, own, addedSkills]);
  const categories = useMemo(() => [...new Map([
    ...(own?.skillCategory ? [{ ...own.skillCategory, slug: "" }] : []), ...data.skillCategories, ...addedCategories,
  ].map(category => [category.id, category as SkillCategoryDto])).values()], [data.skillCategories, own, addedCategories]);
  return {
    skills, categories,
    addSkill: (skill: SkillDto) => setAddedSkills(old => [...old, skill]),
    addCategory: (category: SkillCategoryDto) => setAddedCategories(old => [...old, category]),
  };
}
export type Catalogue = ReturnType<typeof useCatalogue>;

function CategoryPart({ draft, catalogue }: { draft: ProofDraft; catalogue: Catalogue }) {
  const [isOther, setOther] = useState(false), [name, setName] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const { values, change } = draft, ready = name.trim().length >= 2 && !busy;
  async function add() {
    if (!ready) return;
    setBusy(true); setError("");
    try {
      const category = await createSkillCategory(name.trim().replace(/\s+/g, " "));
      catalogue.addCategory(category); change("skillCategoryId", category.id); setOther(false); setName("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add that category."); }
    finally { setBusy(false); }
  }
  return (
    <Part title="Category (optional)" id="publish-category">
      <Selector label="Category" isLabelHidden isOptional size="lg" width="100%" placeholder="Choose a category"
        options={[...catalogue.categories.map(category => ({ value: category.id, label: category.name })), { value: OTHER_CATEGORY, label: "Other (add your own)" }]}
        value={isOther ? OTHER_CATEGORY : values.skillCategoryId ?? undefined}
        onChange={value => { setError(""); setOther(value === OTHER_CATEGORY); change("skillCategoryId", value === OTHER_CATEGORY ? null : value ?? null); }} />
      {isOther && (
        <HStack gap={2} align="end" wrap="wrap">
          <TextInput label="Name your category" size="lg" placeholder="e.g. Data science" value={name} onChange={value => { setName(value.slice(0, 40)); setError(""); }} onEnter={() => void add()} containerClassName="min-w-48 flex-1" status={error ? { type: "error", message: error } : undefined} />
          <Button size="lg" variant="primary" label="Add category" isDisabled={!ready} onClick={() => void add()} />
        </HStack>
      )}
    </Part>
  );
}

function ToolsPart({ draft }: { draft: ProofDraft }) {
  const [typed, setTyped] = useState(""), tools = draft.values.tools ?? [];
  function add() {
    const fresh = splitTools(typed).filter((tool, index, all) => ![...tools, ...all.slice(0, index)].some(old => old.toLowerCase() === tool.toLowerCase()));
    draft.change("tools", [...tools, ...fresh].slice(0, 20)); setTyped("");
  }
  return (
    <Part title="Tools">
      <HStack gap={2} align="end">
        <TextInput label="Tools" isLabelHidden size="lg" placeholder="Figma, Python, Excel" value={typed} onChange={setTyped} onEnter={add} containerClassName="min-w-0 flex-1" />
        <Button size="lg" label="Add tool" icon={<Plus size={16} />} isDisabled={!typed.trim()} onClick={add}>Add</Button>
      </HStack>
      {tools.length > 0 && <HStack as="ul" gap={2} wrap="wrap" aria-label="Tools added" className="m-0 list-none p-0">{tools.map(tool => <li key={tool}><Token label={tool} onRemove={() => draft.change("tools", tools.filter(other => other !== tool))} /></li>)}</HStack>}
    </Part>
  );
}

export function PublishPanel({ draft, catalogue, isOpen, onOpenChange, onPublish, onGo }: {
  draft: ProofDraft; catalogue: Catalogue; isOpen: boolean; onOpenChange: (isOpen: boolean) => void; onPublish: () => void; onGo: (id: ChecklistId) => void;
}) {
  const { values, change, checklist, isLive, isPublishing } = draft;
  const images = placedImages(draft.blocks), cover = images.some(image => image.objectId === draft.coverId) ? draft.coverId : images[0]?.objectId;
  const missing = checklist.items.filter(item => !item.done), context = contextChoice(values.clientType);
  const types = values.proofType && !PROOF_TYPES.some(type => type.value === values.proofType) ? [...PROOF_TYPES, { value: values.proofType, label: proofTypeLabel(values.proofType) }] : PROOF_TYPES;
  return (
    <Drawer isOpen={isOpen} onOpenChange={onOpenChange} label={isLive ? "Proof details" : "Publish your proof"} width={480} padding={0} experimental={{ isFullWidthOnMobile: true }}>
      <VStack className="min-h-full">
        <VStack gap={6} padding={6} className="flex-1">
          <HStack justify="between" align="center" gap={3}>
            <Heading level={2} weight="semibold">{isLive ? "Proof details" : "Publish your proof"}</Heading>
            <Button size="lg" variant="ghost" label="Close" onClick={() => onOpenChange(false)} />
          </HStack>
          <Part title="Cover">
            {images.length === 0 ? <Text as="p" color="secondary">Add an image to your proof to choose a cover.</Text> : (
              <Grid columns={3} gap={2} role="group" aria-label="Cover">
                {images.map((image, index) => (
                  <button key={image.objectId} type="button" aria-label={`Use image ${index + 1} as the cover`} aria-pressed={cover === image.objectId} className="pc-cover" onClick={() => draft.setCoverId(image.objectId!)}>
                    <MediaImage file={{ objectId: image.objectId, url: image.src ?? null, mimeType: image.mimeType, label: "" }} thumbnail />
                  </button>
                ))}
              </Grid>
            )}
          </Part>
          <CategoryPart draft={draft} catalogue={catalogue} />
          <Part title="Skills this work proves" id="publish-skills">
            <SkillPicker skills={catalogue.skills} categoryId={values.skillCategoryId} selectedIds={values.skillIds} onChange={ids => change("skillIds", ids)} onSkillCreated={catalogue.addSkill} max={MAX_PROOF_SKILLS} label="Relevant skills" required isHeadHidden />
          </Part>
          <ToolsPart draft={draft} />
          <Part title="About the work">
            <Grid columns={{ minWidth: 180, max: 2 }} gap={3}>
              <Selector label="Type" size="lg" width="100%" isOptional placeholder="Choose" options={types.filter(type => type.value !== "OTHER" || values.proofType === "OTHER")} value={values.proofType || undefined} onChange={value => change("proofType", value ?? "")} />
              <Selector label="Made for" size="lg" width="100%" isOptional placeholder="Choose" options={[...CLIENT_CONTEXTS, OTHER_CONTEXT].map(value => ({ value, label: value }))} value={context || undefined} onChange={value => change("clientType", value ?? "")} />
            </Grid>
            {context === OTHER_CONTEXT && <TextInput label="Describe who it was for" size="lg" isOptional placeholder="e.g. University course, open source" value={values.clientType === OTHER_CONTEXT ? "" : values.clientType ?? ""} onChange={value => change("clientType", value.slice(0, 100) || OTHER_CONTEXT)} />}
          </Part>
          <Part title="Who can see it">
            <VStack gap={2} role="group" aria-label="Who can see this proof?">
              {VISIBILITY.map(({ value, label, text, Icon }) => (
                <SelectableCard key={value} label={label} isSelected={values.visibility === value} onChange={() => change("visibility", value)} padding={3}>
                  <HStack gap={3} align="center"><Icon size={20} aria-hidden="true" className="shrink-0 text-accent" /><VStack><Text weight="semibold">{label}</Text><Text size="sm" color="secondary">{text}</Text></VStack></HStack>
                </SelectableCard>
              ))}
            </VStack>
            <Text as="p" size="sm" color="secondary">When you attach this proof to an application or challenge, that company receives a copy of it as it is then, with your consent.</Text>
          </Part>
        </VStack>
        <HStack gap={3} align="center" justify="between" wrap="wrap" className="sticky bottom-0 border-t border-border bg-surface px-6 py-4">
          <VStack gap={1} className="min-w-0 flex-1 basis-40">
            {draft.error && <Text as="p" size="sm" className="text-error"><span role="alert">{draft.error}</span></Text>}
            {missing.length === 0 ? <Text as="p" size="sm" color="secondary">Everything needed is in.{checklist.suggested.length > 0 && ` Optional, but it helps people find this: ${checklist.suggested.map(id => NEEDED[id]).join(", ")}.`}</Text> : (
              <Text as="p" size="sm" color="secondary">Still needed: {missing.map((item, index) => (
                <span key={item.id}>{index > 0 && ", "}{CHECKLIST_PLACE[item.id] === "canvas" ? <button type="button" className="pc-inline-link" onClick={() => onGo(item.id)}>{NEEDED[item.id]}</button> : NEEDED[item.id]}</span>
              ))}</Text>
            )}
          </VStack>
          {isLive
            ? <Button size="lg" variant="primary" label="Done" onClick={() => onOpenChange(false)} />
            : <Button size="lg" variant="primary" label="Publish proof" icon={<Send size={16} />} isDisabled={!checklist.canPublish || isPublishing} onClick={onPublish}>{isPublishing ? "Publishing…" : "Publish"}</Button>}
        </HStack>
      </VStack>
    </Drawer>
  );
}
