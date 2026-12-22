"use client";
import { useState } from "react";
import { ShieldCheck } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";
import { SettingsCard } from "./settings-card";
import { Feedback } from "./ui";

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

  const cancel = <button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button>;
  const isOn = enabled || step === "codes";
  return (
    <SettingsCard icon={ShieldCheck} tone="security" id="two-factor-heading" title="Two-step verification" badge={hasPassword ? { text: isOn ? "On" : "Off", good: isOn } : undefined}
      description={!hasPassword ? "You sign in with Google, so your Google account protects this one. Turn on two-step verification there." : enabled ? "Signing in needs a code from your authenticator app." : "Add a second step so a stolen password is not enough to get in."}
      action={hasPassword && step === "idle" && <button type="button" className={enabled ? "btn btn-secondary" : "btn"} onClick={() => { setStep(enabled ? "disable" : "password"); setError(""); }}>{enabled ? "Turn off" : "Turn on"}</button>}>
      {(step !== "idle" || error) && <div className="form-stack wf-narrow">
        <Feedback error message={error} />
        {step === "password" && <form className="form-stack" onSubmit={e => { e.preventDefault(); void start(); }}>
          <label className="field"><span>Confirm your password to begin</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <div className="actions"><button className="btn" disabled={busy || !password}>{busy ? "Checking…" : "Continue"}</button>{cancel}</div>
        </form>}
        {step === "verify" && <form className="form-stack" onSubmit={e => { e.preventDefault(); void enable(); }}>
          <ol className="wf-list">
            <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
            <li>Add a new account and enter this key: <strong className="wf-key" data-testid="two-factor-secret">{grouped(secret)}</strong>. On a phone you can also <a className="text-link" href={otpauth}>open it in your authenticator app</a>.</li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <label className="field"><span>6-digit code</span><input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={e => setCode(e.target.value)} /></label>
          <div className="actions"><button className="btn" disabled={busy || code.replace(/\s/g, "").length < 6}>{busy ? "Checking…" : "Turn on"}</button>{cancel}</div>
        </form>}
        {step === "codes" && <>
          <p><strong>Two-step verification is on.</strong> Save these recovery codes somewhere safe. Each works once if you lose your phone, and they will not be shown again.</p>
          <ul className="wf-codes" data-testid="recovery-codes">{recovery.map(c => <li key={c}>{c}</li>)}</ul>
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={() => void copyCodes()}>{copied ? "Copied" : "Copy codes"}</button>
            <button type="button" className="btn btn-secondary" onClick={downloadCodes}>Download</button>
            <button type="button" className="btn" onClick={finish}>I have saved them</button>
          </div>
        </>}
        {step === "disable" && <form className="form-stack" onSubmit={e => { e.preventDefault(); void disable(); }}>
          <label className="field"><span>Your password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label className="field"><span>Code from your app, or a recovery code</span><input className="input" autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value)} /></label>
          <div className="actions"><button className="btn btn-danger" disabled={busy || !password || !code.trim()}>{busy ? "Turning off…" : "Turn off two-step verification"}</button>{cancel}</div>
        </form>}
      </div>}
    </SettingsCard>
  );
}
