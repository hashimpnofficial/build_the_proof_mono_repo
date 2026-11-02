"use client";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";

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

  return (
    <section className="card card-pad settings-card" aria-labelledby="two-factor-heading">
      <h2 id="two-factor-heading" style={{ marginTop: 0 }}>Two-step verification</h2>
      {!hasPassword ? (
        <p className="subtle">You sign in with Google, so your Google account protects this one. Turn on two-step verification there.</p>
      ) : (
        <>
          <p className="subtle">{enabled ? "On. Signing in needs a code from your authenticator app." : "Off. Add a second step so a stolen password is not enough to get in."}</p>
          {error && <p role="alert" style={{ color: "#b91c1c", margin: "8px 0" }}>{error}</p>}

          {step === "idle" && (enabled
            ? <button type="button" className="btn btn-secondary" onClick={() => { setStep("disable"); setError(""); }}>Turn off</button>
            : <button type="button" className="btn" onClick={() => { setStep("password"); setError(""); }}>Turn on</button>)}

          {step === "password" && (
            <form className="form-stack" style={{ maxWidth: 420 }} onSubmit={e => { e.preventDefault(); void start(); }}>
              <label className="field"><span>Confirm your password to begin</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
              <span style={{ display: "flex", gap: 8 }}><button className="btn" disabled={busy || !password}>{busy ? "Checking…" : "Continue"}</button><button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button></span>
            </form>
          )}

          {step === "verify" && (
            <form className="form-stack" style={{ maxWidth: 460 }} onSubmit={e => { e.preventDefault(); void enable(); }}>
              <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8 }}>
                <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
                <li>Add a new account and enter this key: <strong style={{ fontFamily: "monospace", letterSpacing: "0.05em", wordBreak: "break-all" }} data-testid="two-factor-secret">{grouped(secret)}</strong>. On a phone you can also <a href={otpauth}>open it in your authenticator app</a>.</li>
                <li>Enter the 6-digit code the app shows.</li>
              </ol>
              <label className="field"><span>6-digit code</span><input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={code} onChange={e => setCode(e.target.value)} /></label>
              <span style={{ display: "flex", gap: 8 }}><button className="btn" disabled={busy || code.replace(/\s/g, "").length < 6}>{busy ? "Checking…" : "Turn on"}</button><button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button></span>
            </form>
          )}

          {step === "codes" && (
            <div className="form-stack" style={{ maxWidth: 460 }}>
              <p><strong>Two-step verification is on.</strong> Save these recovery codes somewhere safe. Each works once if you lose your phone, and they will not be shown again.</p>
              <ul style={{ listStyle: "none", margin: 0, padding: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontFamily: "monospace", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10 }} data-testid="recovery-codes">
                {recovery.map(c => <li key={c}>{c}</li>)}
              </ul>
              <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary" onClick={() => void copyCodes()}>{copied ? "Copied" : "Copy codes"}</button>
                <button type="button" className="btn btn-secondary" onClick={downloadCodes}>Download</button>
                <button type="button" className="btn" onClick={finish}>I have saved them</button>
              </span>
            </div>
          )}

          {step === "disable" && (
            <form className="form-stack" style={{ maxWidth: 420 }} onSubmit={e => { e.preventDefault(); void disable(); }}>
              <label className="field"><span>Your password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
              <label className="field"><span>Code from your app, or a recovery code</span><input className="input" autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value)} /></label>
              <span style={{ display: "flex", gap: 8 }}><button className="btn btn-danger" disabled={busy || !password || !code.trim()}>{busy ? "Turning off…" : "Turn off two-step verification"}</button><button type="button" className="btn btn-secondary" onClick={reset}>Cancel</button></span>
            </form>
          )}
        </>
      )}
    </section>
  );
}
