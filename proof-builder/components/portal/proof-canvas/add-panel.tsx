"use client";
import { Circle, CircleCheck, FileText, Image as ImageIcon, LayoutGrid, Link2, Type, Video, type LucideIcon } from "lucide-react";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { ChecklistId, ChecklistItem } from "@/lib/proof-checklist";

export type AddKind = "image" | "grid" | "video" | "text" | "file" | "link";
export const ADD_KINDS: { kind: AddKind; label: string; Icon: LucideIcon }[] = [
  { kind: "image", label: "Image", Icon: ImageIcon }, { kind: "grid", label: "Grid", Icon: LayoutGrid }, { kind: "video", label: "Video", Icon: Video },
  { kind: "text", label: "Text", Icon: Type }, { kind: "file", label: "File", Icon: FileText }, { kind: "link", label: "Link", Icon: Link2 },
];

function AddButtons({ onAdd, className }: { onAdd: (kind: AddKind) => void; className: string }) {
  return <>{ADD_KINDS.map(({ kind, label, Icon }) => (
    <button key={kind} type="button" className={className} onClick={() => onAdd(kind)}>
      <Icon size={22} aria-hidden="true" className="text-accent" /><Text size="sm" weight="medium">{label}</Text>
    </button>
  ))}</>;
}

/** Beside the canvas on wide screens: what can be added, and what publishing still needs. */
export function AddPanel({ items, completed, onAdd, onGo }: { items: ChecklistItem[]; completed: number; onAdd: (kind: AddKind) => void; onGo: (id: ChecklistId) => void }) {
  return (
    <VStack as="aside" gap={4} aria-label="Add work and progress" className="pc-side">
      <VStack gap={3} className="rounded-2xl border border-border bg-surface p-4">
        <Heading level={2} weight="semibold" className="type-card-title">Add to your proof</Heading>
        <Grid columns={2} gap={2} role="group" aria-label="Add to your proof"><AddButtons onAdd={onAdd} className="pc-add" /></Grid>
      </VStack>
      <VStack gap={2} className="rounded-2xl border border-border bg-surface p-4">
        <HStack justify="between" align="center" gap={2}><Heading level={2} weight="semibold" className="type-card-title">Ready to publish</Heading><Text color="secondary">{completed} of {items.length}</Text></HStack>
        <VStack as="ul" className="m-0 list-none p-0">
          {items.map(item => (
            <li key={item.id}>
              <button type="button" className="pc-check" onClick={() => onGo(item.id)}>
                {item.done ? <CircleCheck size={18} aria-hidden="true" className="shrink-0 text-success" /> : <Circle size={18} aria-hidden="true" className="shrink-0 text-secondary" />}
                <Text color={item.done ? "primary" : "secondary"}>{item.label}<Text className="sr-only">{item.done ? " (done)" : " (still needed)"}</Text></Text>
              </button>
            </li>
          ))}
        </VStack>
      </VStack>
    </VStack>
  );
}

/** The same choices along the bottom on phones. */
export function AddDock({ onAdd }: { onAdd: (kind: AddKind) => void }) {
  return <HStack role="group" aria-label="Add to your proof" className="pc-dock"><AddButtons onAdd={onAdd} className="pc-dock-add" /></HStack>;
}
