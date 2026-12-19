"use client";
import { useState } from "react";
import { Bookmark, Briefcase, FileText, LogIn } from "@/lib/icons";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AudienceTabs, AuthFrame, AuthLegal, AuthOr, type FrameCard } from "./auth-frame";
import { AuthField, AuthPassword } from "./auth-layout";
import { GoogleSignIn } from "./google-signin";
import { ApiError, apiClient, setAccessToken } from "@/lib/api/client";
import { publicAppHref, roleAppHref } from "@/lib/role-apps";

/* What the floating cards say: things the workspace does, no companies, people or results. */
const CARDS: FrameCard[] = [
  { icon: <FileText size={19} />, title: "Review real work", tone: "blue" },
  { icon: <Briefcase size={19} />, title: "Post a job", tone: "amber" },
  { icon: <Bookmark size={19} />, title: "Shortlist talent", tone: "violet" },
];

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState("");
  const [needsCode, setNeedsCode] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await apiClient("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, ...(needsCode && otp.trim() ? { otp: otp.trim() } : {}) }),
      });
      setAccessToken(res.data.accessToken);
      // Force a reload so useAuthProfile re-runs and picks up the token
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/company/dashboard";
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      if (code === "TWO_FACTOR_REQUIRED") { setNeedsCode(true); setError(""); }
      else if (code === "TWO_FACTOR_INVALID") setError("That verification code is not correct. Try again, or use a recovery code.");
      else setError(err instanceof Error ? err.message : "Sign-in failed. Please verify your credentials.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame photo="/images/auth-company.webp" line="Hire through" accent="real proof." cards={CARDS} back={{ href: publicAppHref("/"), label: "Back to Build The Proof" }}>
      <VStack className="auth-fields gap-(--auth-gap)">
        <div><h1 className="auth-frame-title">Sign in to Company Portal</h1><p className="auth-frame-text">Review real work, then hire skilled builders.</p></div>
        <AudienceTabs active="company" hrefs={{ builder: roleAppHref("user", "/dashboard"), company: roleAppHref("company", "/dashboard") }} />
        {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <><div className="auth-google"><GoogleSignIn app="company" /></div><AuthOr /></>}
        {error && <Banner role="alert" status="error" title={error} />}
        <form onSubmit={handleSubmit} className="flex flex-col gap-(--auth-gap)">
          <AuthField id="email" testId="login-email" type="email" label="Work email" placeholder="you@company.com" autoComplete="username" value={email} onChange={setEmail} />
          <AuthPassword id="password" testId="login-password" label="Password" placeholder="••••••••" autoComplete="current-password" value={password} onChange={setPassword} end={<Link href="/forgot-password" weight="medium">Forgot password?</Link>} />
          {needsCode && (
            <AuthField id="otp" testId="login-otp" label="Verification code" description="Open your authenticator app and enter the current code, or use one of your saved recovery codes." placeholder="6-digit code or a recovery code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={otp} onChange={setOtp} />
          )}
          <Button type="submit" data-testid="login-submit" variant="primary" size="lg" label={busy ? "Signing in…" : "Sign in to Company Portal"} icon={<LogIn size={20} />} isLoading={busy} className="auth-primary h-(--auth-control) w-full rounded-full" />
        </form>
        <Text as="p" color="secondary" justify="center">Need a company account? <Link href={publicAppHref("/signup?role=COMPANY_USER")} weight="semibold">Sign up</Link></Text>
        <AuthLegal verb="signing in" termsHref={publicAppHref("/terms")} privacyHref={publicAppHref("/privacy")} />
      </VStack>
    </AuthFrame>
  );
}
