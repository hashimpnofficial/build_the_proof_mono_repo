"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password-rule";
import { publicAppHref } from "@/lib/role-apps";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { ArrowLeft, BRAND_NAME, BrandIcon } from "./auth-brand";
import { AuthField, AuthHeader, AuthLayout, AuthPassword } from "./auth-layout";
export function PasswordRecovery({ reset=false }: { reset?: boolean }) {
  const [token,setToken]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState("");
  const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [done,setDone]=useState(false);
  useEffect(()=>{setToken(new URLSearchParams(window.location.search).get("token") ?? "");},[]);
  async function submit(e:React.FormEvent) {e.preventDefault();setError("");if(reset && password!==confirm){setError("Passwords must match.");return;}if(reset){const problem=passwordProblem(password);if(problem){setError(problem);return;}}setBusy(true);try{await apiClient(reset?"/auth/reset-password":"/auth/request-password-reset",{method:"POST",body:JSON.stringify(reset?{token,newPassword:password}:{email})});setDone(true);}catch(e){setError(e instanceof Error?e.message:"Request failed. Please try again.");}finally{setBusy(false);}}
  return (
    <AuthLayout>
      <VStack className="gap-(--auth-gap)">
        <AuthHeader icon={<BrandIcon size={26} />} name={BRAND_NAME} homeHref={publicAppHref("/")} title={reset ? "Reset password" : "Forgot password?"}
          text={done ? undefined : reset ? "Choose a new password for your account." : "Enter your email and we will send you a link to set a new password."} />
        {done ? (
          <Banner role="status" status="success" title={reset ? "Your password has been updated." : "If an account exists for that email, a reset link will be sent."} />
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-(--auth-gap)">
            {reset ? <>
              <VStack className="gap-1.5">
                <AuthPassword id="new-password" label="New password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} toggleName="new password" />
                <Text as="p" size="sm" color="secondary">{PASSWORD_HINT}</Text>
              </VStack>
              <AuthPassword id="confirm-password" label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm} toggleName="confirm password" />
              {!token && <Banner role="alert" status="warning" title="Open the reset link from your email." />}
            </> : <AuthField id="email" type="email" label="Email address" placeholder="you@example.com" autoComplete="email" value={email} onChange={setEmail} />}
            {error && <Banner role="alert" status="error" title={error} />}
            <Button type="submit" variant="primary" size="lg" label={busy ? "Please wait..." : reset ? "Update password" : "Send reset link"} isLoading={busy} isDisabled={reset && !token} className="auth-primary h-(--auth-control) w-full rounded-full" />
          </form>
        )}
        <Divider />
        <HStack justify="center"><Link href="/login" weight="semibold"><HStack as="span" gap={1.5} align="center"><ArrowLeft size={16} aria-hidden="true" />Back to sign in</HStack></Link></HStack>
      </VStack>
    </AuthLayout>
  );
}
