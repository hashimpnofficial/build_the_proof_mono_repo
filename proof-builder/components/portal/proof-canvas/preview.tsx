"use client";
/** The proof exactly as viewers will see it, at desktop or phone width. */
import { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { VStack } from "@astryxdesign/core/VStack";
import { ProofShowcase } from "@/components/proof-showcase";
import { useAuthProfile } from "@/lib/data";
import type { Catalogue } from "./publish-panel";
import type { ProofDraft } from "./use-proof-draft";

export function Preview({ draft, catalogue, isOpen, onOpenChange }: { draft: ProofDraft; catalogue: Catalogue; isOpen: boolean; onOpenChange: (isOpen: boolean) => void }) {
  const { profile } = useAuthProfile(), { values } = draft;
  const [width, setWidth] = useState("desktop");
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} variant="fullscreen" padding={0}>
      <VStack className="min-h-full bg-body">
        <HStack gap={3} align="center" justify="between" wrap="wrap" className="sticky top-0 z-10 border-b border-border bg-surface px-6 py-3">
          <Heading level={2} weight="semibold">Preview</Heading>
          <HStack className="max-sm:hidden"><SegmentedControl label="Preview width" value={width} onChange={setWidth}>
            <SegmentedControlItem value="desktop" label="Desktop" icon={<Monitor size={16} />} />
            <SegmentedControlItem value="phone" label="Phone" icon={<Smartphone size={16} />} />
          </SegmentedControl></HStack>
          <Button size="lg" variant="primary" label="Close preview" onClick={() => onOpenChange(false)} />
        </HStack>
        <VStack className={`mx-auto w-full bg-surface px-5 py-8 ${width === "phone" ? "pc-phone max-w-sm border-x border-border" : "max-w-7xl sm:px-10"}`}>
          <ProofShowcase
            proof={{
              ...values,
              skillCategory: catalogue.categories.find(category => category.id === values.skillCategoryId),
              skills: values.skillIds.flatMap(id => catalogue.skills.find(skill => skill.id === id) ?? []),
              publishedAt: draft.proof?.publishedAt, files: [],
            }}
            blocks={draft.blocks}
            owner={{ name: profile?.name || "You", username: profile?.username, avatarUrl: profile?.avatarUrl }}
          />
        </VStack>
      </VStack>
    </Dialog>
  );
}
