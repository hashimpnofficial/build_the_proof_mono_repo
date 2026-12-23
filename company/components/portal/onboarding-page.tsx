/* eslint-disable @next/next/no-img-element -- the chosen logo is a local preview. */
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Building2, Trophy } from "@/lib/icons";
import { createCompany, createOffice, updateCareerPage, uploadCompanyLogo } from "@/lib/data";
import { apiClient } from "@/lib/api/client";
import { formatEnumLabel } from "@/lib/utils";
import { COUNTRIES } from "@/lib/office";
import { InputField, Feedback } from "./ui";
import { matClass, StageBar } from "./work";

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
  const [industry, setIndustry] = useState("TECHNOLOGY");
  const [sizeBand, setSizeBand] = useState("SIZE_11_50");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [tagline, setTagline] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState("");
  useEffect(() => {
    if (!logo) return setLogoUrl("");
    const url = URL.createObjectURL(logo); setLogoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);
  const [hqAddress, setHqAddress] = useState("");
  const [hqCity, setHqCity] = useState("");
  const [hqCountry, setHqCountry] = useState("IN");
  const [notes, setNotes] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(null);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setError("Please enter your company name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const company = await createCompany({
        displayName: displayName.trim(),
        legalName: displayName.trim(), // The server keeps a legal name; people are only asked for one name.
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

  const steps = <StageBar label="Setup progress" steps={["Your company", "Start hiring"].map((label, i) => ({ label, state: step > i + 1 ? "done" : step === i + 1 ? "current" : "todo" }))} />;
  if (step === 2) return (
    <div className="wf-page wf-setup">
      {steps}
      <div className="wf-page wf-full">
        <header><h1 className="wf-title">{displayName} is ready</h1><p className="wf-by">Choose how you want to start finding people. You can do both later.</p></header>
        {notes.length > 0 && <p role="status" className="wf-inset">We could not save {notes.join(" and ")}. You can add {notes.length > 1 ? "them" : "it"} later in Company Profile.</p>}
        <div className="wf-choices">
          <button type="button" className="wf-choice" onClick={() => handleNavigate("/company/opportunities/new")}><span className={matClass(0)} aria-hidden="true"><Briefcase size={64} weight="duotone" /></span><strong>Post a job</strong><span>Candidates apply with real work, and you review it in one place.</span></button>
          <button type="button" className="wf-choice" onClick={() => handleNavigate("/company/challenges/new")}><span className={matClass(1)} aria-hidden="true"><Trophy size={64} weight="duotone" /></span><strong>Create a challenge</strong><span>Set a task, compare what people make, and hire the best.</span></button>
        </div>
        <div><button type="button" className="btn btn-secondary" onClick={() => handleNavigate("/company/dashboard")}>Go to dashboard</button></div>
      </div>
    </div>
  );
  return (
    <div className="wf-page wf-setup">
      {steps}
      <form className="wf-page" onSubmit={handleCreateOrg}>
        <header><h1 className="wf-title">Set up your company</h1><p className="wf-by">This is what builders see before they send you their work.</p></header>
        <Feedback error message={error} />
        <div className="wf-group">
          <InputField label="Company name" value={displayName} onChange={setDisplayName} placeholder="e.g. Acme Corp" required maxLength={120} />
          <div className="field">
            <span className="field-label">Company logo (optional)</span>
            <input type="file" aria-label="Company logo" accept="image/png,image/jpeg,image/webp" onChange={e => setLogo(e.target.files?.[0] ?? null)} />
            <small>PNG, JPG or WebP, up to 2 MB, at least 128 × 128 px.</small>
          </div>
          <InputField label="Tagline (optional)" value={tagline} onChange={setTagline} maxLength={160} placeholder="What makes your company different?" />
          <InputField label="What does your company do?" value={description} onChange={setDescription} multiline maxLength={500} placeholder="What you make, who it is for, and how your team works." />
        </div>
        <div className="wf-group">
          <h2>Details</h2>
          <div className="wf-halves">
            <InputField label="Industry" value={industry} onChange={setIndustry} options={INDUSTRIES.map(i => [i, formatEnumLabel(i)])} />
            <InputField label="Company size" value={sizeBand} onChange={setSizeBand} options={SIZES} />
          </div>
          <InputField label="Company website" value={website} onChange={setWebsite} type="url" placeholder="https://example.com" />
        </div>
        <div className="wf-group" role="group" aria-labelledby="setup-office">
          <h2 id="setup-office">Main office (optional)</h2>
          <InputField label="Street address" value={hqAddress} onChange={setHqAddress} maxLength={200} placeholder="Building and street" />
          <div className="wf-halves">
            <InputField label="City" value={hqCity} onChange={setHqCity} maxLength={120} />
            <InputField label="Country" value={hqCountry} onChange={setHqCountry} options={COUNTRIES} />
          </div>
          {Boolean(hqAddress.trim()) !== Boolean(hqCity.trim()) && <p role="status" className="subtle">Add both the street address and the city to save your office.</p>}
        </div>
        <div><button type="submit" className="btn" disabled={busy || !displayName.trim()}>{busy ? "Creating your company…" : "Create company"}</button></div>
      </form>
      <aside className="wf-preview" aria-label="Preview">
        <div className="wf-preview-top" />
        <div className="wf-preview-body">
          <span className="wf-logo" aria-hidden="true">{logoUrl ? <img src={logoUrl} alt="" /> : displayName.trim().slice(0, 1) || <Building2 size={36} />}</span>
          <h2>{displayName.trim() || "Your company"}</h2>
          <p>{tagline.trim() || "Your tagline appears here."}</p>
          <p className="subtle">{[formatEnumLabel(industry), hqCity.trim()].filter(Boolean).join(", ")}</p>
        </div>
      </aside>
    </div>
  );
}
