"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Zap } from "@/lib/icons";
import { createCompany, createOffice, updateCareerPage, uploadCompanyLogo } from "@/lib/data";
import { apiClient } from "@/lib/api/client";
import { formatEnumLabel } from "@/lib/utils";
import { InputField, Panel, Feedback } from "./ui";

interface CompanyOnboardingProps {
  onComplete?: (companyId: string, path?: string) => void;
}

const INDUSTRIES = [
  "TECHNOLOGY",
  "FINANCE",
  "HEALTHCARE",
  "EDUCATION",
  "RETAIL",
  "MANUFACTURING",
  "MEDIA",
  "CONSULTING",
  "NONPROFIT",
  "GOVERNMENT",
  "HOSPITALITY",
  "TRANSPORT",
  "ENERGY",
  "REAL_ESTATE",
  "OTHER",
];

const COUNTRIES: Array<[string, string]> = [
  ["IN", "India"], ["US", "United States"], ["GB", "United Kingdom"], ["AE", "United Arab Emirates"], ["SG", "Singapore"],
  ["CA", "Canada"], ["AU", "Australia"], ["DE", "Germany"], ["FR", "France"], ["NL", "Netherlands"],
  ["IE", "Ireland"], ["SA", "Saudi Arabia"], ["ZA", "South Africa"], ["NG", "Nigeria"], ["KE", "Kenya"],
];

const SIZES: Array<[string, string]> = [
  ["", "Choose company size"],
  ["SIZE_1_10", "1–10 employees"],
  ["SIZE_11_50", "11–50 employees"],
  ["SIZE_51_200", "51–200 employees"],
  ["SIZE_201_500", "201–500 employees"],
  ["SIZE_501_1000", "501–1,000 employees"],
  ["SIZE_1001_5000", "1,001–5,000 employees"],
  ["SIZE_5000_PLUS", "5,000+ employees"],
];

