"use client";
import { FormSkeleton } from "@/components/common/skeleton";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { useAuthProfile } from "@/lib/data";
import { resolveLoginNext } from "@/lib/login-next";

export default function LoginPage() {
  const router = useRouter();
  const { profile, loading } = useAuthProfile();

  useEffect(() => {
    if (!loading && profile) {
      // Same validator as the sign-in form: a path on this app, or an address on the public site
      // (company career pages send people here with an absolute return URL).
      const destination = resolveLoginNext("/user/dashboard");
      if (/^https?:\/\//.test(destination)) window.location.assign(destination);
      else router.replace(destination);
    }
  }, [loading, profile, router]);

  // Once a session is found the redirect above is under way: show a placeholder, not the sign-in form.
  if (profile) return <main id="main-content" style={{ maxWidth: 440, margin: "80px auto", padding: "0 16px" }}><FormSkeleton fields={2} label="Signing you in" /></main>;
  return <LoginForm />;
}
