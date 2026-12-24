"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Bell, CircleHelp, Eye, EyeOff, Link2, Lock, Mail, MessageSquare, MessagesSquare, Phone, SlidersHorizontal, UserRound, UserRoundPen, type LucideIcon } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card as Surface } from "@astryxdesign/core/Card";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormSkeleton } from "@/components/common/skeleton";
import { ApiError, apiClient, logout } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { PASSWORD_HINT, passwordProblem } from "@/lib/password-rule";
import { getProfileStrength, setBuilderSkills, uploadResume, type AppData } from "@/lib/data";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import type { SkillDto, User } from "@/types";
import { connectGithub, disconnectGithub, getGithubStatus, type GithubStatus } from "@/lib/github";
import { AvatarUploader } from "./avatar-uploader";
import { SkillPicker } from "./skill-picker";
import { TwoFactorCard } from "./two-factor-card";
import { EmailChangeCard } from "./email-change-card";
import { Pick } from "./ui/controls";
import { SheetsArt } from "./ui/art";
import { CtaBanner, PageHero } from "./ui/hero";

type SectionId = "account" | "profile" | "notifications" | "privacy" | "preferences" | "connected" | "help";
const SECTIONS: { id: SectionId; label: string; hint: string; Icon: LucideIcon }[] = [
  { id: "account", label: "Account", hint: "Personal information, email, password", Icon: UserRound },
  { id: "profile", label: "Profile", hint: "Public profile and resume", Icon: UserRoundPen },
  { id: "notifications", label: "Notifications", hint: "Email and in-app notifications", Icon: Bell },
  { id: "privacy", label: "Privacy and visibility", hint: "Control who can see your information", Icon: Lock },
  { id: "preferences", label: "Preferences", hint: "Your primary domain", Icon: SlidersHorizontal },
  { id: "connected", label: "Connected accounts", hint: "Google and GitHub", Icon: Link2 },
  { id: "help", label: "Help and support", hint: "Get support or give feedback", Icon: CircleHelp },
];

type Visibility = "PUBLIC" | "COMPANY_ONLY" | "PRIVATE";
type Me = { id: string; email: string; displayName: string; signInMethods: { password: boolean; google: boolean }; twoFactorEnabled?: boolean };
type RawProfile = {
  username: string; headline: string | null; bio: string | null; location: string | null; phone: string | null;
  visibility: Visibility; showEmail: boolean; showPhone: boolean; allowMessages: boolean; allowBuilderMessages?: boolean; primarySkillCategoryId: string | null;
  availability: "OPEN_TO_WORK" | "OPEN_TO_OFFERS" | "NOT_AVAILABLE" | null;
  skills: { id: string; slug: string; name: string }[];
};
type Prefs = { applications: boolean; messages: boolean; challenges: boolean; email: boolean };
type Category = { id: string; slug: string; name: string };

function friendly(error: unknown): string {
  if (error instanceof ApiError) {
    const code = (error.body as { error?: { code?: string; message?: string } } | undefined)?.error;
    if (error.status === 401) {
      // Only a wrong current password is "incorrect"; any other 401 means the sign-in has ended.
      return code?.code === "INVALID_CREDENTIALS" ? "The password you entered is not correct." : "Your session has ended. Please sign in again.";
    }
    if (code?.code === "SOLE_COMPANY_OWNER") return code.message ?? "Delete your company or transfer its ownership first.";
    if (error.status === 409 && code?.message) return code.message;
    if (error.status === 422) return "Please check the values you entered and try again.";
    if (error.status === 429) return "Too many attempts. Please wait a minute and try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function useSaver() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setMessage(""); setError("");
    try { await action(); setMessage(success); return true; }
    catch (e) { setError(friendly(e)); return false; }
    finally { setBusy(false); }
  }
  return { busy, message, error, run, setMessage, setError };
}

function Status({ message, error }: { message: string; error: string }) {
  return <>{error && <p role="alert" className="settings-error">{error}</p>}{message && <p role="status" className="settings-ok">{message}</p>}</>;
}

function Card({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <Surface padding={5}>
      <VStack gap={4}>
        <HStack gap={3} justify="between" align="start" wrap="wrap">
          <VStack gap={0.5} className="min-w-52 flex-1"><Heading level={2} weight="semibold">{title}</Heading>{description && <Text as="p" color="secondary">{description}</Text>}</VStack>
          {action}
        </HStack>
        {children}
      </VStack>
    </Surface>
  );
}

