"use client";
import { useEffect, useState } from "react";
import { GoogleSignIn } from "@/components/auth/google-signin";
import { ArrowRight, Bookmark, BriefcaseBusiness, Check, FileCheck2, FileText, GraduationCap, LayoutGrid } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AudienceTabs, AuthFrame, AuthLegal, AuthOr, type FrameCard } from "@/components/auth/auth-frame";
import { JoinControl, JoinField, JoinPassword, Tile } from "@/components/auth/auth-ui";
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
type Step = "account" | "survey" | "details" | "done";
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
  const [step, setStep] = useState<Step>("account");
  const [role, setRole] = useState<Role>("BUILDER");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    if(params.get('role')==='COMPANY_USER')setRole('COMPANY_USER');
    resumeSignupSession().then(session=>{if(!session)return;const me=session.user;if(!['BUILDER','COMPANY_USER'].includes(me.role))return;if(redirectToCompanyInvite(me.role))return;setAccessToken(session.accessToken);setRole(me.role);setEmail(me.email);setDisplayName(me.displayName);if(me.onboardingCompletedAt||me.builderProfile||me.companyMemberships?.length){window.location.replace(roleAppHref(me.role==='COMPANY_USER'?'company':'user','/dashboard'));return;}setStep(me.onboardingStep>0?'details':'survey');}).catch(e=>setError(errorMessage(e)));
  },[]);

  // Account
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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
      const result = await registerAccount({ email, password, displayName, role });
      setAccessToken(result.accessToken);
      if (redirectToCompanyInvite(role)) return;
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
        legalName: companyDisplayName, // The server keeps a legal name; people are only asked for one name.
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
    return <VStack as="main" id="main-content" justify="center" className="join-page max-w-xl">
      <Card padding={8} className="join-form">
        <VStack align="center" className="gap-3 text-center">
          <Tile icon={<Check size={30} strokeWidth={3} />} />
          <Heading level={1} weight="bold" justify="center" className="pt-1 text-3xl">You&apos;re all set.</Heading>
          <Text as="p" color="secondary" justify="center">Your account is ready and you are signed in. If you are asked to sign in again, {viaGoogle ? "use Continue with Google." : "use the email and password you just created."}</Text>
          <Button href={dashboardHref} variant="primary" size="lg" label="Go to your dashboard" className="auth-primary mt-2 h-(--auth-control) rounded-full px-7"><HStack as="span" gap={2} align="center">Go to your dashboard <ArrowRight size={17} aria-hidden="true" /></HStack></Button>
        </VStack>
      </Card>
    </VStack>;
  }

  const hiring = role === "COMPANY_USER";
  return <div className="public-auth"><AuthFrame {...(hiring ? COMPANY_SIDE : BUILDER_SIDE)} back={{ href: "/", label: "Back to Build The Proof" }}>
    <VStack className={"join-fields gap-5" + (step === "details" ? " auth-wide" : "")}>
    <Stepper step={step}/>
    {error && <Banner role="alert" status="error" title={error} />}

    {step === "account" && <StepCard title="Create your account" text={hiring ? "Post roles and hire people through real proof." : "Publish real work and build a portfolio companies can trust."}>
      <AudienceTabs active={hiring ? "company" : "builder"} onChange={next => setRole(next === "company" ? "COMPANY_USER" : "BUILDER")} />
      {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <><div className="auth-google"><GoogleSignIn app={role==='COMPANY_USER'?'company':'builder'} onSuccess={result=>{setViaGoogle(true);setAccessToken(result.accessToken);setDisplayName(result.user.displayName);setEmail(result.user.email);resumeSignupSession().then(session=>{if(!session)throw new Error('Please sign in again.');const me=session.user;if(!['BUILDER','COMPANY_USER'].includes(me.role))throw new Error('This account uses a different portal.');if(redirectToCompanyInvite(me.role))return;setAccessToken(session.accessToken);setRole(me.role);setStep(me.onboardingCompletedAt||me.builderProfile||me.companyMemberships?.length?'done':me.onboardingStep>0?'details':'survey');}).catch(e=>setError(errorMessage(e)));}}/></div><AuthOr /></>}
      <form className="flex flex-col gap-4" onSubmit={handleAccountSubmit}>
        <JoinField id="displayName" label="Full name" required autoComplete="name" value={displayName} onChange={setDisplayName}/>
        <JoinField id="email" type="email" label="Email" required autoComplete="username" value={email} onChange={setEmail}/>
        <JoinPassword id="password" label="Password" required minLength={8} value={password} onChange={setPassword} hint={PASSWORD_HINT}/>
        <JoinPassword id="confirmPassword" label="Confirm Password" required minLength={8} value={confirmPassword} onChange={setConfirmPassword} toggleName="confirm password"/>
        <SubmitButton busy={busy} label="Continue" busyLabel="Creating account…"/>
      </form>
      <Text as="p" color="secondary" justify="center">Already have an account? <Link href="/login" weight="semibold">Sign in</Link></Text>
      <AuthLegal verb="signing up" termsHref="/terms" privacyHref="/privacy" />
    </StepCard>}

    {step === "survey" && <StepCard title="A couple of quick questions">
      <form className="flex flex-col gap-4" onSubmit={handleSurveySubmit}>
        <JoinControl id="heardAbout" label="How did you hear about us?">
          <select id="heardAbout" className="join-control" required value={heardAboutSource} onChange={(e) => setHeardAboutSource(e.target.value)}>
            <option value="" disabled>Choose one</option>
            {HEARD_ABOUT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </JoinControl>
        {heardAboutSource === "OTHER" && <JoinField id="heardAboutOther" label="Tell us more" required value={heardAboutOther} onChange={setHeardAboutOther}/>}
        <SubmitButton busy={busy} disabled={!heardAboutSource} label="Continue" busyLabel="Saving…"/>
      </form>
    </StepCard>}

    {step === "details" && role === "BUILDER" && <StepCard title="Tell us about yourself">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleBuilderDetailsSubmit}>
        <VStack role="group" aria-labelledby="builderTypeLabel" className="gap-1.5 sm:col-span-2">
          <Text id="builderTypeLabel" weight="medium">Are you a student or already working?</Text>
          <div className="grid grid-cols-2 gap-3">
            {([["STUDENT", "Student", GraduationCap], ["EXPERIENCED", "Experienced", BriefcaseBusiness]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={builderType === value} className="join-toggle flex items-center gap-2.5 rounded-lg px-4 py-3.5 font-semibold" onClick={() => setBuilderType(value)}><Icon size={19} aria-hidden="true"/>{label}</button>
            ))}
          </div>
        </VStack>

        <JoinField id="username" label="Username" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_\-]+" value={username} onChange={setUsername}/>
        <JoinField id="headline" label="Headline" placeholder="e.g. Frontend Engineer" value={headline} onChange={setHeadline}/>
        <JoinField id="location" label="Location" placeholder="City, Country" value={location} onChange={setLocation} className="sm:col-span-2"/>

        {builderType === "STUDENT" ? <>
          <JoinField id="institution" label="College / University" required value={institution} onChange={setInstitution}/>
          <JoinField id="degree" label="Degree" placeholder="e.g. B.Sc Computer Science" value={degree} onChange={setDegree}/>
        </> : <>
          <JoinField id="company" label="Current or most recent company" required value={company} onChange={setCompany}/>
          <JoinField id="jobRole" label="Role / title" required value={role_} onChange={setRole_}/>
          <JoinControl id="startDate" label="Start date" className="sm:col-span-2"><input id="startDate" type="date" className="join-control" required value={startDate} onChange={(e) => setStartDate(e.target.value)}/></JoinControl>
        </>}

        <JoinControl id="primarySkillCategory" label="What field are you working in?" className={otherField ? "" : "sm:col-span-2"}>
          <select id="primarySkillCategory" className="join-control" required value={primarySkillCategoryId} onChange={(e) => { setPrimarySkillCategoryId(e.target.value); setSkillIds([]); }}>
            <option value="" disabled>Choose one</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={OTHER_FIELD}>Other</option>
          </select>
        </JoinControl>
        {otherField && <JoinField id="customSkillCategory" label="Your field" required minLength={2} maxLength={60} autoFocus placeholder="e.g. Data Science, Mechanical Engineering" value={customSkillCategory} onChange={setCustomSkillCategory} hint="It will be added to the list for other builders."/>}
        {skills.length > 0 && <VStack role="group" aria-labelledby="skillsLabel" className="gap-1.5 sm:col-span-2">
          <Text id="skillsLabel" weight="medium">Skills (optional)</Text>
          <HStack gap={2} wrap="wrap">{skills.map((s) => <button type="button" key={s.id} aria-pressed={skillIds.includes(s.id)} className="join-toggle rounded-full px-3.5 py-1.5 text-sm font-medium" onClick={() => toggleSkill(s.id)}>{s.name}</button>)}</HStack>
        </VStack>}

        {primarySkillCategoryId && <JoinField id="customSkill" label="Add a custom skill (optional)" placeholder="e.g. Next.js, Figma, Rust" value={customSkill} onChange={setCustomSkill} className="sm:col-span-2" hint="If you don't see your skill above, you can add one here. It will be saved as a suggested skill."/>}

        <VStack className="sm:col-span-2"><FileInput label="Resume (optional)" accept=".pdf,.doc,.docx" mode="dropzone" width="100%" placeholder="Upload a PDF, DOC, or DOCX" value={resumeFile} onChange={(file) => setResumeFile(Array.isArray(file) ? file[0] ?? null : file)}/></VStack>

        <VStack className="sm:col-span-2"><SubmitButton busy={busy} label="Finish setting up" busyLabel="Setting up your profile…"/></VStack>
      </form>
    </StepCard>}

    {step === "details" && role === "COMPANY_USER" && <StepCard title="Tell us about your company">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleCompanyDetailsSubmit}>
        <JoinField id="companyDisplayName" label="Company name" required value={companyDisplayName} onChange={setCompanyDisplayName} className="sm:col-span-2"/>
        <JoinControl id="industry" label="Industry (optional)">
          <select id="industry" className="join-control" value={industry} onChange={(e) => setIndustry(e.target.value)}>
            <option value="">Not specified</option>
            {INDUSTRIES.map((i) => <option key={i} value={i}>{formatEnumLabel(i)}</option>)}
          </select>
        </JoinControl>
        <JoinControl id="sizeBand" label="Company size (optional)">
          <select id="sizeBand" className="join-control" value={sizeBand} onChange={(e) => setSizeBand(e.target.value)}>
            <option value="">Not specified</option>
            {SIZE_BANDS.map((s) => <option key={s} value={s}>{s === "SIZE_5000_PLUS" ? "5000+" : s.replace("SIZE_", "").replace(/_/g, "–")} people</option>)}
          </select>
        </JoinControl>
        <VStack className="sm:col-span-2"><SubmitButton busy={busy} label="Finish setting up" busyLabel="Creating company…"/></VStack>
      </form>
    </StepCard>}
    </VStack>
  </AuthFrame></div>;
}

