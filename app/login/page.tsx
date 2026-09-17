"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { useAuthProfile } from "@/lib/data";

export default function LoginPage() {
  const router = useRouter();
  const { profile, loading } = useAuthProfile();

  useEffect(() => {
    if (!loading && profile) {
      router.replace("/company/dashboard");
    }
  }, [loading, profile, router]);

  return <LoginForm />;
}
