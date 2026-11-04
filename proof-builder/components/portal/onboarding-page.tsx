"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Code, DollarSign, Megaphone, Sparkles } from "lucide-react";
import { createBuilderProfile, setBuilderSkills, updateUserProfile, type AppData } from "@/lib/data";
import { ApiError, apiClient } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { buttonLikeProps } from "@/lib/keyboard";
import type { User } from "@/types";

interface BuilderOnboardingProps {
  profile: User | null;
  data: AppData;
  onComplete?: () => void;
}

const DOMAINS = [
  { id: "programming", label: "Programming & Tech", icon: Code, description: "Full-stack, frontend, backend, mobile, DevOps, and data engineering." },
  { id: "marketing", label: "Growth & Marketing", icon: Megaphone, description: "Performance media, SEO, content, brand strategy, and analytics." },
  { id: "finance", label: "Finance & Operations", icon: DollarSign, description: "Financial modeling, business ops, FP&A, and market research." },
];

export function BuilderOnboarding({ profile, data, onComplete }: BuilderOnboardingProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedDomain, setSelectedDomain] = useState<string>("programming");
  
  // Profile fields
  const [username, setUsername] = useState(
    profile?.username || profile?.email?.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_-]/g, "") || ""
  );
  const [headline, setHeadline] = useState(profile?.headline || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [location, setLocation] = useState(profile?.location || "");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleSkill(skill: string) {
    setSelectedSkills(prev => 
      prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]
    );
  }

  async function handleFinish(destination: "/user/proofs/new" | "/user/dashboard") {
    setBusy(true);
    setError("");
    try {
      const category = data.skillCategories.find(c => c.slug === selectedDomain);
      if (!category) {
        throw new Error("Skill categories are still loading. Please try again.");
      }
      const skillIds = data.skills
        .filter(skill => selectedSkills.some(name => name.toLowerCase() === skill.name.toLowerCase()))
        .map(skill => skill.id);

      // 1. Create or update builder profile
      await createBuilderProfile({
        username: username.trim().toLowerCase(),
        headline: headline.trim() || undefined,
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
        primarySkillCategoryId: category.id,
      }).catch(async (error: unknown) => {
        // Only "you already have a profile" means update it instead. Anything else (a taken
        // username, a validation error) must reach the person, not be hidden behind a second call.
        const code = error instanceof ApiError ? (error.body as { error?: { code?: string } } | undefined)?.error?.code : undefined;
        if (code !== "PROFILE_ALREADY_EXISTS") throw error;
        await updateUserProfile({
          username: username.trim().toLowerCase(),
          headline: headline.trim() || undefined,
          bio: bio.trim() || undefined,
          location: location.trim() || undefined,
          primarySkillCategoryId: category.id,
        });
      });
      await setBuilderSkills(skillIds);

      // 2. Mark onboarding completed via auth onboarding endpoint
      try {
        await apiClient("/auth/onboarding", {
          method: "POST",
          body: JSON.stringify({ isComplete: true, step: 3 }),
        });
      } catch {
        // Continue if backend handles completion implicitly via builder profile
      }

      if (onComplete) {
        onComplete();
      } else {
        router.push(destination);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete onboarding. Please check your username.");
      setBusy(false);
    }
  }

  const selectedCategory = data.skillCategories.find(category => category.slug === selectedDomain);
  const domainSkills = selectedCategory
    ? data.skills.filter(skill => skill.categoryId === selectedCategory.id)
    : [];

  return (
    <div className="live-workspace" style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px" }}>
      {/* Progress tracker */}
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 28, position: "relative" }}>
        {[
          { num: 1, label: "Choose Domain" },
          { num: 2, label: "Builder Profile" },
          { num: 3, label: "Start Building" },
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
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {step > s.num ? "✓" : s.num}
            </span>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{s.label}</span>
          </div>
        ))}
      </div>

      {error && (
        <div style={{ background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", padding: "12px 16px", borderRadius: 8, marginBottom: 20 }}>
          {error}
        </div>
      )}

      {/* Step 1: Domain Selection */}
      {step === 1 && (
        <div className="card card-pad" style={{ background: "#fff", borderRadius: 16 }}>
          <div style={{ marginBottom: 24 }}>
            <span className="badge badge-info" style={{ marginBottom: 8, display: "inline-block" }}>Step 1 of 3</span>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: "0 0 8px" }}>What is your primary craft?</h1>
            <p className="subtle" style={{ margin: 0 }}>
              Select the domain where you produce your best work. You can add projects from any domain later.
            </p>
          </div>

          <div style={{ display: "grid", gap: 14, marginBottom: 28 }}>
            {DOMAINS.map(d => {
              const Icon = d.icon;
              const isSelected = selectedDomain === d.id;
              return (
                <div
                  key={d.id}
                  {...buttonLikeProps(() => setSelectedDomain(d.id), { pressed: isSelected })}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 16,
                    padding: "16px 20px",
                    borderRadius: 12,
                    border: `2px solid ${isSelected ? "var(--ink, #0f172a)" : "#e2e8f0"}`,
                    background: isSelected ? "#f8fafc" : "#fff",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 10,
                      background: isSelected ? "#0f172a" : "#f1f5f9",
                      color: isSelected ? "#fff" : "#475569",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={22} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: 16 }}>{d.label}</strong>
                      {isSelected && <CheckCircle2 size={18} color="#059669" />}
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b" }}>{d.description}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!headline) {
                  const defaultHeadlines: Record<string, string> = {
                    programming: "Software Engineer & Builder",
                    marketing: "Growth & Performance Marketer",
                    finance: "Financial Analyst & Modeling Specialist",
                  };
                  setHeadline(defaultHeadlines[selectedDomain] || "Proof Builder");
                }
                setStep(2);
              }}
            >
              Continue to Profile Details <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Builder Profile Details */}
      {step === 2 && (
        <div className="card card-pad" style={{ background: "#fff", borderRadius: 16 }}>
          <div style={{ marginBottom: 24 }}>
            <span className="badge badge-info" style={{ marginBottom: 8, display: "inline-block" }}>Step 2 of 3</span>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: "0 0 8px" }}>Set up your builder identity</h1>
            <p className="subtle" style={{ margin: 0 }}>
              This profile will accompany every proof and opportunity application you submit.
            </p>
          </div>

          <div className="form-stack" style={{ display: "grid", gap: 16 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Username <span style={{ color: "#dc2626" }}>*</span>
              </label>
              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ padding: "0 12px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRight: "none", borderRadius: "8px 0 0 8px", height: 42, display: "flex", alignItems: "center", color: "#64748b", fontSize: 14 }}>
                  {publicAppHref("/builders/").replace(/^https?:\/\//, "")}
                </span>
                <input
                  className="input"
                  style={{ borderRadius: "0 8px 8px 0" }}
                  value={username}
                  onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                  placeholder="your-handle"
                  required
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Professional Headline <span style={{ color: "#dc2626" }}>*</span>
              </label>
              <input
                className="input"
                value={headline}
                onChange={e => setHeadline(e.target.value)}
                placeholder="e.g. Next.js Developer building high-performance web products"
                required
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Bio / About Your Work
              </label>
              <textarea
                className="textarea"
                rows={3}
                value={bio}
                onChange={e => setBio(e.target.value)}
                placeholder="Briefly describe what you build, the problems you solve, and your core technical or operational focus."
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Location
              </label>
              <input
                className="input"
                value={location}
                onChange={e => setLocation(e.target.value)}
                placeholder="e.g. Bengaluru, India or Remote"
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Key Skills
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                {domainSkills.map(skill => {
                  const active = selectedSkills.includes(skill.name);
                  return (
                    <button
                      type="button"
                      key={skill.id}
                      onClick={() => toggleSkill(skill.name)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 20,
                        border: `1px solid ${active ? "#0f172a" : "#cbd5e1"}`,
                        background: active ? "#0f172a" : "#f8fafc",
                        color: active ? "#fff" : "#334155",
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      {active ? `Selected: ${skill.name}` : `+ ${skill.name}`}
                    </button>
                  );
                })}
              </div>
              {!domainSkills.length && <p className="tiny">Skills for this domain are still loading.</p>}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 28 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
              ← Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!username.trim() || !headline.trim()}
              onClick={() => setStep(3)}
            >
              Continue to Step 3 <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: All Done & Next Action */}
      {step === 3 && (
        <div className="card card-pad" style={{ background: "#fff", borderRadius: 16, textAlign: "center", padding: "40px 32px" }}>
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
            <Sparkles size={32} />
          </div>

          <h1 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 10px" }}>Your builder profile is ready!</h1>
          <p className="subtle" style={{ maxWidth: 520, margin: "0 auto 32px", fontSize: 15 }}>
            On Build The Proof, companies hire based on authentic evidence of your work. Create your first proof to demonstrate your capabilities with real artifacts, metrics, and decisions.
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              maxWidth: 580,
              margin: "0 auto 32px",
              textAlign: "left",
            }}
          >
            <div
              style={{
                padding: "20px",
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                background: "#f8fafc",
              }}
            >
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 6px" }}>What is a Proof?</h3>
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                A structured breakdown of a project: the problem, your exact contribution, decisions made, measurable results, and attached evidence files.
              </p>
            </div>
            <div
              style={{
                padding: "20px",
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                background: "#f8fafc",
              }}
            >
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 6px" }}>Live Challenges</h3>
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                Work on real company problem statements, earn prizes, and get shortlisted by top engineering and marketing teams.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: 14, justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: "12px 24px", fontSize: 15 }}
              disabled={busy}
              onClick={() => handleFinish("/user/proofs/new")}
            >
              {busy ? "Saving Profile…" : "Create Your First Proof →"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "12px 20px" }}
              disabled={busy}
              onClick={() => handleFinish("/user/dashboard")}
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