async function endSession(to: string) {
  try { await logout(); } catch { /* The server already revoked the session; leave anyway. */ }
  window.location.assign(to);
}

export function SettingsWorkspace({ profile, data }: { profile: User; data: AppData }) {
  const [section, setSection] = useState<SectionId>("account");
  const [me, setMe] = useState<Me | null>(null);
  const [raw, setRaw] = useState<RawProfile | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("section");
    const match = SECTIONS.find(s => s.id === wanted);
    if (match) setSection(match.id);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([apiClient("/auth/me"), apiClient("/builder-profile")])
      .then(([meRes, profileRes]) => { if (active) { setMe(meRes.data); setRaw(profileRes.data); setError(""); } })
      .catch(e => { if (active) setError(friendly(e)); });
    return () => { active = false; };
  }, [version]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  function choose(id: SectionId) {
    setSection(id);
    window.history.replaceState(null, "", `/user/settings?section=${id}`);
  }

  return (
    <VStack gap={5} className="settings-page">
      <PageHero isPageTitle title="Settings" text="Manage your account, profile and preferences." art={<SheetsArt className="h-full w-auto" />} note={["Your settings,", "your journey"]} />
      {error && <p role="alert" className="settings-error">{error} <button type="button" className="btn btn-secondary" onClick={reload}>Try again</button></p>}
      <HStack gap={5} align="start" className="flex-col lg:flex-row">
        <HStack as="nav" aria-label="Settings sections" gap={1} className="w-full shrink-0 overflow-x-auto p-1 lg:sticky lg:top-20 lg:w-72 lg:flex-col">
          {SECTIONS.map(({ id, label, hint, Icon }) => {
            const active = section === id;
            return (
              <button key={id} type="button" aria-label={label} aria-current={active ? "page" : undefined} onClick={() => choose(id)} className={`shrink-0 rounded-lg px-4 py-2.5 text-start lg:w-full lg:py-3.5 ${active ? "bg-accent-muted text-accent" : "hover:bg-muted"}`}>
                <HStack gap={4} align="center"><Icon size={22} strokeWidth={1.8} aria-hidden="true" className="hidden shrink-0 lg:block" /><VStack><Text weight="semibold" color="inherit" textWrap="nowrap">{label}</Text><Text size="sm" color="secondary" className="hidden lg:block">{hint}</Text></VStack></HStack>
              </button>
            );
          })}
        </HStack>
        <VStack gap={4} className="w-full min-w-0 flex-1">
          {!me || !raw ? (!error && <FormSkeleton fields={5} label="Loading your settings" />) : (
            <>
              {section === "account" && <AccountSection me={me} raw={raw} profile={profile} onChanged={reload} onEditProfile={() => choose("profile")} />}
              {section === "profile" && <ProfileSection raw={raw} data={data} onChanged={reload} />}
              {section === "notifications" && <NotificationsSection />}
              {section === "privacy" && <PrivacySection raw={raw} onChanged={reload} />}
              {section === "preferences" && <PreferencesSection raw={raw} onChanged={reload} />}
              {section === "connected" && <ConnectedSection me={me} />}
              {section === "help" && <HelpSection />}
            </>
          )}
        </VStack>
      </HStack>
      <CtaBanner icon={<SheetsArt className="h-20 w-auto" />} title="Build. Showcase. Grow." text="Keep your settings up to date for a better experience." action={<Button variant="primary" size="lg" label="Back to dashboard" href="/user/dashboard" className="px-6"><HStack as="span" gap={2} align="center">Back to dashboard <ArrowRight size={16} aria-hidden="true" /></HStack></Button>} />
    </VStack>
  );
}

/** Password box with its own show/hide button. */
function PasswordInput({ label, placeholder, value, onChange, autoComplete }: { label: string; placeholder: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  return (
    <HStack align="end" className="relative min-w-0">
      <TextInput type={shown ? "text" : "password"} size="lg" width="100%" label={label} placeholder={placeholder} value={value} onChange={onChange} autoComplete={autoComplete} autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} controlClassName="pe-10" />
      <IconButton variant="ghost" size="sm" label={(shown ? "Hide " : "Show ") + label.toLowerCase()} icon={shown ? <EyeOff size={17} /> : <Eye size={17} />} onClick={() => setShown(v => !v)} className="absolute end-1 bottom-1" />
    </HStack>
  );
}

