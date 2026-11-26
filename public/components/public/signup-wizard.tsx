"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { GoogleSignIn } from "@/components/auth/google-signin";
import { ArrowRight, BriefcaseBusiness, Check, FileCheck2, GraduationCap, UploadCloud, Eye, EyeOff } from "lucide-react";
import { roleAppHref } from "@/lib/role-apps";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password-rule";
import { formatEnumLabel } from "@/lib/utils";
import { ApiError } from "@/lib/api/client";
import {
  completeBuilderOnboarding,
  createCompanyAccount,
  listSkillCategories,
  listSkillsByCategory,
  registerAccount,
  resumeSignupSession,
  finishCompanyOnboarding,
  submitSurvey,
  uploadResumeFile,
  type SkillCategoryDto,
  type SkillDto,
  type SurveyInput,
} from "@/lib/api/auth-client";

type Role = "BUILDER" | "COMPANY_USER";
type Step = "role" | "account" | "survey" | "details" | "done";
const OTHER_FIELD = "__other__";

const HEARD_ABOUT_OPTIONS: { value: string; label: string }[] = [
  { value: "SEARCH_ENGINE", label: "Search engine" },
  { value: "SOCIAL_MEDIA", label: "Social media" },
  { value: "FRIEND_REFERRAL", label: "A friend or colleague" },
  { value: "COLLEGE_UNIVERSITY", label: "My college or university" },
  { value: "JOB_BOARD", label: "A job board" },
  { value: "BLOG_ARTICLE", label: "A blog or article" },
  { value: "OTHER", label: "Something else" },
];

const INDUSTRIES = ["TECHNOLOGY", "FINANCE", "HEALTHCARE", "EDUCATION", "RETAIL", "MANUFACTURING", "MEDIA", "CONSULTING", "NONPROFIT", "GOVERNMENT", "HOSPITALITY", "TRANSPORT", "ENERGY", "REAL_ESTATE", "OTHER"];
const SIZE_BANDS = ["SIZE_1_10", "SIZE_11_50", "SIZE_51_200", "SIZE_201_500", "SIZE_501_1000", "SIZE_1001_5000", "SIZE_5000_PLUS"];

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const body = err.body as { error?: { code?: string; message?: string } } | undefined;
    return body?.error?.message || body?.error?.code || "Something went wrong. Please try again.";
  }
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

function redirectToCompanyInvite(role: string): boolean {
  const next = new URLSearchParams(window.location.search).get("next");
  if (role !== "COMPANY_USER" || !next?.startsWith("/invite?")) return false;
  const destination = new URL(roleAppHref("company", "/dashboard"), window.location.origin);
  const invite = new URL(next, destination.origin);
  destination.pathname = invite.pathname;
  destination.search = invite.search;
  destination.hash = "";
  window.location.assign(destination.href);
  return true;
}