function SubmitButton({ busy, disabled, label, busyLabel }: { busy: boolean; disabled?: boolean; label: string; busyLabel: string }) {
  return <Button type="submit" variant="primary" size="lg" label={busy ? busyLabel : label} isLoading={busy} isDisabled={disabled} className="auth-primary h-(--auth-control) w-full rounded-full"/>;
}

function StepCard({ title, text, children }: { title: string; text?: React.ReactNode; children: React.ReactNode }) {
  return <VStack className="gap-4"><div><h1 className="auth-frame-title">{title}</h1>{text && <p className="auth-frame-text">{text}</p>}</div>{children}</VStack>;
}

/* What the photo side says for each account type: things the product does, no companies, people or results. */
const BUILDER_SIDE = { photo: "/images/auth-builder.webp", line: "Turn your work", accent: "into proof.", cards: [
  { icon: <FileCheck2 size={19} />, title: "Publish proofs", tone: "blue" },
  { icon: <LayoutGrid size={19} />, title: "Build a portfolio", tone: "violet" },
  { icon: <BriefcaseBusiness size={19} />, title: "Apply to jobs", tone: "green" },
] satisfies FrameCard[] };
const COMPANY_SIDE = { photo: "/images/auth-company.webp", line: "Hire through", accent: "real proof.", cards: [
  { icon: <FileText size={19} />, title: "Review real work", tone: "blue" },
  { icon: <BriefcaseBusiness size={19} />, title: "Post a job", tone: "amber" },
  { icon: <Bookmark size={19} />, title: "Shortlist talent", tone: "violet" },
] satisfies FrameCard[] };