/** Who can see the profile. Each choice saves as soon as it changes, and goes back if saving fails. */
function VisibilityCard({ raw, onChanged, action }: { raw: RawProfile; onChanged: () => void; action?: ReactNode }) {
  const saver = useSaver();
  const [view, setView] = useState({ visibility: raw.visibility, showEmail: raw.showEmail, showPhone: raw.showPhone, allowMessages: raw.allowMessages, allowBuilderMessages: raw.allowBuilderMessages ?? true });
  async function change(patch: Partial<typeof view>) {
    const before = view;
    setView({ ...view, ...patch });
    const ok = await saver.run(() => apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify(patch) }), "Saved.");
    if (ok) onChanged(); else setView(before);
  }
  const row = "border-t border-border pt-4";
  const toggle = (key: "showEmail" | "showPhone" | "allowMessages" | "allowBuilderMessages", label: string, hint: string, Icon: LucideIcon) => (
    <HStack gap={4} align="center" className={row}><Icon size={19} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /><Switch width="100%" label={label} description={hint} labelPosition="start" labelSpacing="spread" value={view[key]} isDisabled={saver.busy} onChange={checked => void change({ [key]: checked })} /></HStack>
  );
  return (
    <Card title="Profile settings" description="Manage how your profile appears to others." action={action}>
      <HStack gap={4} align="center" wrap="wrap">
        <Lock size={19} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
        <VStack className="min-w-48 flex-1"><Text weight="semibold">Profile visibility</Text><Text color="secondary" size="sm">{VISIBILITY_TEXT[view.visibility]}</Text></VStack>
        <Pick label="Profile visibility" width={180} value={view.visibility} onChange={v => void change({ visibility: (v || "PUBLIC") as Visibility })} options={[{ value: "PUBLIC", label: "Public" }, { value: "COMPANY_ONLY", label: "Companies only" }, { value: "PRIVATE", label: "Private" }]} />
      </HStack>
      {toggle("showEmail", "Show email address", "Display your email on your profile.", Mail)}
      {toggle("showPhone", "Show phone number", "Display your phone number on your profile.", Phone)}
      {toggle("allowMessages", "Allow messages", "Let companies start a conversation with you about roles and challenges.", MessageSquare)}
      {toggle("allowBuilderMessages", "Allow messages from builders", "Let other builders send you a message request. You accept or delete each one.", MessagesSquare)}
      <Status message={saver.message} error={saver.error} />
    </Card>
  );
}
const VISIBILITY_TEXT: Record<Visibility, string> = {
  PUBLIC: "Anyone can find your profile and your public proofs.",
  COMPANY_ONLY: "Only signed-in company recruiters can find your profile.",
  PRIVATE: "Your profile is hidden from search and talent lists.",
};

