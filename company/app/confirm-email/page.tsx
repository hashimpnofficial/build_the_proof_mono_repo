"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { VStack } from "@astryxdesign/core/VStack";
import { FormSkeleton } from "@/components/common/skeleton";
import { BRAND_NAME, BrandIcon } from "@/components/auth/auth-brand";
import { AuthHeader, AuthLayout } from "@/components/auth/auth-layout";
import { ThemeRoot } from "@/components/layout/theme-root";
import { apiClient } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";

function Confirm() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "done" | "failed">(token ? "working" : "failed");
  const [error, setError] = useState(token ? "" : "This confirmation link is incomplete.");
  useEffect(() => {
    if (!token) return;
    apiClient("/auth/confirm-email-change", { method: "POST", body: JSON.stringify({ token }) })
      .then(() => setState("done"))
      .catch(e => { setState("failed"); setError(e instanceof Error ? e.message : "Could not confirm this email."); });
  }, [token]);
  return (
    <AuthLayout>
      <VStack className="gap-(--auth-gap)">
        <AuthHeader icon={<BrandIcon size={26} />} name={BRAND_NAME} homeHref={publicAppHref("/")}
          title={state === "done" ? "Email confirmed" : state === "failed" ? "Could not confirm your email" : "Confirming your email…"}
          text={state === "failed" ? "Open the newest link we sent you, or ask for a new one in Settings." : undefined} />
        {state === "working" && <FormSkeleton fields={1} />}
        {state === "done" && <Banner role="status" status="success" title="Your sign-in email has been updated." description="Use it the next time you sign in." />}
        {state === "failed" && <Banner role="alert" status="error" title={error} />}
        {state !== "working" && <Button variant="primary" size="lg" label="Go to sign in" href="/login" className="auth-primary h-(--auth-control) w-full rounded-full" />}
      </VStack>
    </AuthLayout>
  );
}

export default function Page() {
  return <ThemeRoot><Suspense fallback={<AuthLayout><FormSkeleton fields={1} /></AuthLayout>}><Confirm /></Suspense></ThemeRoot>;
}
