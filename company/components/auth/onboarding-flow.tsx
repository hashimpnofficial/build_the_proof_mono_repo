"use client";
import { CompanyOnboarding } from "@/components/portal/onboarding-page";

export function OnboardingFlow() {
  return <CompanyOnboarding onComplete={() => window.location.assign("/company/dashboard")} />;
}