function AccountSection({ me, raw, profile, onChanged, onEditProfile }: { me: Me; raw: RawProfile; profile: User; onChanged: () => void; onEditProfile: () => void }) {
  const details = useSaver();
  const password = useSaver();
  const [displayName, setDisplayName] = useState(me.displayName);
  const [phone, setPhone] = useState(raw.phone ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const nameChanged = displayName.trim() !== me.displayName, phoneChanged = phone.trim() !== (raw.phone ?? "");

  // Name and phone live in two places, so one Save sends whichever changed.
  async function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    if (displayName.trim().length < 2) { details.setError("Enter your full name, at least 2 characters."); details.setMessage(""); return; }
    await details.run(async () => {
      if (nameChanged) await apiClient("/auth/me", { method: "PATCH", body: JSON.stringify({ displayName: displayName.trim() }) });
      if (phoneChanged) await apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify({ phone: phone.trim() }) });
    }, nameChanged ? "Changes saved. Your new name appears across the app on your next page load." : "Changes saved.");
    onChanged();
  }
  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    const problem = !current ? "Enter your current password." : next !== confirm ? "The new passwords do not match." : passwordProblem(next);
    if (problem) { password.setError(problem); password.setMessage(""); return; }
    const done = await password.run(() => apiClient("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: current, newPassword: next }) }), "Password changed. Signing you out so you can sign in again…");
    if (done) window.setTimeout(() => void endSession("/login"), 1200);
  }

  return (
    <>
      <Card title="Account information" description="Update your basic account details." action={<HStack className="max-sm:hidden"><Button variant="primary" size="lg" type="submit" form="account-details" label="Save changes" isLoading={details.busy} isDisabled={!nameChanged && !phoneChanged} /></HStack>}>
        <HStack gap={6} align="start" className="flex-col md:flex-row">
          <VStack className="md:w-52 md:shrink-0"><AvatarUploader initials={profile.initials} avatarUrl={profile.avatarUrl ?? null} /></VStack>
          <VStack gap={4} className="w-full min-w-0 flex-1">
            <VStack as="form" id="account-details" gap={4} onSubmit={(e: React.FormEvent) => void saveDetails(e)}>
              <TextInput size="lg" width="100%" label="Full name" autoComplete="name" value={displayName} onChange={setDisplayName} />
              <TextInput type="tel" size="lg" width="100%" label="Phone number" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={v => setPhone(v.slice(0, 20))} />
              <Status message={details.message} error={details.error} />
              {/* On a phone the button follows the fields it saves. */}
              <VStack className="sm:hidden"><Button variant="primary" size="lg" type="submit" form="account-details" label="Save changes" isLoading={details.busy} isDisabled={!nameChanged && !phoneChanged} /></VStack>
            </VStack>
            <EmailChangeCard email={me.email} hasPassword={me.signInMethods.password} />
          </VStack>
        </HStack>
      </Card>

      <Card title="Change password" description={me.signInMethods.password ? "Keep your account secure with a strong password." : "You sign in with Google, so there is no password to change here."}
        action={me.signInMethods.password ? <HStack className="max-sm:hidden"><Button size="lg" type="submit" form="change-password" label="Update password" isLoading={password.busy} className="text-accent!" /></HStack> : undefined}>
        {me.signInMethods.password && (
          <VStack as="form" id="change-password" gap={3} onSubmit={(e: React.FormEvent) => void changePassword(e)}>
            <Grid columns={{ minWidth: 168, max: 3 }} gap={3}>
              <PasswordInput label="Current password" placeholder="Enter current password" autoComplete="current-password" value={current} onChange={setCurrent} />
              <PasswordInput label="New password" placeholder="Enter new password" autoComplete="new-password" value={next} onChange={setNext} />
              <PasswordInput label="Confirm new password" placeholder="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
            </Grid>
            <Text as="p" size="sm" color="secondary">{PASSWORD_HINT} Changing your password signs you out on every device.</Text>
            <Status message={password.message} error={password.error} />
            <VStack className="sm:hidden"><Button size="lg" type="submit" form="change-password" label="Update password" isLoading={password.busy} className="text-accent!" /></VStack>
          </VStack>
        )}
      </Card>

      <VisibilityCard raw={raw} onChanged={onChanged} action={<Button size="lg" label="Edit profile" onClick={onEditProfile} className="text-accent!" />} />
      <TwoFactorCard enabled={Boolean(me.twoFactorEnabled)} hasPassword={me.signInMethods.password} onChanged={onChanged} />
      <AccountActions hasPassword={me.signInMethods.password} />
    </>
  );
}

const EXITS = {
  DEACTIVATE: { title: "Deactivate account", explain: "Your profile and proofs are hidden and you are signed out everywhere. Nothing is deleted: signing in again brings everything back.", action: "Deactivate my account" },
  DELETE: { title: "Delete account permanently", explain: "Your name, contact details and every way to sign in are erased and your profile is removed. This cannot be undone. Company owners must transfer ownership first.", action: "Delete my account forever" },
};
type ExitKind = keyof typeof EXITS;

function AccountActions({ hasPassword }: { hasPassword: boolean }) {
  const [open, setOpen] = useState<ExitKind | null>(null);
  return (
    <Card title="Account actions" description="Pause your account, or remove it for good." action={
      <HStack gap={2} wrap="wrap">
        <Button size="lg" label="Deactivate account" onClick={() => setOpen("DEACTIVATE")} className="border-error text-error!" />
        <Button size="lg" variant="destructive" label="Delete account" onClick={() => setOpen("DELETE")} className="bg-error! text-on-error!" />
      </HStack>
    }>
      <Dialog isOpen={open !== null} onOpenChange={isOpen => { if (!isOpen) setOpen(null); }} purpose="form" width={460} padding={5}>
        {open && <AccountExit key={open} kind={open} hasPassword={hasPassword} onClose={() => setOpen(null)} />}
      </Dialog>
    </Card>
  );
}

