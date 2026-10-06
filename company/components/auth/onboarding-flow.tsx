"use client";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import { User } from "@/types";

export function OnboardingFlow({ profile }: { profile: User }) {
  const [step, setStep] = useState(profile.onboardingStep || 1);
  const [busy, setBusy] = useState(false);

  async function handleComplete() {
    setBusy(true);
    try {
      await apiClient('/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({ step: step + 1, isComplete: true })
      });
      window.location.reload();
    } catch (err) {
      console.error(err);
      setBusy(false);
    }
  }

  async function handleNext() {
    setBusy(true);
    try {
      await apiClient('/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({ step: step + 1, isComplete: false })
      });
      setStep(s => s + 1);
    } catch (err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="container page-section" style={{ maxWidth: 500, margin: '40px auto' }}>
      <div className="card card-pad">
        <h1 style={{ fontSize: 24 }}>Company Setup</h1>
        <p className="subtle">Tell us about your company to get started.</p>
        
        <div style={{ marginTop: 20 }}>
          {step === 1 && (
            <div>
              <h3>Step 1: Company Profile</h3>
              <p>Basic information about your company.</p>
            </div>
          )}
          {step === 2 && (
            <div>
              <h3>Step 2: Team Members</h3>
              <p>Invite your hiring team.</p>
            </div>
          )}
          {step >= 3 && (
            <div>
              <h3>Step 3: All Done!</h3>
              <p>Your workspace is ready.</p>
            </div>
          )}
        </div>

        <div className="actions" style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          {step < 3 ? (
            <button className="btn btn-primary" onClick={handleNext} disabled={busy}>
              {busy ? "Saving..." : "Next"}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={handleComplete} disabled={busy}>
              {busy ? "Finishing..." : "Complete Setup"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
