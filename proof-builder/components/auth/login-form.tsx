"use client";
import { useState } from "react";
import { ArrowRight, FileCheck2, LogIn } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AuthAside, AuthField, AuthHeader, AuthLayout, AuthPassword } from "./auth-layout";
import { BuilderPreview } from "./auth-preview";
import { GoogleSignIn } from "./google-signin";
import { ApiError, apiClient, setAccessToken } from "@/lib/api/client";
import { publicAppHref, roleAppHref } from "@/lib/role-apps";
import { resolveLoginNext } from "@/lib/login-next";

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
      window.location.href = resolveLoginNext("/user/dashboard");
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
    <AuthLayout aside={<AuthAside icon={<FileCheck2 size={30} />} name="Proof Builder Workspace" line1="Turn your work" before="into" accent="verified" after="proof." text="Access your projects, submissions, and portfolio." preview={<BuilderPreview />} />}>
      <VStack className="gap-(--auth-gap)">
        <AuthHeader icon={<FileCheck2 size={26} />} name="Proof Builder Workspace" homeHref={publicAppHref("/")} title="Sign in to your account" text="Access your projects, submissions, and portfolio." />
        {error && <Banner role="alert" status="error" title={error} />}
        <form onSubmit={handleSubmit} className="flex flex-col gap-(--auth-gap)">
          <AuthField id="email" testId="login-email" type="email" label="Email address" placeholder="you@example.com" autoComplete="username" value={email} onChange={setEmail} />
          <AuthPassword id="password" testId="login-password" label="Password" placeholder="••••••••" autoComplete="current-password" value={password} onChange={setPassword} end={<Link href="/forgot-password" weight="medium">Forgot password?</Link>} />
          {needsCode && (
            <AuthField id="otp" testId="login-otp" label="Verification code" description="Open your authenticator app and enter the current code, or use one of your saved recovery codes." placeholder="6-digit code or a recovery code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={otp} onChange={setOtp} />
          )}
          <VStack className="gap-3 pt-1">
            <Button type="submit" data-testid="login-submit" variant="primary" size="lg" label={busy ? "Signing in…" : "Sign in"} icon={<LogIn size={20} />} isLoading={busy} className="auth-primary h-(--auth-control) w-full rounded-full" />
            <GoogleSignIn app="builder" />
          </VStack>
        </form>
        <Divider />
        <VStack align="center" className="gap-3">
          <Text as="p" color="secondary">Don&apos;t have an account? <Link href={publicAppHref("/signup")} weight="semibold">Sign up</Link></Text>
          <Button href={roleAppHref("company", "/dashboard")} variant="secondary" size="lg" label="Looking for Company Portal? Switch here" className="h-11 w-full bg-muted">
            <HStack as="span" gap={2} align="center" className="text-sm">Looking for Company Portal? Switch here <ArrowRight size={15} aria-hidden="true" /></HStack>
          </Button>
        </VStack>
      </VStack>
    </AuthLayout>
  );
}