/** Typing the word and the password are both needed before either action can be sent. */
function AccountExit({ kind, hasPassword, onClose }: { kind: ExitKind; hasPassword: boolean; onClose: () => void }) {
  const saver = useSaver();
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const { title, explain, action } = EXITS[kind];
  const ready = typed === kind && (!hasPassword || password.length > 0);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready) return;
    const body = JSON.stringify({ confirmation: kind, ...(hasPassword ? { currentPassword: password } : {}) });
    const request = kind === "DEACTIVATE" ? () => apiClient("/auth/deactivate", { method: "POST", body }) : () => apiClient("/auth/me", { method: "DELETE", body });
    const ok = await saver.run(request, kind === "DELETE" ? "Your account has been deleted." : "Your account is deactivated.");
    if (ok) window.setTimeout(() => void endSession(kind === "DELETE" ? publicAppHref("/") : "/login"), 1200);
  }
  return (
    <VStack as="form" gap={4} onSubmit={(e: React.FormEvent) => void submit(e)}>
      <DialogHeader title={title} onOpenChange={onClose} hasDivider={false} />
      <Text as="p" color="secondary">{explain}</Text>
      <TextInput size="lg" width="100%" label={`Type ${kind} to confirm`} autoComplete="off" autoCapitalize="characters" value={typed} onChange={setTyped} />
      {hasPassword && <PasswordInput label="Your password" placeholder="Enter your password" autoComplete="current-password" value={password} onChange={setPassword} />}
      <Status message={saver.message} error={saver.error} />
      <HStack gap={2} justify="end"><Button size="lg" label="Cancel" onClick={onClose} /><Button size="lg" type="submit" variant="destructive" label={action} isDisabled={!ready} isLoading={saver.busy} /></HStack>
    </VStack>
  );
}

/** The skills shown on the profile, and the ones companies search by. */
function SkillsCard({ raw, data, onChanged }: { raw: RawProfile; data: AppData; onChanged: () => void }) {
  const saver = useSaver();
  const saved = raw.skills.map(s => s.id);
  const [chosen, setChosen] = useState(saved), [added, setAdded] = useState<SkillDto[]>([]);
  // A builder's own skill may no longer be in the catalogue, so theirs are listed too.
  const all = [...new Map([...raw.skills.map(s => ({ ...s, categoryId: raw.primarySkillCategoryId ?? "" }) as SkillDto), ...data.skills, ...added].map(s => [s.id, s])).values()];
  const isSame = chosen.length === saved.length && chosen.every(id => saved.includes(id));
  return (
    <Card title="Skills" description="Shown on your profile. Companies can search by them.">
      <form className="settings-form" aria-label="Skills" onSubmit={e => { e.preventDefault(); void saver.run(async () => { await setBuilderSkills(chosen); onChanged(); }, "Skills saved."); }}>
        <SkillPicker skills={all} categoryId={raw.primarySkillCategoryId} selectedIds={chosen} onChange={setChosen} onSkillCreated={skill => setAdded(old => [...old, skill])} max={30} label="Your skills" />
        <button className="btn" type="submit" disabled={saver.busy || isSame}>{saver.busy ? "Saving…" : "Save skills"}</button>
        <Status message={saver.message} error={saver.error} />
      </form>
    </Card>
  );
}

