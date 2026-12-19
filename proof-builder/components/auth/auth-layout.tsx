"use client";
import { useState, type ReactNode } from "react";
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

/** One centred card, for the forgot and reset password pages. Sign-in uses AuthFrame. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <VStack as="main" id="main-content" justify="center" align="center" className="auth-page min-h-dvh">
      <Card padding={0} className="auth-card">{children}</Card>
    </VStack>
  );
}

export function Tile({ icon, className = "size-12" }: { icon: ReactNode; className?: string }) {
  return <HStack as="span" aria-hidden="true" align="center" justify="center" className={`auth-tile shrink-0 ${className}`}>{icon}</HStack>;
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
