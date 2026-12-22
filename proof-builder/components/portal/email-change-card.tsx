"use client";
import { useState } from "react";
import { Mail } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";

function message(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  const code = (error as { body?: { error?: { code?: string } } } | null)?.body?.error?.code;
  if (code === "EMAIL_ALREADY_REGISTERED") return "That email already belongs to another account.";
  if (status === 401) return "The password you entered is not correct.";
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

/** Changes the sign-in email. The new address only takes effect once its owner opens the emailed link. */
export function EmailChangeCard({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState(""), [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [sentTo, setSentTo] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await apiClient("/auth/request-email-change", { method: "POST", body: JSON.stringify({ newEmail: newEmail.trim(), currentPassword: password }) });
      setSentTo(newEmail.trim()); setOpen(false); setNewEmail(""); setPassword("");
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }

  return (
    <VStack gap={3} role="group" aria-labelledby="email-change-heading" className="rounded-2xl bg-muted p-4">
      <HStack gap={3} align="center" justify="between" wrap="wrap">
        <HStack gap={3} align="center" className="min-w-0 flex-1 basis-52">
          <Mail size={19} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
          <VStack className="min-w-0"><Text id="email-change-heading" size="sm" color="secondary">Email</Text><Text weight="semibold" className="[overflow-wrap:anywhere]">{email}</Text></VStack>
        </HStack>
        {hasPassword && !open && <Button size="lg" label="Change email" onClick={() => { setOpen(true); setSentTo(""); setError(""); }} className="bg-surface" />}
      </HStack>
      {sentTo && <Banner role="status" status="success" title={"We sent a confirmation link to " + sentTo} description={`Your email changes once you open it. Until then you keep signing in with ${email}.`} />}
      {!hasPassword && <Text as="p" size="sm" color="secondary">Your email is managed by your Google sign-in, so it cannot be changed here.</Text>}
      {open && (
        <form className="flex w-full max-w-md flex-col gap-4" onSubmit={e => void submit(e)}>
          <TextInput type="email" size="lg" width="100%" label="New email address" autoComplete="email" isRequired value={newEmail} onChange={setNewEmail} />
          <TextInput type="password" size="lg" width="100%" label="Your password" autoComplete="current-password" isRequired value={password} onChange={setPassword} />
          {error && <Banner role="alert" status="error" title={error} />}
          <HStack gap={2} wrap="wrap"><Button type="submit" variant="primary" size="lg" label={busy ? "Sending…" : "Send confirmation link"} isLoading={busy} isDisabled={!newEmail.trim() || !password} /><Button size="lg" label="Cancel" onClick={() => setOpen(false)} className="bg-surface" /></HStack>
        </form>
      )}
    </VStack>
  );
}
