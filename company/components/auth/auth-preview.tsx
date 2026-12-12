"use client";
import type { ReactNode } from "react";
import { ArrowRight, Check, Code2, Database, ImageIcon, Layers, Users } from "@/lib/icons";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";

/* Sample content for the sign-in page: common job titles, no companies, people or results. */
const ROLES: { icon: ReactNode; tone: string; name: string; note: string; status: string; color: "green" | "blue" | "gray" }[] = [
  { icon: <Code2 size={18} />, tone: "auth-tile", name: "Frontend Developer", note: "Reviewing proofs", status: "Active", color: "green" },
  { icon: <Layers size={18} />, tone: "auth-tone-violet", name: "Full Stack Engineer", note: "Interviews booked", status: "Active", color: "blue" },
  { icon: <Database size={18} />, tone: "auth-tone-green", name: "Backend Developer", note: "Not published yet", status: "Draft", color: "gray" },
];

function CardTitle({ icon, title, more }: { icon: ReactNode; title: string; more: string }) {
  return (
    <HStack align="center" justify="between" gap={2}>
      <HStack gap={2} align="center" className="min-w-0 text-accent-bg">{icon}<Text weight="semibold" className="whitespace-nowrap">{title}</Text></HStack>
      <HStack gap={1} align="center" className="text-accent"><Text size="xsm" weight="medium" color="accent" className="whitespace-nowrap">{more}</Text><ArrowRight size={12} /></HStack>
    </HStack>
  );
}

/** Original drawing of a project page with a chart, as a builder might submit it. */
function ProjectDrawing() {
  return (
    <svg viewBox="0 0 332 114" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-auto w-full rounded-md">
      <defs><linearGradient id="cp-sky" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1c2a52" /><stop offset="1" stopColor="#3b63b8" /></linearGradient><linearGradient id="cp-area" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6ea0ff" stopOpacity=".55" /><stop offset="1" stopColor="#6ea0ff" stopOpacity="0" /></linearGradient></defs>
      <path fill="url(#cp-sky)" d="M0 0h332v114H0z" />
      <rect x="46" y="18" width="240" height="110" rx="9" fill="#fff" />
      <circle cx="60" cy="30" r="3" fill="#ff8a8a" /><circle cx="70" cy="30" r="3" fill="#ffc861" /><circle cx="80" cy="30" r="3" fill="#5fd69a" />
      <rect x="58" y="44" width="52" height="30" rx="5" fill="#e9efff" /><rect x="58" y="80" width="52" height="30" rx="5" fill="#e8f9ef" />
      <path d="M122 100c18-4 22-30 42-28s20 16 38 10 22-30 40-30 18 8 32 4v58H122z" fill="url(#cp-area)" />
      <path d="M122 100c18-4 22-30 42-28s20 16 38 10 22-30 40-30 18 8 32 4" stroke="#2f6bff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function CompanyPreview() {
  return (
    <HStack align="start" className="w-full gap-2.5">
      <Card padding={4} elevation="med" className="min-w-0 flex-1 xl:mt-4">
        <VStack gap={3}>
          <CardTitle icon={<Users size={22} />} title="Hiring Pipeline" more="View all" />
          <VStack className="overflow-hidden rounded-md border border-border">
            {ROLES.map((r, i) => (
              <HStack key={r.name} gap={3} align="center" className={`px-3.5 py-3 ${i ? "border-t border-border" : "bg-accent-muted"}`}>
                <HStack align="center" justify="center" className={`size-9 shrink-0 rounded-md ${r.tone}`}>{r.icon}</HStack>
                <VStack className="min-w-0 flex-1"><Text size="sm" weight="semibold" maxLines={1} hasTruncateTooltip={false}>{r.name}</Text><Text size="xsm" color="secondary">{r.note}</Text></VStack>
                <Token size="sm" label={r.status} color={r.color} />
              </HStack>
            ))}
          </VStack>
        </VStack>
      </Card>
      <VStack className="hidden min-w-0 flex-1 gap-3 xl:flex">
        <Card padding={4} elevation="low" className="auth-note me-8">
          <HStack gap={3} align="center">
            <HStack align="center" justify="center" className="auth-tone-check size-10 shrink-0 rounded-full"><Check size={20} weight="bold" /></HStack>
            <VStack className="min-w-0"><Text size="sm" weight="semibold">Proof Reviewed</Text><Text size="xsm" color="secondary">Candidate moved to interview.</Text></VStack>
          </HStack>
        </Card>
        <Card padding={4} elevation="med">
          <VStack gap={3}>
            <CardTitle icon={<ImageIcon size={20} />} title="Candidate Proof" more="View Proof" />
            <ProjectDrawing />
            <VStack gap={1.5} className="pb-1">{["w-3/5", "w-11/12", "w-3/5"].map((w, i) => <span key={i} className={`block h-1.5 rounded-full bg-track ${w}`} />)}</VStack>
          </VStack>
        </Card>
      </VStack>
    </HStack>
  );
}
