"use client";
import { useState } from "react";
import { LogIn } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AudienceTabs, AuthFrame, AuthLegal, AuthOr, type Audience } from "@/components/auth/auth-frame";
import { AUTH_SIDES } from "@/components/auth/auth-sides";
import { JoinField, JoinPassword } from "@/components/auth/auth-ui";
import { GoogleSignIn } from "@/components/auth/google-signin";
import { signIn } from "@/lib/api/auth-client";
import { ApiError } from "@/lib/api/client";
import { roleAppHref } from "@/lib/role-apps";

/** Public sign-in: the sign-up frame with a sign-in form. The session cookie is shared with both workspaces. */
export function SignIn({ start }: { start: Audience }) {
  const [audience, setAudience] = useState<Audience>(start);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hiring = audience === "company", app = hiring ? "company" : "user";

  // The account decides which workspace opens, so choosing the wrong tab does no harm.
  function openWorkspace(role: string) {
    window.location.assign(roleAppHref(role === "COMPANY_USER" ? "company" : role === "BUILDER" ? "user" : app, "/dashboard"));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      openWorkspace((await signIn({ email, password, ...(needsCode && otp.trim() ? { otp: otp.trim() } : {}) })).user.role);
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
      if (code === "TWO_FACTOR_REQUIRED") setNeedsCode(true);
      else if (code === "TWO_FACTOR_INVALID") setError("That verification code is not correct. Try again, or use a recovery code.");
      else setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="public-auth">
      <AuthFrame {...AUTH_SIDES[audience]} back={{ href: "/", label: "Back to Build The Proof" }}>
        <VStack className="join-fields gap-4">
          <div><h1 className="auth-frame-title">Sign in to your account</h1><p className="auth-frame-text">{hiring ? "Review real work, then hire skilled builders." : "Access your projects, submissions, and portfolio."}</p></div>
          <AudienceTabs active={audience} onChange={setAudience} />
          {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <><div className="auth-google"><GoogleSignIn app={audience} onSuccess={result => openWorkspace(result.user.role)} /></div><AuthOr /></>}
          {error && <Banner role="alert" status="error" title={error} />}
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <JoinField id="email" testId="login-email" type="email" label={hiring ? "Work email" : "Email address"} placeholder={hiring ? "you@company.com" : "you@example.com"} required autoComplete="username" value={email} onChange={setEmail} />
            <JoinPassword id="password" testId="login-password" label="Password" placeholder="••••••••" required autoComplete="current-password" value={password} onChange={setPassword} end={<Link href={new URL("/forgot-password", roleAppHref(app)).href} weight="medium">Forgot password?</Link>} />
            {needsCode && <JoinField id="otp" testId="login-otp" label="Verification code" placeholder="6-digit code or a recovery code" required inputMode="numeric" autoComplete="one-time-code" autoFocus value={otp} onChange={setOtp} hint="Open your authenticator app and enter the current code, or use one of your saved recovery codes." />}
            <Button type="submit" data-testid="login-submit" variant="primary" size="lg" label={busy ? "Signing in…" : "Sign in"} icon={<LogIn size={20} />} isLoading={busy} className="auth-primary h-(--auth-control) w-full rounded-full" />
          </form>
          <Text as="p" color="secondary" justify="center">{hiring ? "Need a company account?" : "Don't have an account?"} <Link href={hiring ? "/signup?role=COMPANY_USER" : "/signup"} weight="semibold">Sign up</Link></Text>
          <AuthLegal verb="signing in" termsHref="/terms" privacyHref="/privacy" />
        </VStack>
      </AuthFrame>
    </div>
  );
}
