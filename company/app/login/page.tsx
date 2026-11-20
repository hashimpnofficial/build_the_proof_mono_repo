"use client";
import { FormSkeleton } from "@/components/common/skeleton";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { useAuthProfile } from "@/lib/data";

export default function LoginPage() {
  const router = useRouter();
  const { profile, loading } = useAuthProfile();

  useEffect(() => {
    if (!loading && profile) {
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/company/dashboard");
    }
  }, [loading, profile, router]);

  // Once a session is found the redirect above is under way: show a placeholder, not the sign-in form.
  if (profile) return <main id="main-content" style={{ maxWidth: 440, margin: "80px auto", padding: "0 16px" }}><FormSkeleton fields={2} label="Signing you in" /></main>;
  return <LoginForm />;
}
