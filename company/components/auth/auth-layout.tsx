"use client";
import { useId, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { Eye, EyeOff } from "./auth-brand";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";

/*
 * Frame and shared pieces for the signed-out pages. Same file in proof-builder and company:
 * each app supplies its own name and icons (auth-brand), preview cards and wording.
 */

/** Large pale curves behind the page. */
function Backdrop() {
  const id = useId();
  return (
    <svg viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full">
      <defs><linearGradient id={id} x1="640" y1="160" x2="1120" y2="880" gradientUnits="userSpaceOnUse"><stop stopColor="#c6daff" stopOpacity=".5" /><stop offset="1" stopColor="#e3edff" stopOpacity="0" /></linearGradient></defs>
      <path d="M1180 -20C800 20 540 260 540 560c0 210 130 390 340 480h676V-20z" fill={`url(#${id})`} />
      <path d="M-20 818c300 10 520 120 600 226M-20 866c240 14 380 90 452 178" stroke="#b9cffb" strokeWidth="1.5" />
    </svg>
  );
}

/** The page: preview panel on the left from 1024px, the card on the right (centred when there is no panel). */
export function AuthLayout({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <VStack as="main" id="main-content" justify="center" className="auth-page relative isolate min-h-dvh overflow-hidden">
      <Backdrop />
      <HStack className="auth-split">
        {aside && <VStack className="auth-aside">{aside}</VStack>}
        <Card padding={0} className="auth-card">{children}</Card>
      </HStack>
    </VStack>
  );
}

export function Tile({ icon, className = "size-12" }: { icon: ReactNode; className?: string }) {
  return <HStack as="span" aria-hidden="true" align="center" justify="center" className={`auth-tile shrink-0 ${className}`}>{icon}</HStack>;
}

/** Left panel: workspace name, headline with one highlighted word, one line of context and sample cards. */
export function AuthAside({ icon, name, line1, before, accent, after, text, preview }: {
  icon: ReactNode; name: string; line1: string; before?: string; accent: string; after?: string; text: string; preview: ReactNode;
}) {
  return (
    <VStack className="w-full gap-6 xl:ps-5">
      <HStack gap={4} align="center"><Tile icon={icon} className="size-14" /><Text weight="semibold" size="lg" className="type-card-title">{name}</Text></HStack>
      <VStack className="gap-4">
        <Text as="p" className="auth-display">
          {line1}<br />
          {before && <>{before} </>}
          <Text type="inherit" className="relative inline-block whitespace-nowrap text-[#0062ff]">
            {accent}
            <svg viewBox="0 0 250 18" fill="none" aria-hidden="true" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-[.17em] h-[.24em] w-full"><path d="M3 14C70 2 170 -1 248 9 170 5 80 8 5 18 2 18 1 15 3 14z" fill="#3b86ff" /></svg>
          </Text>
          {after && <> {after}</>}
        </Text>
        <Text as="p" color="secondary" className="auth-lead">{text}</Text>
      </VStack>
      {/* Sample cards: decoration only, so they are hidden from assistive tech and cannot be clicked. */}
      <HStack aria-hidden="true" className="auth-samples pointer-events-none w-full select-none pt-2">{preview}</HStack>
    </VStack>
  );
}

/** Top of the card: workspace badge (links to the public site), title and one line of help. */
export function AuthHeader({ icon, name, homeHref, title, text }: { icon: ReactNode; name: string; homeHref: string; title: string; text?: string }) {
  return (
    <VStack align="center" className="gap-3 pb-1 text-center">
      <NextLink href={homeHref} className="relative flex h-12 items-end rounded-full ps-9 no-underline">
        <Tile icon={icon} className="absolute start-0 bottom-0 size-12" />
        <Text size="sm" weight="semibold" color="accent" className="rounded-full bg-accent-muted py-1.5 ps-6 pe-4">{name}</Text>
      </NextLink>
      <Heading level={1} weight="semibold" justify="center" className="auth-title pt-1">{title}</Heading>
      {text && <Text as="p" color="secondary" justify="center" textWrap="balance">{text}</Text>}
    </VStack>
  );
}

type FieldProps = { id: string; label: string; value: string; onChange: (value: string) => void; placeholder?: string; autoComplete?: string; testId?: string; required?: boolean; minLength?: number; description?: string };

/** Native rules the text field passes straight to its input, so the browser still checks before submitting. */
const rules = ({ required = true, minLength }: Pick<FieldProps, "required" | "minLength">) => ({ required, minLength });

export function AuthField({ id, label, value, onChange, placeholder, autoComplete, testId, required, minLength, description, type = "text", inputMode, autoFocus, className = "" }: FieldProps & { type?: "text" | "email"; inputMode?: "numeric"; autoFocus?: boolean; className?: string }) {
  return (
    <TextInput {...rules({ required, minLength })} id={id} data-testid={testId} type={type} size="lg" width="100%" label={label} description={description} placeholder={placeholder}
      value={value} onChange={onChange} autoComplete={autoComplete} inputMode={inputMode} hasAutoFocus={autoFocus} autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false}
      controlClassName={`h-(--auth-control) px-4 ${className}`} />
  );
}

/** Password box with a show/hide button, and room for a link at the end of the label row. */
export function AuthPassword({ id, label, value, onChange, placeholder, autoComplete, testId, required, minLength, toggleName = "password", end }: FieldProps & { toggleName?: string; end?: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <VStack className="relative">
      <TextInput {...rules({ required, minLength })} id={id} data-testid={testId} type={shown ? "text" : "password"} size="lg" width="100%" label={label} placeholder={placeholder}
        value={value} onChange={onChange} autoComplete={autoComplete} autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} controlClassName="h-(--auth-control) ps-4 pe-12" />
      <HStack align="center" className="absolute end-2 bottom-0 h-(--auth-control)">
        <IconButton type="button" variant="ghost" label={`${shown ? "Hide" : "Show"} ${toggleName}`} icon={shown ? <EyeOff size={20} /> : <Eye size={20} />} onClick={() => setShown(v => !v)} className="text-secondary" />
      </HStack>
      {end && <HStack className="absolute end-0 top-0">{end}</HStack>}
    </VStack>
  );
}
