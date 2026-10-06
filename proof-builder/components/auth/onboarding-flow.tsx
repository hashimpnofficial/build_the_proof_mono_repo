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
        <h1 style={{ fontSize: 24 }}>Welcome to Proof Builder</h1>
        <p className="subtle">Let&apos;s set up your profile.</p>
        
        <div style={{ marginTop: 20 }}>
          {step === 1 && (
            <div>
              <h3>Step 1: Your Info</h3>
              <p>Tell us a bit about your experience.</p>
              {/* Add real form fields here */}
            </div>
          )}
          {step === 2 && (
            <div>
              <h3>Step 2: Profile Picture</h3>
              <p>Upload a nice picture for your profile.</p>
            </div>
          )}
          {step >= 3 && (
            <div>
              <h3>Step 3: All Done!</h3>
              <p>You are ready to start building proofs.</p>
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
