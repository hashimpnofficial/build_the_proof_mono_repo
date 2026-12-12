"use client";
import type { ReactNode } from "react";
import NextLink from "next/link";
import { ArrowRight, BriefcaseBusiness, Building2, FileCheck2, Headphones, HelpCircle, Rocket, Users } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { Theme } from "@astryxdesign/core/theme";
import { VStack } from "@astryxdesign/core/VStack";
import { BuilderWorkspaceArt, CompanyWorkspaceArt } from "@/components/auth/auth-art";
import { Points, Tile } from "@/components/auth/auth-ui";
import { roleAppHref } from "@/lib/role-apps";
import { themes } from "@/src/astryx-themes";

function WorkspaceCard({ navy, icon, audienceIcon, audience, name, text, points, href, action, art }: {
  navy?: boolean; icon: ReactNode; audienceIcon: ReactNode; audience: string; name: string; text: string; points: string[]; href: string; action: string; art: ReactNode;
}) {
  return (
    <Card padding={0} className="gateway-card">
      {/* The whole card is clickable with a mouse; keyboard and screen readers use the button. */}
      <NextLink href={href} aria-hidden="true" tabIndex={-1} className="absolute inset-0 z-10" />
      <HStack aria-hidden="true" className="gateway-art hidden md:flex lg:hidden xl:flex">{art}</HStack>
      <VStack className="relative h-full gap-4 p-6 sm:p-8 xl:px-10">
        <HStack justify="between" align="start" gap={3}>
          <Tile icon={icon} navy={navy} />
          <HStack gap={2} align="center" className="rounded-full bg-accent-muted px-4 py-2 text-accent">{audienceIcon}<Text size="sm" weight="semibold" color="accent" className="whitespace-nowrap">{audience}</Text></HStack>
        </HStack>
        <VStack className="gap-2 md:max-w-[56%] lg:max-w-none xl:max-w-[56%]">
          <Heading level={2} weight="bold" className="join-card-name">{name}</Heading>
          <Text as="p" color="secondary" textWrap="pretty" className="join-card-text">{text}</Text>
        </VStack>
        <Points items={points} />
        <HStack className="relative z-20 mt-auto pt-1">
          <Button href={href} variant="primary" size="lg" label={action} className={`${navy ? "auth-navy" : "auth-primary"} h-13 w-full rounded-full sm:w-74`}>
            <HStack as="span" gap={3} align="center" className="text-base font-semibold">{action}<ArrowRight size={18} aria-hidden="true" /></HStack>
          </Button>
        </HStack>
      </VStack>
    </Card>
  );
}

/** Public sign-in page: choose the workspace to open. */
export function WorkspaceGateway() {
  return (
    <VStack as="main" id="main-content" className="join-page max-w-[1396px] gap-8">
      <VStack align="center" className="gap-3 text-center">
        <HStack gap={2} align="center" className="rounded-full bg-accent-muted px-5 py-2.5 text-accent"><Rocket size={18} aria-hidden="true" /><Text size="sm" weight="semibold" color="accent" className="uppercase tracking-wide">Workspace gateway</Text></HStack>
        <HStack align="center" justify="center" className="gap-6">
          <span aria-hidden="true" className="join-rule" />
          <Heading level={1} weight="bold" justify="center" textWrap="balance" className="join-title">Sign in to <Text type="inherit" weight="bold" className="join-blue">Build The Proof</Text></Heading>
          <span aria-hidden="true" className="join-rule join-rule-end" />
        </HStack>
        <Text as="p" color="secondary" justify="center" textWrap="pretty" className="join-lead">Select your workspace to access your dedicated dashboard, tools, and published records.</Text>
      </VStack>

      <div className="grid gap-7 lg:grid-cols-2">
        <WorkspaceCard icon={<FileCheck2 size={32} />} audienceIcon={<Users size={18} aria-hidden="true" />} audience="Students & Builders" name="Proof Builder"
          text="Manage your proofs, link your GitHub projects, submit challenge deliverables, and build your published reputation."
          points={["Submit Proofs & Projects", "Track Submissions", "Build Your Portfolio"]} href={roleAppHref("user", "/dashboard")} action="Open Proof Builder" art={<BuilderWorkspaceArt />} />
        <Theme theme={themes["btp-company"]} mode="light">
          <WorkspaceCard navy icon={<BriefcaseBusiness size={32} />} audienceIcon={<Building2 size={18} aria-hidden="true" />} audience="Recruiters & Companies" name="Company Portal"
            text="Post hiring challenges, evaluate builder submissions, discover published talent, and manage your team pipeline."
            points={["Post Challenges", "Review Submissions", "Manage Team Pipeline"]} href={roleAppHref("company", "/dashboard")} action="Open Company Portal" art={<CompanyWorkspaceArt />} />
        </Theme>
      </div>

      <HStack align="center" justify="center" wrap="wrap" className="gap-x-7 gap-y-3 pt-2">
        <span aria-hidden="true" className="join-rule" />
        <HStack gap={2} align="center"><HelpCircle size={20} aria-hidden="true" className="me-1" /><Text weight="medium">New to Build The Proof? <Link href="/signup" weight="semibold" hasUnderline>Create an account</Link></Text></HStack>
        <span aria-hidden="true" className="hidden h-7 w-px bg-border-strong sm:block" />
        <HStack gap={2} align="center"><Headphones size={20} aria-hidden="true" className="me-1" /><Text weight="medium">Need help? <Link href="/contact" weight="semibold" hasUnderline>Contact support</Link></Text></HStack>
        <span aria-hidden="true" className="join-rule join-rule-end" />
      </HStack>
    </VStack>
  );
}
