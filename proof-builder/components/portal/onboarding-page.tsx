"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Code, DollarSign, Megaphone } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { createBuilderProfile, setBuilderSkills, updateUserProfile, type AppData } from "@/lib/data";
import { ApiError, apiClient } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import type { SkillDto, User } from "@/types";
import { SkillPicker } from "./skill-picker";
import { CardFan, FanLabel } from "./ui/art";
import { matAt, StageBar } from "./ui/cover";

interface BuilderOnboardingProps {
  profile: User | null;
  data: AppData;
  onComplete?: () => void;
}

const DOMAINS = [
  { id: "programming", label: "Programming & Tech", icon: Code, description: "Full-stack, frontend, backend, mobile, DevOps, and data engineering." },
  { id: "marketing", label: "Growth & Marketing", icon: Megaphone, description: "Performance media, SEO, content, brand strategy, and analytics." },
  { id: "finance", label: "Finance & Operations", icon: DollarSign, description: "Financial modeling, business ops, FP&A, and market research." },
];

const DEFAULT_HEADLINES: Record<string, string> = {
  programming: "Software Engineer & Builder",
  marketing: "Growth & Performance Marketer",
  finance: "Financial Analyst & Modeling Specialist",
};
const STEPS = ["Your field", "Your profile", "Start building"];

function StepHeading({ title, text }: { title: string; text: string }) {
  return <VStack gap={1}><Heading level={1} weight="semibold" textWrap="balance">{title}</Heading><Text as="p" type="large" color="secondary" className="max-w-2xl">{text}</Text></VStack>;
}

