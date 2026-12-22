/* eslint-disable @next/next/no-img-element -- the company logo is a signed API URL. */
"use client";
import { FormSkeleton } from "@/components/common/skeleton";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { BRAND_NAME, BrandIcon } from "@/components/auth/auth-brand";
import { AuthHeader, AuthLayout } from "@/components/auth/auth-layout";
import { ThemeRoot } from "@/components/layout/theme-root";
import { apiClient, logout } from "@/lib/api/client";
import { useAuthProfile } from "@/lib/data";
import { publicAppHref } from "@/lib/role-apps";

// Invitation emails link here (backend/src/lib/email/outbox.ts builds COMPANY_APP_URL/invite?token=...).
// The preview endpoint is public, so the invitee can see what they are joining before signing in.
interface InvitePreview {
  company: { displayName: string; slug: string; logoUrl: string | null };
  role: string;
  email: string;
  expiresAt: string;
  requiresRegistration: boolean;
}

const ROLE_LABEL: Record<string, string> = { OWNER: "Owner", ADMIN: "Admin", RECRUITER: "Recruiter", VIEWER: "Viewer" };

function Invite() {
  const token = useSearchParams().get("token");
  const { profile, loading: authLoading } = useAuthProfile();
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState(token ? "" : "This invitation link is incomplete.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiClient("/invites/" + encodeURIComponent(token))
      .then(response => { if (!cancelled) setPreview(response.data as InvitePreview); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "This invitation could not be loaded."); });
    return () => { cancelled = true; };
  }, [token]);

  const here = "/invite?token=" + encodeURIComponent(token ?? "");
  const signIn = "/login?next=" + encodeURIComponent(here);
  const signUp = publicAppHref("/signup?role=COMPANY_USER&next=" + encodeURIComponent(here));

  async function accept() {
    setBusy(true);
    setError("");
    try {
      await apiClient("/invites/accept", { method: "POST", body: JSON.stringify({ token }) });
      // A full load so the workspace picks up the new membership.
      window.location.assign("/company/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The invitation could not be accepted.");
      setBusy(false);
    }
  }

  async function switchAccount() {
    setBusy(true);
    try { await logout(); } catch { /* The session is gone either way. */ }
    window.location.assign(signIn);
  }

  const go = "auth-primary h-(--auth-control) w-full rounded-full", other = "h-(--auth-control) w-full rounded-full";
  const shell = (title: string, text: string | undefined, children: React.ReactNode) => (
    <AuthLayout><VStack className="gap-(--auth-gap)"><AuthHeader icon={<BrandIcon size={26} />} name={BRAND_NAME} homeHref={publicAppHref("/")} title={title} text={text} />{children}</VStack></AuthLayout>
  );
  const problem = error && <Banner role="alert" status="error" title={error} />;

  if (error && !preview) return shell("This invitation can’t be used", "Ask the person who invited you to send a new invitation.", <>{problem}<Button variant="primary" size="lg" label="Go to sign in" href="/login" className={go} /></>);
  if (!preview) return shell("Opening your invitation…", undefined, <FormSkeleton fields={2} label="Loading your invitation" />);

  const { company } = preview, mismatch = Boolean(profile) && (profile!.email ?? "").toLowerCase() !== preview.email.toLowerCase();
  return shell(`Join ${company.displayName}`, `You have been invited as ${ROLE_LABEL[preview.role] ?? preview.role}.`, <>
    <HStack gap={4} align="center" className="rounded-2xl bg-muted p-4">
      <HStack aria-hidden="true" align="center" justify="center" className="size-14 shrink-0 overflow-hidden rounded-xl bg-surface text-accent">{company.logoUrl ? <img src={company.logoUrl} alt="" className="size-full object-contain" /> : <BrandIcon size={26} />}</HStack>
      <VStack className="min-w-0"><Text weight="semibold" className="[overflow-wrap:anywhere]">{company.displayName}</Text><Text size="sm" color="secondary" className="[overflow-wrap:anywhere]">Sent to {preview.email}</Text></VStack>
    </HStack>
    {problem}
    {authLoading && <FormSkeleton fields={1} label="Checking your session" />}
    {!authLoading && !profile && <VStack gap={3}>
      <Button variant="primary" size="lg" label="Sign in to accept" href={signIn} className={go} />
      {preview.requiresRegistration && <Button size="lg" label="Create an account" href={signUp} className={other} />}
    </VStack>}
    {!authLoading && profile && mismatch && <>
      <Banner role="alert" status="warning" title={`You are signed in as ${profile.email}, but this invitation is for ${preview.email}.`} />
      <Button variant="primary" size="lg" label="Sign in with a different account" isLoading={busy} onClick={() => void switchAccount()} className={go} />
    </>}
    {!authLoading && profile && !mismatch && <Button variant="primary" size="lg" label={busy ? "Joining…" : "Accept invitation"} isLoading={busy} onClick={() => void accept()} className={go} />}
  </>);
}

export default function Page() {
  return <ThemeRoot><Suspense fallback={<AuthLayout><FormSkeleton fields={2} /></AuthLayout>}><Invite /></Suspense></ThemeRoot>;
}
