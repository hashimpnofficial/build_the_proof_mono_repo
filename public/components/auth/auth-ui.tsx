"use client";
import { useState, type ReactNode } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { Field } from "@astryxdesign/core/Field";
import { HStack } from "@astryxdesign/core/HStack";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";

/** Pale shapes behind the header, page and footer. */
export function JoinBackdrop() {
  return (
    <div className="join-backdrop" aria-hidden="true">
      <svg width="440" height="460" viewBox="0 0 440 460" fill="none" style={{ left: -80, top: 0 }}>
        <defs><linearGradient id="jb-a" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#dbe8ff" /><stop offset="1" stopColor="#c4d9ff" stopOpacity=".75" /></linearGradient></defs>
        <path d="M0 60c110 20 198 110 198 190S120 350 0 400z" fill="url(#jb-a)" />
      </svg>
      <svg width="620" height="560" viewBox="0 0 620 560" fill="none" style={{ right: 0, top: 0 }}>
        <defs><linearGradient id="jb-b" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#b9d1ff" /><stop offset="1" stopColor="#e6efff" stopOpacity="0" /></linearGradient><linearGradient id="jb-c" x1="1" y1="0" x2=".2" y2="1"><stop stopColor="#a9c6ff" stopOpacity=".9" /><stop offset="1" stopColor="#e3edff" stopOpacity="0" /></linearGradient></defs>
        <path d="M110 0c70 110 260 180 510 178V0z" fill="url(#jb-b)" opacity=".5" />
        <path d="M620 90C480 170 400 300 402 420s90 130 218 140z" fill="url(#jb-c)" />
      </svg>
      <svg width="340" height="420" viewBox="0 0 340 420" fill="none" style={{ right: 0, bottom: 0 }}>
        <defs><linearGradient id="jb-d" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#b3ceff" /><stop offset="1" stopColor="#dce8ff" stopOpacity=".5" /></linearGradient></defs>
        <path d="M340 40C200 80 90 210 60 420h280z" fill="url(#jb-d)" />
      </svg>
      <svg width="480" height="180" viewBox="0 0 480 180" fill="none" style={{ left: 0, bottom: 0 }}>
        <path d="M0 42c180-20 350 40 456 138H0z" fill="#e9f1ff" fillOpacity=".7" /><path d="M0 42c180-20 350 40 456 138" stroke="#a9c5f7" strokeWidth="1.4" />
      </svg>
    </div>
  );
}

export function Tile({ icon, navy, className = "size-16" }: { icon: ReactNode; navy?: boolean; className?: string }) {
  return <HStack as="span" aria-hidden="true" align="center" justify="center" className={`auth-tile ${navy ? "auth-tile-navy" : ""} shrink-0 ${className}`}>{icon}</HStack>;
}

/** Short ticked points. */
export function Points({ items, className = "gap-2" }: { items: string[]; className?: string }) {
  return (
    <VStack as="ul" className={`m-0 list-none p-0 ${className}`}>
      {items.map(item => (
        <HStack as="li" key={item} gap={2} align="center">
          <HStack as="span" aria-hidden="true" align="center" justify="center" className="size-4.5 shrink-0 rounded-full bg-accent-bg text-on-accent"><Check size={11} strokeWidth={3.4} /></HStack>
          <Text color="secondary" className="join-card-text">{item}</Text>
        </HStack>
      ))}
    </VStack>
  );
}

type Rules = { required?: boolean; minLength?: number; maxLength?: number; pattern?: string };
type JoinFieldProps = Rules & {
  id: string; label: string; value: string; onChange: (value: string) => void; type?: "text" | "email"; placeholder?: string; autoComplete?: string; hint?: string; autoFocus?: boolean; className?: string;
};

/** Text box. The rules go straight to the input, so the browser still checks them before submitting. */
export function JoinField({ id, label, value, onChange, type = "text", placeholder, autoComplete, hint, autoFocus, className = "", ...rules }: JoinFieldProps) {
  return (
    <VStack className={`min-w-0 gap-1.5 ${className}`}>
      <TextInput {...rules} id={id} type={type} size="lg" width="100%" label={label} placeholder={placeholder} value={value} onChange={onChange} autoComplete={autoComplete} hasAutoFocus={autoFocus}
        aria-describedby={hint ? `${id}-hint` : undefined} controlClassName="h-(--auth-control) px-4" />
      {hint && <Text as="p" id={`${id}-hint`} size="sm" color="secondary">{hint}</Text>}
    </VStack>
  );
}

/** Password box with a show/hide button. */
export function JoinPassword({ id, label, value, onChange, hint, toggleName = "password", ...rules }: Rules & { id: string; label: string; value: string; onChange: (value: string) => void; hint?: string; toggleName?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <VStack className="min-w-0 gap-1.5">
      <VStack className="relative">
        <TextInput {...rules} id={id} type={shown ? "text" : "password"} size="lg" width="100%" label={label} value={value} onChange={onChange} autoComplete="new-password" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false}
          aria-describedby={hint ? `${id}-hint` : undefined} controlClassName="h-(--auth-control) ps-4 pe-12" />
        <HStack align="center" className="absolute end-2 bottom-0 h-(--auth-control)">
          <IconButton type="button" variant="ghost" label={`${shown ? "Hide" : "Show"} ${toggleName}`} icon={shown ? <EyeOff size={20} /> : <Eye size={20} />} onClick={() => setShown(v => !v)} className="text-secondary" />
        </HStack>
      </VStack>
      {hint && <Text as="p" id={`${id}-hint`} size="sm" color="secondary">{hint}</Text>}
    </VStack>
  );
}

/** Label for a native control: select or date. Phones show their own picker for these. */
export function JoinControl({ id, label, className = "", children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return <Field label={label} inputID={id} width="100%" className={`min-w-0 ${className}`}>{children}</Field>;
}