export function BuilderOnboarding({ profile, data, onComplete }: BuilderOnboardingProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedDomain, setSelectedDomain] = useState<string>("programming");
  
  // Profile fields
  const [username, setUsername] = useState(
    profile?.username || profile?.email?.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_-]/g, "") || ""
  );
  const [headline, setHeadline] = useState(profile?.headline || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [location, setLocation] = useState(profile?.location || "");
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [addedSkills, setAddedSkills] = useState<SkillDto[]>([]);
  const allSkills = useMemo(() => [...data.skills.filter(skill => !addedSkills.some(added => added.id === skill.id)), ...addedSkills], [data.skills, addedSkills]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");


  async function handleFinish(destination: "/user/proofs/new" | "/user/dashboard") {
    setBusy(true);
    setError("");
    try {
      const category = data.skillCategories.find(c => c.slug === selectedDomain);
      if (!category) {
        throw new Error("Skill categories are still loading. Please try again.");
      }
      const skillIds = selectedSkillIds;

      // 1. Create or update builder profile
      await createBuilderProfile({
        username: username.trim().toLowerCase(),
        headline: headline.trim() || undefined,
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
        primarySkillCategoryId: category.id,
      }).catch(async (error: unknown) => {
        // Only "you already have a profile" means update it instead. Anything else (a taken
        // username, a validation error) must reach the person, not be hidden behind a second call.
        const code = error instanceof ApiError ? (error.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
        if (code !== "PROFILE_ALREADY_EXISTS") throw error;
        await updateUserProfile({
          username: username.trim().toLowerCase(),
          headline: headline.trim() || undefined,
          bio: bio.trim() || undefined,
          location: location.trim() || undefined,
          primarySkillCategoryId: category.id,
        });
      });
      await setBuilderSkills(skillIds);

      // 2. Mark onboarding completed via auth onboarding endpoint
      try {
        await apiClient("/auth/onboarding", {
          method: "POST",
          body: JSON.stringify({ isComplete: true, step: 3 }),
        });
      } catch {
        // Continue if backend handles completion implicitly via builder profile
      }

      if (onComplete) {
        onComplete();
      } else {
        router.push(destination);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete onboarding. Please check your username.");
      setBusy(false);
    }
  }

  const selectedCategory = data.skillCategories.find(category => category.slug === selectedDomain);

  const next = (label: string) => <HStack as="span" gap={2} align="center">{label} <ArrowRight size={16} aria-hidden="true" /></HStack>;

  return (
    <VStack gap={8} className="mx-auto w-full max-w-4xl py-6 sm:py-10">
      <StageBar label="Setup progress" steps={STEPS.map((label, i) => ({ label, state: step > i + 1 ? "done" : step === i + 1 ? "current" : "todo" }))} />
      {error && <Banner role="alert" status="error" title={error} />}

      {step === 1 && <>
        <StepHeading title="What do you do best?" text="Pick the field where you make your best work. You can add projects from any field later." />
        <div role="group" aria-label="Your field" className="grid gap-5 sm:grid-cols-3">
          {DOMAINS.map((d, i) => {
            const isSelected = selectedDomain === d.id;
            return (
              <button key={d.id} type="button" aria-pressed={isSelected} onClick={() => setSelectedDomain(d.id)} className="flex cursor-pointer items-center gap-4 text-start sm:block">
                <span className={`relative flex size-24 shrink-0 items-center justify-center rounded-2xl sm:h-40 sm:w-full ${matAt(i)} ${isSelected ? "ring-3 ring-accent-bg ring-offset-2" : ""}`}>
                  <d.icon size={44} strokeWidth={1.5} aria-hidden="true" />
                  {isSelected && <span aria-hidden="true" className="absolute end-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-accent-bg text-white"><Check size={16} strokeWidth={3} /></span>}
                </span>
                <span className="block min-w-0 sm:mt-3"><span className="type-card-title block">{d.label}</span><Text color="secondary" size="sm" className="block">{d.description}</Text></span>
              </button>
            );
          })}
        </div>
        <HStack justify="end"><Button variant="primary" size="lg" label="Continue" onClick={() => { if (!headline) setHeadline(DEFAULT_HEADLINES[selectedDomain] ?? "Proof Builder"); setStep(2); }} className="h-11 px-6">{next("Continue")}</Button></HStack>
      </>}

      {step === 2 && (
        <form className="contents" onSubmit={e => { e.preventDefault(); if (username.trim() && headline.trim()) setStep(3); }}>
          <StepHeading title="Set up your profile" text="Companies see this with every proof and application you send." />
          <VStack gap={5} className="max-w-2xl">
            <TextInput size="lg" width="100%" label="Username" isRequired placeholder="your-handle" autoComplete="username" description={"Your page: " + publicAppHref("/builders/").replace(/^https?:\/\//, "") + (username || "your-handle")} value={username} onChange={v => setUsername(v.toLowerCase().replace(/[^a-z0-9_-]/g, ""))} />
            <TextInput size="lg" width="100%" label="Headline" isRequired placeholder="Next.js developer building fast web products" value={headline} onChange={setHeadline} />
            <TextArea size="lg" width="100%" label="About your work" isOptional rows={3} placeholder="What you build and the problems you solve." value={bio} onChange={setBio} />
            <TextInput size="lg" width="100%" label="Location" isOptional placeholder="Bengaluru, India" value={location} onChange={setLocation} />
            <SkillPicker skills={allSkills} categoryId={selectedCategory?.id} selectedIds={selectedSkillIds} onChange={setSelectedSkillIds} onSkillCreated={skill => setAddedSkills(old => [...old.filter(item => item.id !== skill.id), skill])} max={30} label="Key skills" />
          </VStack>
          <HStack justify="between"><Button size="lg" label="Back" onClick={() => setStep(1)} className="h-11 px-5" /><Button type="submit" variant="primary" size="lg" label="Continue" isDisabled={!username.trim() || !headline.trim()} className="h-11 px-6">{next("Continue")}</Button></HStack>
        </form>
      )}

      {step === 3 && (
        <HStack gap={6} align="center" className="wash-panel flex-col-reverse overflow-hidden rounded-3xl px-6 pt-8 md:flex-row md:ps-10 md:pt-0">
          <VStack gap={5} className="min-w-0 flex-1 pb-8 md:py-10">
            <StepHeading title="Your profile is ready" text="Companies hire here from real work. Add your first proof: the problem, what you did, and the files that show it." />
            <HStack gap={3} wrap="wrap">
              <Button variant="primary" size="lg" label={busy ? "Saving profile…" : "Create your first proof"} isLoading={busy} onClick={() => void handleFinish("/user/proofs/new")} className="h-11 px-6" />
              <Button size="lg" label="Go to dashboard" isDisabled={busy} onClick={() => void handleFinish("/user/dashboard")} className="h-11 bg-surface px-5" />
            </HStack>
          </VStack>
          <HStack aria-hidden="true" align="end" className="h-44 shrink-0 self-center md:h-64 md:self-end"><CardFan className="h-full w-auto"><FanLabel mark="bolt" lines={["Build", "Show", "Grow"]} /></CardFan></HStack>
        </HStack>
      )}
    </VStack>
  );
}