const STEPS: { key: Step; label: string }[] = [
  { key: "account", label: "Account" },
  { key: "survey", label: "About You" },
  { key: "details", label: "Details" },
];

function Stepper({ step }: { step: Step }) {
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <HStack as="ol" aria-label="Sign-up steps" align="center" justify="center" className="m-0 list-none p-0">
      {STEPS.map((s, index) => {
        const state = index === current ? "current" : index < current ? "done" : "next";
        return (
          <HStack as="li" key={s.key} align="center" aria-current={state === "current" ? "step" : undefined}>
            {index > 0 && <span aria-hidden="true" className="h-px w-4 bg-border-strong sm:w-6"/>}
            <HStack as="span" align="center" data-state={state} className="join-step gap-2 rounded-full py-1.5 ps-1.5 pe-1.5 text-sm font-semibold sm:ps-2.5 sm:pe-4 data-[state=current]:pe-4">
              <HStack as="span" align="center" justify="center" aria-hidden={state === "done" || undefined} className="join-step-number size-6.5 rounded-full text-sm font-bold">{state === "done" ? <Check size={14} strokeWidth={3.2}/> : index + 1}</HStack>
              <span className={state === "current" ? "" : "sr-only sm:not-sr-only"}>{s.label}{state === "done" && <span className="sr-only"> (done)</span>}</span>
            </HStack>
          </HStack>
        );
      })}
    </HStack>
  );
}