export function SignupWizard() {
  const [step, setStep] = useState<Step>("role");
  const [role, setRole] = useState<Role | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    if(params.get('role')==='COMPANY_USER'){setRole('COMPANY_USER');setStep('account');}
    resumeSignupSession().then(session=>{if(!session)return;const me=session.user;if(!['BUILDER','COMPANY_USER'].includes(me.role))return;if(redirectToCompanyInvite(me.role))return;setAccessToken(session.accessToken);setRole(me.role);setEmail(me.email);setDisplayName(me.displayName);if(me.onboardingCompletedAt||me.builderProfile||me.companyMemberships?.length){window.location.replace(roleAppHref(me.role==='COMPANY_USER'?'company':'user','/dashboard'));return;}setStep(me.onboardingStep>0?'details':'survey');}).catch(e=>setError(errorMessage(e)));
  },[]);

  // Account
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");

  // Survey
  const [heardAboutSource, setHeardAboutSource] = useState("");
  const [heardAboutOther, setHeardAboutOther] = useState("");

  // Builder details
  const [builderType, setBuilderType] = useState<"STUDENT" | "EXPERIENCED">("STUDENT");
  const [username, setUsername] = useState("");
  const [headline, setHeadline] = useState("");
  const [location, setLocation] = useState("");
  const [institution, setInstitution] = useState("");
  const [degree, setDegree] = useState("");
  const [company, setCompany] = useState("");
  const [role_, setRole_] = useState("");
  const [startDate, setStartDate] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<SkillCategoryDto[]>([]);
  const [primarySkillCategoryId, setPrimarySkillCategoryId] = useState("");
  // "Other" in the field picker: the builder types a field that is not listed yet.
  const [customSkillCategory, setCustomSkillCategory] = useState("");
  const otherField = primarySkillCategoryId === OTHER_FIELD;
  const [viaGoogle, setViaGoogle] = useState(false);
  const [skills, setSkills] = useState<SkillDto[]>([]);
  const [skillIds, setSkillIds] = useState<string[]>([]);

  // Company details
  const [legalName, setLegalName] = useState("");
  const [companyDisplayName, setCompanyDisplayName] = useState("");
  const [industry, setIndustry] = useState("");
  const [sizeBand, setSizeBand] = useState("");
  const [customSkill, setCustomSkill] = useState("");

  useEffect(() => {
    if (step === "details" && role === "BUILDER" && categories.length === 0) {
      listSkillCategories().then(setCategories).catch(e=>setError(errorMessage(e)));
    }
  }, [step, role, categories.length]);

  useEffect(() => {
    if (!primarySkillCategoryId || primarySkillCategoryId === OTHER_FIELD) { setSkills([]); return; }
    listSkillsByCategory(primarySkillCategoryId).then(setSkills).catch(e=>setError(errorMessage(e)));
  }, [primarySkillCategoryId]);

  function toggleSkill(id: string) {
    setSkillIds((current) => (current.includes(id) ? current.filter((s) => s !== id) : current.length >= 15 ? current : [...current, id]));
  }

  async function handleAccountSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setBusy(false);
      return;
    }

    // Same rule as the server, checked first so people are not told only after submitting.
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }

    try {
      const result = await registerAccount({ email, password, displayName, role: role! });
      setAccessToken(result.accessToken);
      if (redirectToCompanyInvite(role!)) return;
      setStep("survey");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSurveySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await submitSurvey(accessToken!, {
        heardAboutSource: heardAboutSource as SurveyInput["heardAboutSource"],
        ...(heardAboutSource === "OTHER" ? { heardAboutOther } : {}),
      });
      setDisplayNameDefaults();
      setStep("details");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function setDisplayNameDefaults() {
    if (!username) setUsername(displayName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "builder");
    // The company's names are left for the person to fill in: their own name is not the company's.
  }

  async function handleBuilderDetailsSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      let resumeObjectId: string | undefined;
      if (resumeFile) {
        resumeObjectId = await uploadResumeFile(accessToken!, resumeFile);
      }
      await completeBuilderOnboarding(accessToken!, {
        username,
        ...(headline ? { headline } : {}),
        ...(location ? { location } : {}),
        ...(resumeObjectId ? { resumeObjectId } : {}),
        ...(otherField ? { customSkillCategory: customSkillCategory.trim() } : { primarySkillCategoryId }),
        ...(skillIds.length > 0 ? { skillIds } : {}),
        ...(customSkill.trim() ? { customSkill: customSkill.trim() } : {}),
        builderType,
        ...(builderType === "STUDENT" ? { education: { institution, ...(degree ? { degree } : {}) } } : {}),
        ...(builderType === "EXPERIENCED" ? { experience: { company, role: role_, startDate } } : {}),
      });
      setStep("done");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCompanyDetailsSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await createCompanyAccount(accessToken!, {
        legalName,
        displayName: companyDisplayName,
        ...(industry ? { industry } : {}),
        ...(sizeBand ? { sizeBand } : {}),
      });
      await finishCompanyOnboarding(accessToken!);
      setStep("done");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    const dashboardHref = roleAppHref(role === "COMPANY_USER" ? "company" : "user", "/dashboard");
    return <main id="main-content" className="container page-section" style={{ maxWidth: 520 }}>
      <div className="card card-pad" style={{ textAlign: "center" }}>
        <span className="icon-box" style={{ margin: "0 auto" }}><Check size={22}/></span>
        <h1 style={{ fontSize: 24, marginTop: 16 }}>You&apos;re all set.</h1>
        <p className="subtle">Your account is ready and you are signed in. If you are asked to sign in again, {viaGoogle ? "use Continue with Google." : "use the email and password you just created."}</p>
        <a className="btn btn-accent" style={{ marginTop: 10 }} href={dashboardHref}>Go to your dashboard <ArrowRight size={16}/></a>
      </div>
    </main>;
  }

  return <main id="main-content" className="container page-section" style={{ maxWidth: 620 }}>
    <Stepper step={step}/>
    {error && <p className="badge badge-danger" style={{ marginBottom: 16 }}>{error}</p>}

    {step === "role" && <div className="card card-pad">
      <h1 style={{ fontSize: 24 }}>Join Build The Proof</h1>
      <p className="subtle">Choose the account that fits you.</p>
      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <button className="card card-pad card-hover" style={{ textAlign: "left" }} onClick={() => { setRole("BUILDER"); setStep("account"); }}>
          <span className="icon-box"><FileCheck2 size={19}/></span>
          <h3 style={{ fontSize: 20, marginTop: 16 }}>Proof Builder</h3>
          <p className="subtle" style={{ marginBottom: 0 }}>Publish real work and build a portfolio companies can trust.</p>
        </button>
        <button className="card card-pad card-hover" style={{ textAlign: "left" }} onClick={() => { setRole("COMPANY_USER"); setStep("account"); }}>
          <span className="icon-box"><BriefcaseBusiness size={19}/></span>
          <h3 style={{ fontSize: 20, marginTop: 16 }}>Company</h3>
          <p className="subtle" style={{ marginBottom: 0 }}>Post roles and hire people through evidence, not claims.</p>
        </button>
      </div>
      <p className="subtle" style={{ marginTop: 18, fontSize: 13 }}>Already have an account? <Link href="/login">Sign in</Link></p>
    </div>}

    {step === "account" && <form className="card card-pad form-grid" onSubmit={handleAccountSubmit}>
      <h1 style={{ fontSize: 22, gridColumn: "1 / -1" }}>Create your account</h1>
      <p className="subtle field-full">{role === "COMPANY_USER" ? "Company" : "Proof Builder"} account &middot; <button type="button" className="link-btn" onClick={() => setStep("role")} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer" }}>change</button></p>
      <div className="field field-full">
        <label htmlFor="displayName">Full name</label>
        <input id="displayName" className="input" required value={displayName} onChange={(e) => setDisplayName(e.target.value)}/>
      </div>
      <div className="field field-full">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" className="input" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}/>
      </div>
      <div className="field field-full">
        <label htmlFor="password">Password</label>
        <div style={{ position: "relative" }}>
          <input id="password" type={showPassword ? "text" : "password"} className="input" style={{ width: "100%", paddingRight: "40px" }} required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}/>
          <button type="button" aria-label="Toggle password visibility" onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#666" }}>
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <small>{PASSWORD_HINT}</small>
      </div>
      <div className="field field-full">
        <label htmlFor="confirmPassword">Confirm Password</label>
        <div style={{ position: "relative" }}>
          <input id="confirmPassword" type={showConfirmPassword ? "text" : "password"} className="input" style={{ width: "100%", paddingRight: "40px" }} required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}/>
          <button type="button" aria-label="Toggle confirm password visibility" onClick={() => setShowConfirmPassword(!showConfirmPassword)} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#666" }}>
            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      <div className="field-full actions">
        <button className="btn" type="submit" disabled={busy}>{busy ? "Creating account…" : "Continue"}</button>
        <GoogleSignIn app={role==='COMPANY_USER'?'company':'builder'} onSuccess={result=>{setViaGoogle(true);setAccessToken(result.accessToken);setDisplayName(result.user.displayName);setEmail(result.user.email);resumeSignupSession().then(session=>{if(!session)throw new Error('Please sign in again.');const me=session.user;if(!['BUILDER','COMPANY_USER'].includes(me.role))throw new Error('This account uses a different portal.');if(redirectToCompanyInvite(me.role))return;setAccessToken(session.accessToken);setRole(me.role);setStep(me.onboardingCompletedAt||me.builderProfile||me.companyMemberships?.length?'done':me.onboardingStep>0?'details':'survey');}).catch(e=>setError(errorMessage(e)));}}/>
      </div>
    </form>}

    {step === "survey" && <form className="card card-pad form-grid" onSubmit={handleSurveySubmit}>
      <h1 style={{ fontSize: 22, gridColumn: "1 / -1" }}>A couple of quick questions</h1>
      <div className="field field-full">
        <label htmlFor="heardAbout">How did you hear about us?</label>
        <select id="heardAbout" className="select" style={{ width: "100%" }} required value={heardAboutSource} onChange={(e) => setHeardAboutSource(e.target.value)}>
          <option value="" disabled>Choose one</option>
          {HEARD_ABOUT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
      </div>
      {heardAboutSource === "OTHER" && <div className="field field-full">
        <label htmlFor="heardAboutOther">Tell us more</label>
        <input id="heardAboutOther" className="input" required value={heardAboutOther} onChange={(e) => setHeardAboutOther(e.target.value)}/>
      </div>}
      <div className="field-full actions">
        <button className="btn" type="submit" disabled={busy || !heardAboutSource}>{busy ? "Saving…" : "Continue"}</button>
      </div>
    </form>}

    {step === "details" && role === "BUILDER" && <form className="card card-pad form-grid" onSubmit={handleBuilderDetailsSubmit}>
      <h1 style={{ fontSize: 22, gridColumn: "1 / -1" }}>Tell us about yourself</h1>
      <div className="field field-full">
        <label>Are you a student or already working?</label>
        <div className="grid grid-2">
          <button type="button" className={`card card-pad card-hover ${builderType === "STUDENT" ? "active-choice" : ""}`} style={{ textAlign: "left", borderColor: builderType === "STUDENT" ? "var(--primary)" : undefined }} onClick={() => setBuilderType("STUDENT")}>
            <GraduationCap size={18}/><strong style={{ display: "block", marginTop: 8 }}>Student</strong>
          </button>
          <button type="button" className={`card card-pad card-hover ${builderType === "EXPERIENCED" ? "active-choice" : ""}`} style={{ textAlign: "left", borderColor: builderType === "EXPERIENCED" ? "var(--primary)" : undefined }} onClick={() => setBuilderType("EXPERIENCED")}>
            <BriefcaseBusiness size={18}/><strong style={{ display: "block", marginTop: 8 }}>Experienced</strong>
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" className="input" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_\-]+" value={username} onChange={(e) => setUsername(e.target.value)}/>
      </div>
      <div className="field">
        <label htmlFor="headline">Headline</label>
        <input id="headline" className="input" placeholder="e.g. Frontend Engineer" value={headline} onChange={(e) => setHeadline(e.target.value)}/>
      </div>
      <div className="field field-full">
        <label htmlFor="location">Location</label>
        <input id="location" className="input" placeholder="City, Country" value={location} onChange={(e) => setLocation(e.target.value)}/>
      </div>

      {builderType === "STUDENT" ? <>
        <div className="field">
          <label htmlFor="institution">College / University</label>
          <input id="institution" className="input" required value={institution} onChange={(e) => setInstitution(e.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="degree">Degree</label>
          <input id="degree" className="input" placeholder="e.g. B.Sc Computer Science" value={degree} onChange={(e) => setDegree(e.target.value)}/>
        </div>
      </> : <>
        <div className="field">
          <label htmlFor="company">Current or most recent company</label>
          <input id="company" className="input" required value={company} onChange={(e) => setCompany(e.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="jobRole">Role / title</label>
          <input id="jobRole" className="input" required value={role_} onChange={(e) => setRole_(e.target.value)}/>
        </div>
        <div className="field field-full">
          <label htmlFor="startDate">Start date</label>
          <input id="startDate" type="date" className="input" required value={startDate} onChange={(e) => setStartDate(e.target.value)}/>
        </div>
      </>}

      <div className="field">
        <label htmlFor="primarySkillCategory">What field are you working in?</label>
        <select id="primarySkillCategory" className="select" style={{ width: "100%" }} required value={primarySkillCategoryId} onChange={(e) => { setPrimarySkillCategoryId(e.target.value); setSkillIds([]); }}>
          <option value="" disabled>Choose one</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value={OTHER_FIELD}>Other</option>
        </select>
      </div>
      {otherField && <div className="field">
        <label htmlFor="customSkillCategory">Your field</label>
        <input id="customSkillCategory" className="input" required minLength={2} maxLength={60} autoFocus placeholder="e.g. Data Science, Mechanical Engineering" value={customSkillCategory} onChange={(e) => setCustomSkillCategory(e.target.value)}/>
        <small>It will be added to the list for other builders.</small>
      </div>}
      {skills.length > 0 && <div className="field field-full">
        <label>Skills (optional)</label>
        <div className="tag-row">{skills.map((s) => <button type="button" key={s.id} className="tag" style={{ cursor: "pointer", background: skillIds.includes(s.id) ? "var(--primary)" : undefined, color: skillIds.includes(s.id) ? "white" : undefined }} onClick={() => toggleSkill(s.id)}>{s.name}</button>)}</div>
      </div>}

      {primarySkillCategoryId && <div className="field field-full">
        <label htmlFor="customSkill">Add a custom skill (optional)</label>
        <input id="customSkill" className="input" placeholder="e.g. Next.js, Figma, Rust" value={customSkill} onChange={(e) => setCustomSkill(e.target.value)}/>
        <small>If you don&apos;t see your skill above, you can add one here. It will be saved as a suggested skill.</small>
      </div>}

      <div className="field field-full">
        <label htmlFor="resume">Resume (optional)</label>
        <label className="file-card" style={{ cursor: "pointer" }} htmlFor="resume">
          <span className="icon-box"><UploadCloud size={18}/></span>
          <div style={{ flex: 1 }}>{resumeFile ? resumeFile.name : "Upload a PDF, DOC, or DOCX"}</div>
        </label>
        <input id="resume" type="file" accept=".pdf,.doc,.docx" style={{ display: "none" }} onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}/>
      </div>

      <div className="field-full actions">
        <button className="btn" type="submit" disabled={busy}>{busy ? "Setting up your profile…" : "Finish setting up"}</button>
      </div>
    </form>}

    {step === "details" && role === "COMPANY_USER" && <form className="card card-pad form-grid" onSubmit={handleCompanyDetailsSubmit}>
      <h1 style={{ fontSize: 22, gridColumn: "1 / -1" }}>Tell us about your company</h1>
      <div className="field field-full">
        <label htmlFor="companyDisplayName">Company name</label>
        <input id="companyDisplayName" className="input" required value={companyDisplayName} onChange={(e) => setCompanyDisplayName(e.target.value)}/>
      </div>
      <div className="field field-full">
        <label htmlFor="legalName">Legal name</label>
        <input id="legalName" className="input" required value={legalName} onChange={(e) => setLegalName(e.target.value)}/>
      </div>
      <div className="field">
        <label htmlFor="industry">Industry (optional)</label>
        <select id="industry" className="select" style={{ width: "100%" }} value={industry} onChange={(e) => setIndustry(e.target.value)}>
          <option value="">Not specified</option>
          {INDUSTRIES.map((i) => <option key={i} value={i}>{formatEnumLabel(i)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="sizeBand">Company size (optional)</label>
        <select id="sizeBand" className="select" style={{ width: "100%" }} value={sizeBand} onChange={(e) => setSizeBand(e.target.value)}>
          <option value="">Not specified</option>
          {SIZE_BANDS.map((s) => <option key={s} value={s}>{s === "SIZE_5000_PLUS" ? "5000+" : s.replace("SIZE_", "").replace(/_/g, "–")} people</option>)}
        </select>
      </div>
      <div className="field-full actions">
        <button className="btn" type="submit" disabled={busy}>{busy ? "Creating company…" : "Finish setting up"}</button>
      </div>
    </form>}
  </main>;
}

function Stepper({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "role", label: "Account Type" },
    { key: "account", label: "Account" },
    { key: "survey", label: "About You" },
    { key: "details", label: "Details" },
  ];
  const activeIndex = steps.findIndex((s) => s.key === step);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        flexWrap: "wrap",
        marginBottom: 28,
      }}
    >
      {steps.map((s, index) => {
        const isCurrent = index === activeIndex;
        const isCompleted = index < activeIndex;
        return (
          <div
            key={s.key}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 9999,
              fontSize: 13,
              fontWeight: 600,
              background: isCurrent ? "#0066FF" : isCompleted ? "#e8f0fe" : "#ffffff",
              color: isCurrent ? "#ffffff" : isCompleted ? "#0066FF" : "#64748b",
              border: isCurrent ? "1px solid #0066FF" : "1px solid #e2e8f0",
              boxShadow: isCurrent ? "0 2px 8px rgba(0, 102, 255, 0.25)" : "none",
              transition: "all 0.18s ease",
            }}
          >
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: isCurrent ? "#ffffff" : isCompleted ? "#0066FF" : "#f1f5f9",
                color: isCurrent ? "#0066FF" : isCompleted ? "#ffffff" : "#64748b",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {isCompleted ? "✓" : index + 1}
            </span>
            <span>{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}