function ProfileSection({ raw, data, onChanged }: { raw: RawProfile; data: AppData; onChanged: () => void }) {
  const saver = useSaver();
  const resume = useSaver();
  const [form, setForm] = useState({ username: raw.username, headline: raw.headline ?? "", bio: raw.bio ?? "", location: raw.location ?? "", availability: raw.availability ?? "" });
  const [strength, setStrength] = useState<{ score: number; unmet: string[] } | null>(null);
  useEffect(() => { void getProfileStrength().then(setStrength).catch(() => setStrength(null)); }, [raw]);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(old => ({ ...old, [key]: value }));
  return (
    <>
      <Card title="Public profile">
        <form className="settings-form" onSubmit={e => { e.preventDefault(); void saver.run(async () => { await apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify({ username: form.username, headline: form.headline, bio: form.bio, location: form.location, availability: form.availability || null }) }); onChanged(); }, "Profile saved."); }}>
          <label className="field"><span>Username</span><input className="input" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_-]+" value={form.username} onChange={e => set("username", e.target.value)} /></label>
          <label className="field"><span>Headline</span><input className="input" maxLength={100} value={form.headline} onChange={e => set("headline", e.target.value)} /></label>
          <label className="field"><span>About you</span><textarea className="textarea" maxLength={1000} value={form.bio} onChange={e => set("bio", e.target.value)} /></label>
          <label className="field"><span>Location</span><input className="input" maxLength={100} value={form.location} onChange={e => set("location", e.target.value)} /></label>

          <fieldset className="settings-fieldset">
            <legend>Hiring details</legend>
            <label className="field"><span>Availability</span>
              <select className="input" value={form.availability} onChange={e => set("availability", e.target.value as typeof form.availability)}>
                <option value="">Not specified</option>
                <option value="OPEN_TO_WORK">Open to work</option>
                <option value="OPEN_TO_OFFERS">Open to offers</option>
                <option value="NOT_AVAILABLE">Not available</option>
              </select>
              <small>Anyone who can open your profile sees this, and anyone can filter public proofs by it.</small>
            </label>
          </fieldset>

          <button className="btn" type="submit" disabled={saver.busy}>{saver.busy ? "Saving…" : "Save profile"}</button>
          <Status message={saver.message} error={saver.error} />
        </form>
      </Card>
      <SkillsCard raw={raw} data={data} onChanged={onChanged} />
      <Card title="Resume" description="Shown to companies you apply to.">
        <input type="file" aria-label="Upload resume" accept=".pdf,.doc,.docx" disabled={resume.busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void resume.run(async () => { await uploadResume(file); onChanged(); }, "Resume uploaded."); }} />
        <Status message={resume.message} error={resume.error} />
      </Card>
      {strength && <Card title="Profile strength"><ProgressBar value={strength.score} label="Profile complete" hasValueLabel /></Card>}
    </>
  );
}

function NotificationsSection() {
  const saver = useSaver();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => { apiClient("/notification-preferences").then(r => setPrefs(r.data)).catch(e => setLoadError(friendly(e))); }, []);
  if (loadError) return <p role="alert" className="settings-error">{loadError}</p>;
  if (!prefs) return <FormSkeleton fields={4} label="Loading notification settings" />;
  const toggle = (key: keyof Prefs, label: string, hint: string) => (
    <label className="settings-check" key={key}><input type="checkbox" checked={prefs[key]} onChange={e => setPrefs({ ...prefs, [key]: e.target.checked })} /><span><strong>{label}</strong><small>{hint}</small></span></label>
  );
  return (
    <Card title="Notifications" description="Choose what we tell you about. Everything appears in your notification bell; email is optional.">
      <form className="settings-form" onSubmit={e => { e.preventDefault(); void saver.run(() => apiClient("/notification-preferences", { method: "PATCH", body: JSON.stringify(prefs) }), "Notification settings saved."); }}>
        {toggle("applications", "Application updates", "When a company moves your application to a new stage, or invites you to apply.")}
        {toggle("messages", "New messages", "When a company or builder sends you a message.")}
        {toggle("challenges", "Challenge activity", "Reminders before a deadline, challenge openings and published results.")}
        {toggle("email", "Also send these by email", "Turn off to keep notifications in the app only.")}
        <button className="btn" type="submit" disabled={saver.busy}>{saver.busy ? "Saving…" : "Save notifications"}</button>
        <Status message={saver.message} error={saver.error} />
      </form>
    </Card>
  );
}

function PrivacySection({ raw, onChanged }: { raw: RawProfile; onChanged: () => void }) {
  const saver = useSaver();
  return (
    <>
      <VisibilityCard raw={raw} onChanged={onChanged} />
      <Card title="Your proofs" description="Each proof has its own setting: Public, Unlisted (link only) or Private." action={<Button size="lg" label="Review your proofs" href="/user/proofs" />} />
      <Card title="Devices" description="If you used a shared computer, end every session."
        action={<Button size="lg" label="Sign out on all devices" isLoading={saver.busy} onClick={() => void saver.run(async () => { await apiClient("/auth/logout-all", { method: "POST" }); window.setTimeout(() => void endSession("/login"), 800); }, "Signed out everywhere. Redirecting…")} />}>
        <Status message={saver.message} error={saver.error} />
      </Card>
    </>
  );
}

