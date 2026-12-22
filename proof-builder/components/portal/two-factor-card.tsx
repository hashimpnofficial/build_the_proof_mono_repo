"use client";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { apiClient } from "@/lib/api/client";
import { Token } from "@astryxdesign/core/Token";

type Step = "idle" | "password" | "verify" | "codes" | "disable";

function message(error: unknown): string {
  const code = (error as { body?: { error?: { code?: string } } } | null)?.body?.error?.code;
  const status = (error as { status?: number } | null)?.status;
  if (code === "TWO_FACTOR_INVALID") return "That code is not correct. Check the time on your phone and try the next code.";
  if (status === 401) return "The password you entered is not correct.";
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

const grouped = (secret: string) => secret.match(/.{1,4}/g)?.join(" ") ?? secret;

/** Optional two-step verification with an authenticator app, plus one-time recovery codes. */
export function TwoFactorCard({ enabled, hasPassword, onChanged }: { enabled: boolean; hasPassword: boolean; onChanged: () => void }) {
  const [step, setStep] = useState<Step>("idle");
  const [password, setPassword] = useState(""), [code, setCode] = useState("");
  const [secret, setSecret] = useState(""), [otpauth, setOtpauth] = useState(""), [recovery, setRecovery] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState(false);

  function reset() { setStep("idle"); setPassword(""); setCode(""); setSecret(""); setOtpauth(""); setError(""); }
  async function run(action: () => Promise<void>) { setBusy(true); setError(""); try { await action(); } catch (e) { setError(message(e)); } finally { setBusy(false); } }

  const start = () => run(async () => {
    const r = await apiClient("/auth/2fa/setup", { method: "POST", body: JSON.stringify({ currentPassword: password }) });
    setSecret(r.data.secret); setOtpauth(r.data.otpauthUrl); setPassword(""); setCode(""); setStep("verify");
  });
  const enable = () => run(async () => {
    const r = await apiClient("/auth/2fa/enable", { method: "POST", body: JSON.stringify({ code }) });
    setRecovery(r.data.recoveryCodes); setStep("codes");
  });
  const disable = () => run(async () => {
    await apiClient("/auth/2fa/disable", { method: "POST", body: JSON.stringify({ currentPassword: password, code }) });
    reset(); onChanged();
  });
  const finish = () => { setRecovery([]); reset(); onChanged(); };
  async function copyCodes() { try { await navigator.clipboard.writeText(recovery.join("\n")); setCopied(true); } catch { setError("Could not copy. Select the codes and copy them by hand."); } }
  function downloadCodes() {
    const href = URL.createObjectURL(new Blob(["Build The Proof recovery codes. Each works once.\n\n" + recovery.join("\n") + "\n"], { type: "text/plain" }));
    const a = document.createElement("a"); a.href = href; a.download = "build-the-proof-recovery-codes.txt"; a.click(); URL.revokeObjectURL(href);
  }

  const cancel = <Button size="lg" label="Cancel" onClick={reset} />;
  const field = "flex w-full max-w-md flex-col gap-4";
  return (
    <Card padding={5} role="region" aria-labelledby="two-factor-heading">
      <VStack gap={4}>
        <HStack gap={3} justify="between" align="start" wrap="wrap">
          <HStack gap={4} align="start" className="min-w-52 flex-1">
            <HStack aria-hidden="true" align="center" justify="center" className="size-12 shrink-0 rounded-xl bg-[#cdebd6] text-[#0b6338]"><ShieldCheck size={22} /></HStack>
            <VStack gap={0.5} className="min-w-0">
              <HStack gap={2} align="center" wrap="wrap"><Heading level={2} weight="semibold" id="two-factor-heading">Two-step verification</Heading>{hasPassword && <Token label={enabled || step === "codes" ? "On" : "Off"} color={enabled || step === "codes" ? "green" : "gray"} />}</HStack>
              <Text as="p" color="secondary">{!hasPassword ? "You sign in with Google, so your Google account protects this one. Turn on two-step verification there."
                : enabled ? "Signing in needs a code from your authenticator app." : "Add a second step so a stolen password is not enough to get in."}</Text>
            </VStack>
          </HStack>
          {hasPassword && step === "idle" && <Button size="lg" variant={enabled ? "secondary" : "primary"} label={enabled ? "Turn off" : "Turn on"} onClick={() => { setStep(enabled ? "disable" : "password"); setError(""); }} />}
        </HStack>
        {error && <Banner role="alert" status="error" title={error} />}

        {step === "password" && (
          <form className={field} onSubmit={e => { e.preventDefault(); void start(); }}>
            <TextInput type="password" size="lg" width="100%" label="Confirm your password to begin" autoComplete="current-password" isRequired value={password} onChange={setPassword} />
            <HStack gap={2}><Button type="submit" variant="primary" size="lg" label={busy ? "Checking…" : "Continue"} isLoading={busy} isDisabled={!password} />{cancel}</HStack>
          </form>
        )}

        {step === "verify" && (
          <form className={field} onSubmit={e => { e.preventDefault(); void enable(); }}>
            <ol className="grid list-decimal gap-2 ps-5">
              <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
              <li>Add a new account and enter this key: <strong className="font-mono tracking-wider break-all" data-testid="two-factor-secret">{grouped(secret)}</strong>. On a phone you can also <Link href={otpauth}>open it in your authenticator app</Link>.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <TextInput size="lg" width="100%" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" isRequired value={code} onChange={v => setCode(v.slice(0, 7))} />
            <HStack gap={2}><Button type="submit" variant="primary" size="lg" label={busy ? "Checking…" : "Turn on"} isLoading={busy} isDisabled={code.replace(/\s/g, "").length < 6} />{cancel}</HStack>
          </form>
        )}

        {step === "codes" && (
          <VStack gap={4} className="max-w-md">
            <Text as="p"><Text weight="semibold">Two-step verification is on.</Text> Save these recovery codes somewhere safe. Each works once if you lose your phone, and they will not be shown again.</Text>
            <ul className="grid list-none grid-cols-2 gap-1.5 rounded-xl bg-muted p-4 font-mono" data-testid="recovery-codes">{recovery.map(c => <li key={c}>{c}</li>)}</ul>
            <HStack gap={2} wrap="wrap">
              <Button size="lg" label={copied ? "Copied" : "Copy codes"} onClick={() => void copyCodes()} />
              <Button size="lg" label="Download" onClick={downloadCodes} />
              <Button size="lg" variant="primary" label="I have saved them" onClick={finish} />
            </HStack>
          </VStack>
        )}

        {step === "disable" && (
          <form className={field} onSubmit={e => { e.preventDefault(); void disable(); }}>
            <TextInput type="password" size="lg" width="100%" label="Your password" autoComplete="current-password" isRequired value={password} onChange={setPassword} />
            <TextInput size="lg" width="100%" label="Code from your app, or a recovery code" autoComplete="one-time-code" isRequired value={code} onChange={setCode} />
            <HStack gap={2} wrap="wrap"><Button type="submit" variant="destructive" size="lg" label={busy ? "Turning off…" : "Turn off two-step verification"} isLoading={busy} isDisabled={!password || !code.trim()} />{cancel}</HStack>
          </form>
        )}
      </VStack>
    </Card>
  );
}
