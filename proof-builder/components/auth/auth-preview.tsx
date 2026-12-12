import type { ReactNode } from "react";
import { ArrowRight, Box, Check, ChevronRight, Code2, Folder, Image as ImageIcon, Smartphone } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

/* Sample content for the sign-in page. Made-up project names on purpose: these are not real clients. */
const PROJECTS: { icon: ReactNode; tone: string; name: string; when: string }[] = [
  { icon: <Code2 size={18} />, tone: "auth-tile", name: "Portfolio website", when: "Updated 2h ago" },
  { icon: <Smartphone size={18} />, tone: "auth-tone-violet", name: "Mobile app design", when: "Updated 1d ago" },
  { icon: <Box size={18} />, tone: "auth-tone-green", name: "Data dashboard", when: "Updated 2d ago" },
];

function CardTitle({ icon, title, more }: { icon: ReactNode; title: string; more: string }) {
  return (
    <HStack align="center" justify="between" gap={2}>
      <HStack gap={2} align="center" className="min-w-0 text-accent-bg">{icon}<Text weight="semibold" className="whitespace-nowrap">{title}</Text></HStack>
      <HStack gap={1} align="center" className="text-accent"><Text size="xsm" weight="medium" color="accent" className="whitespace-nowrap">{more}</Text><ArrowRight size={12} /></HStack>
    </HStack>
  );
}

/** Original drawing of a glass office corner against a clear sky. */
function Building() {
  const left = [0, 1, 2, 3, 4, 5], rows = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 332 114" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-auto w-full rounded-md">
      <defs>
        <linearGradient id="ap-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#a9cdfb" /><stop offset="1" stopColor="#e6f1ff" /></linearGradient>
        <linearGradient id="ap-left" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#2c5ca8" /><stop offset="1" stopColor="#6fa2e6" /></linearGradient>
        <linearGradient id="ap-right" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b7d6fb" /><stop offset="1" stopColor="#4f86d2" /></linearGradient>
      </defs>
      <path fill="url(#ap-sky)" d="M0 0h332v114H0z" />
      <path d="M170 16L40 114h130z" fill="url(#ap-left)" /><path d="M170 16l132 98H170z" fill="url(#ap-right)" />
      <g stroke="#e4f0ff" strokeOpacity=".55" strokeWidth=".9">
        {left.map(i => <path key={`l${i}`} d={`M${170 - i * 22} ${16 + i * 16.6}V114M${170 + i * 22} ${16 + i * 16.3}V114`} />)}
        {rows.map(i => <path key={`r${i}`} d={`M170 ${34 + i * 18}L${64 - i * 34} ${114 + i * 18}M170 ${34 + i * 18}l${108 + i * 34} ${80}`} />)}
      </g>
      <path d="M170 16v98" stroke="#1f4887" strokeWidth="1.4" />
    </svg>
  );
}

export function BuilderPreview() {
  return (
    <HStack align="start" className="w-full gap-2.5">
      <Card padding={4} elevation="med" className="min-w-0 flex-1 xl:mt-4">
        <VStack gap={3}>
          <CardTitle icon={<Folder size={22} />} title="Your Projects" more="View all" />
          <VStack className="overflow-hidden rounded-md border border-border">
            {PROJECTS.map((p, i) => (
              <HStack key={p.name} gap={3} align="center" className={`px-4 py-3 ${i ? "border-t border-border" : "bg-accent-muted"}`}>
                <HStack align="center" justify="center" className={`size-9 shrink-0 rounded-md ${p.tone}`}>{p.icon}</HStack>
                <VStack className="min-w-0 flex-1"><Text size="sm" weight="semibold" maxLines={1} hasTruncateTooltip={false}>{p.name}</Text><Text size="xsm" color="secondary">{p.when}</Text></VStack>
                <ChevronRight size={16} />
              </HStack>
            ))}
          </VStack>
        </VStack>
      </Card>
      <VStack className="hidden min-w-0 flex-1 gap-3 xl:flex">
        <Card padding={4} elevation="low" className="auth-note me-8">
          <HStack gap={3} align="center">
            <HStack align="center" justify="center" className="size-10 shrink-0 rounded-full auth-tone-check"><Check size={22} strokeWidth={3} /></HStack>
            <VStack className="min-w-0"><Text size="sm" weight="semibold">Submission Successful</Text><Text size="xsm" color="secondary">Your project has been submitted.</Text></VStack>
          </HStack>
        </Card>
        <Card padding={4} elevation="med">
          <VStack gap={3}>
            <CardTitle icon={<ImageIcon size={20} />} title="Portfolio Preview" more="View Portfolio" />
            <Building />
            <VStack gap={1.5} className="pb-1">{["w-3/5", "w-11/12", "w-3/5"].map((w, i) => <span key={i} className={`block h-1.5 rounded-full bg-track ${w}`} />)}</VStack>
          </VStack>
        </Card>
      </VStack>
    </HStack>
  );
}