function PreferencesSection({ raw, onChanged }: { raw: RawProfile; onChanged: () => void }) {
  const saver = useSaver();
  const [categories, setCategories] = useState<Category[]>([]);
  const [selected, setSelected] = useState(raw.primarySkillCategoryId ?? "");
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    apiClient("/skill-categories?limit=100").then(r => {
      const all = r.data as Category[];
      const core = all.filter(c => ["marketing", "finance", "programming"].includes(c.slug));
      setCategories(core.length ? core : all);
    }).catch(e => setLoadError(friendly(e)));
  }, []);
  return (
    <Card title="Your domain" description="Build The Proof launches in marketing, finance and programming. Your domain shapes the challenges and opportunities we surface first.">
      {loadError && <p role="alert" className="settings-error">{loadError}</p>}
      <form className="settings-form" onSubmit={e => { e.preventDefault(); void saver.run(async () => { await apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify({ primarySkillCategoryId: selected }) }); onChanged(); }, "Domain saved."); }}>
        <label className="field"><span>Primary domain</span>
          <select className="input" value={selected} required onChange={e => setSelected(e.target.value)}>
            <option value="" disabled>Choose a domain</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button className="btn" type="submit" disabled={saver.busy || !selected || selected === (raw.primarySkillCategoryId ?? "")}>{saver.busy ? "Saving…" : "Save domain"}</button>
        <Status message={saver.message} error={saver.error} />
      </form>
    </Card>
  );
}

function ConnectedSection({ me }: { me: Me }) {
  return (
    <Card title="Connected accounts" description="The ways you can sign in to this account.">
      <ul className="settings-summary">
        <li><strong>Email and password</strong><span>{me.signInMethods.password ? `Active for ${me.email}.` : "Not set up. You sign in with Google."}</span></li>
        <li><strong>Google</strong><span>{me.signInMethods.google ? "Connected. You can sign in with Google using this email." : `Not connected. Sign in once with Google using ${me.email} and it links automatically.`}</span></li>
      </ul>
      <GithubCard />
    </Card>
  );
}

/** Not a way to sign in: a read-only grant used to import repositories as proofs. */
function GithubCard() {
  const saver = useSaver();
  const [status, setStatus] = useState<GithubStatus | null>(null);
  useEffect(() => { getGithubStatus().then(setStatus).catch(() => setStatus(null)); }, []);
  if (!status || !status.configured) return null;
  return (
    <div className="settings-github">
      <h3>GitHub</h3>
      <p className="subtle">{status.connected ? <>Connected as <strong>@{status.login}</strong>. Used only to read repositories you choose to import as proofs.</> : "Connect GitHub to build a proof from one of your repositories, including private ones."}</p>
      {status.connected ? (
        <button type="button" className="btn btn-secondary" disabled={saver.busy} onClick={() => void saver.run(async () => { await disconnectGithub(); setStatus({ ...status, connected: false, login: null, avatarUrl: null }); }, "GitHub disconnected.")}>{saver.busy ? "Disconnecting…" : "Disconnect GitHub"}</button>
      ) : (
        <button type="button" className="btn" disabled={saver.busy} onClick={() => void saver.run(() => connectGithub("/user/settings?section=connected"), "Opening GitHub…")}>Connect GitHub</button>
      )}
      <Status message={saver.message} error={saver.error} />
    </div>
  );
}

function HelpSection() {
  return (
    <Card title="Help and support" description="Questions about your account, a proof or a company? We read every message.">
      <ul className="settings-summary">
        <li><strong>Contact the team</strong><span><Link href={publicAppHref("/contact")}>Send us a message</Link></span></li>
        <li><strong>How Build The Proof works</strong><span><Link href={publicAppHref("/how-it-works")}>Read the guide</Link></span></li>
        <li><strong>Report a problem with content</strong><span>Use Contact and include the link to the proof, challenge or message.</span></li>
      </ul>
    </Card>
  );
}