export function CompanyOnboarding({ onComplete }: CompanyOnboardingProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  // Form values
  const [displayName, setDisplayName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [industry, setIndustry] = useState("TECHNOLOGY");
  const [sizeBand, setSizeBand] = useState("SIZE_11_50");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [tagline, setTagline] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [hqAddress, setHqAddress] = useState("");
  const [hqCity, setHqCity] = useState("");
  const [hqCountry, setHqCountry] = useState("IN");
  const [notes, setNotes] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(null);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim() || !legalName.trim()) {
      setError("Please provide both display name and legal name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const company = await createCompany({
        displayName: displayName.trim(),
        legalName: legalName.trim(),
        industry: industry || undefined,
        sizeBand: sizeBand || undefined,
        website: website.trim() || undefined,
        description: description.trim() || undefined,
      });

      // The company exists now. Logo, tagline and headquarters are optional extras; a failure here
      // must not undo the company, so each one reports back instead of blocking.
      const skipped: string[] = [];
      if (logo) { try { await uploadCompanyLogo(company.id, logo); } catch { skipped.push("your logo"); } }
      if (tagline.trim()) { try { await updateCareerPage(company.id, { careerHeadline: tagline.trim() }); } catch { skipped.push("your tagline"); } }
      if (hqCity.trim() && hqAddress.trim()) {
        try { await createOffice(company.id, { label: "Headquarters", addressLine1: hqAddress.trim(), city: hqCity.trim(), country: hqCountry, isPrimary: true }); }
        catch { skipped.push("your headquarters"); }
      }
      setNotes(skipped);

      // Mark onboarding complete on backend user if available
      try {
        await apiClient("/auth/onboarding", {
          method: "POST",
          body: JSON.stringify({ isComplete: true, step: 2 }),
        });
      } catch {
        // The company exists, so go on, but say so: otherwise setup may be offered again next time.
        skipped.push("your setup progress");
      }

      setNotes(skipped);
      setCreatedCompanyId(company.id);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create company organization.");
    } finally {
      setBusy(false);
    }
  }

  function handleNavigate(path: string) {
    if (onComplete && createdCompanyId) {
      onComplete(createdCompanyId, path);
    } else {
      router.push(path);
      router.refresh();
      window.location.assign(path);
    }
  }

  return (
    <div className="page-stack" style={{ maxWidth: 760, margin: "40px auto", padding: "0 20px" }}>
      {/* Step Indicator */}
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 28 }}>
        {[
          { num: 1, label: "Organization Details" },
          { num: 2, label: "Primary Hiring Motion" },
        ].map(s => (
          <div key={s.num} style={{ display: "flex", alignItems: "center", gap: 10, opacity: step >= s.num ? 1 : 0.4 }}>
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                background: step > s.num ? "#059669" : step === s.num ? "var(--ink, #0f172a)" : "#e2e8f0",
                color: step >= s.num ? "#fff" : "#64748b",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 600,
                fontSize: "var(--text-body)",
              }}
            >
              {step > s.num ? "✓" : s.num}
            </span>
            <span style={{ fontWeight: 600, fontSize: "var(--text-body)" }}>{s.label}</span>
          </div>
        ))}
      </div>

      <Feedback error message={error} />

      {/* Step 1: Organization Details */}
      {step === 1 && (
        <form onSubmit={handleCreateOrg}>
          <Panel
            title="Create your company workspace"
            description="Set up your company profile to start hiring builders based on real proof of work."
          >
            <div className="form-stack">
              <div className="form-grid">
                <InputField
                  label="Display Name (Brand Name)"
                  value={displayName}
                  onChange={setDisplayName}
                  placeholder="e.g. Acme Corp"
                  required
                  maxLength={120}
                  hint="How your company is shown publicly across roles and challenges."
                />
                <InputField
                  label="Legal Entity Name"
                  value={legalName}
                  onChange={setLegalName}
                  placeholder="e.g. Acme Technologies Inc."
                  required
                  maxLength={200}
                  hint="Used for formal contracts and company records."
                />
              </div>

              <div className="form-grid">
                <InputField
                  label="Industry"
                  value={industry}
                  onChange={setIndustry}
                  options={INDUSTRIES.map(i => [i, formatEnumLabel(i)])}
                />
                <InputField
                  label="Company Size"
                  value={sizeBand}
                  onChange={setSizeBand}
                  options={SIZES}
                />
              </div>

              <InputField
                label="Company Website"
                value={website}
                onChange={setWebsite}
                type="url"
                placeholder="https://example.com"
                hint="Candidates review your website when applying to jobs or challenges."
              />

              <div className="form-grid">
                <InputField
                  label="Tagline (optional)"
                  value={tagline}
                  onChange={setTagline}
                  maxLength={160}
                  placeholder="What makes your company different?"
                />
                <div className="field">
                  <span className="field-label">Company logo (optional)</span>
                  <input
                    type="file"
                    aria-label="Company logo"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={e => setLogo(e.target.files?.[0] ?? null)}
                  />
                  <small className="tiny">PNG, JPG or WebP, up to 2 MB, at least 128 × 128 px.</small>
                </div>
              </div>

              <fieldset style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 16, display: "grid", gap: 14, margin: 0 }}>
                <legend style={{ fontWeight: 600, padding: "0 6px" }}>Headquarters (optional)</legend>
                <InputField label="Street address" value={hqAddress} onChange={setHqAddress} maxLength={200} placeholder="Building and street" />
                <div className="form-grid">
                  <InputField label="City" value={hqCity} onChange={setHqCity} maxLength={120} />
                  <InputField label="Country" value={hqCountry} onChange={setHqCountry} options={COUNTRIES} />
                </div>
                {(hqAddress.trim() ? !hqCity.trim() : hqCity.trim().length > 0) && <small role="status" className="tiny">Add both the street address and the city to save a headquarters.</small>}
              </fieldset>

              <InputField
                label="What does your company do?"
                value={description}
                onChange={setDescription}
                multiline
                maxLength={500}
                hint={`${description.length} / 500 characters`}
                placeholder="Tell candidates about your mission, product, tech stack, and what makes your team exceptional."
              />

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                <button type="submit" className="btn btn-primary" disabled={busy || !displayName.trim() || !legalName.trim()}>
                  {busy ? "Creating Workspace…" : "Save & Continue →"}
                </button>
              </div>
            </div>
          </Panel>
        </form>
      )}

      {/* Step 2: Next Actions */}
      {step === 2 && (
        <div className="card card-pad" style={{ textAlign: "center", padding: "40px 32px" }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: "#ecfdf5",
              color: "#059669",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 20,
            }}
          >
            <Zap size={32} />
          </div>

          <h1 style={{ margin: "0 0 10px" }}>Company Workspace Ready!</h1>
          <p className="subtle" style={{ maxWidth: 560, margin: "0 auto 32px", fontSize: "var(--text-body)" }}>
            Welcome to Build The Proof, <strong>{displayName}</strong>. How would you like to begin discovering and hiring talent?
          </p>
          {notes.length > 0 && (
            <p role="status" className="subtle" style={{ maxWidth: 560, margin: "-16px auto 24px", fontSize: "var(--text-card-desc)" }}>
              We could not save {notes.join(" and ")}. You can add {notes.length > 1 ? "them" : "it"} later in Company Profile.
            </p>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 20,
              maxWidth: 620,
              margin: "0 auto 32px",
              textAlign: "left",
            }}
          >
            <div
              onClick={() => handleNavigate("/company/opportunities/new")}
              style={{
                padding: "24px",
                border: "2px solid #e2e8f0",
                borderRadius: 14,
                background: "#f8fafc",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = "var(--ink, #0f172a)")}
              onMouseLeave={e => (e.currentTarget.style.borderColor = "#e2e8f0")}
            >
              <div style={{ width: 40, height: 40, borderRadius: 10, background: "#e0e7ff", color: "#3730a3", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                <Briefcase size={22} />
              </div>
              <h3 style={{ margin: "0 0 6px" }}>Post a Job</h3>
              <p style={{ margin: 0, fontSize: "var(--text-card-desc)", color: "#64748b" }}>
                Publish an open position, collect candidate applications with attached work evidence, and manage the hiring pipeline.
              </p>
              <div style={{ marginTop: 16, fontWeight: 600, fontSize: "var(--text-card-desc)", color: "var(--teal, #0d9488)" }}>
                Start job post →
              </div>
            </div>

            <div
              onClick={() => handleNavigate("/company/challenges/new")}
              style={{
                padding: "24px",
                border: "2px solid #e2e8f0",
                borderRadius: 14,
                background: "#f8fafc",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = "var(--ink, #0f172a)")}
              onMouseLeave={e => (e.currentTarget.style.borderColor = "#e2e8f0")}
            >
              <div style={{ width: 40, height: 40, borderRadius: 10, background: "#fef3c7", color: "#92400e", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
                <Zap size={22} />
              </div>
              <h3 style={{ margin: "0 0 6px" }}>Create a Challenge</h3>
              <p style={{ margin: 0, fontSize: "var(--text-card-desc)", color: "#64748b" }}>
                Run a hands-on hackathon or sprint. Evaluate submitted solutions and hire top finishers directly.
              </p>
              <div style={{ marginTop: 16, fontWeight: 600, fontSize: "var(--text-card-desc)", color: "var(--teal, #0d9488)" }}>
                Start challenge →
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleNavigate("/company/dashboard")}
            >
              Skip to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
