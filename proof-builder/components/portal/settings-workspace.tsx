/* eslint-disable @next/next/no-img-element -- The avatar is served from a signed URL. */
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiClient, logout } from "@/lib/api/client";
import { publicAppHref } from "@/lib/role-apps";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH, passwordProblem } from "@/lib/password-rule";
import { getProfileStrength, removeAvatar, uploadAvatar, uploadResume } from "@/lib/data";
import { PageHeader, ProgressBar } from "@/components/common";
import type { User } from "@/types";
import { TwoFactorCard } from "./two-factor-card";
import { EmailChangeCard } from "./email-change-card";

type SectionId = "account" | "profile" | "notifications" | "privacy" | "preferences" | "connected" | "help";
const SECTIONS: { id: SectionId; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "profile", label: "Profile" },
  { id: "notifications", label: "Notifications" },
  { id: "privacy", label: "Privacy and visibility" },
  { id: "preferences", label: "Preferences" },
  { id: "connected", label: "Connected accounts" },
  { id: "help", label: "Help and support" },
];

type Visibility = "PUBLIC" | "COMPANY_ONLY" | "PRIVATE";
type Me = { id: string; email: string; displayName: string; signInMethods: { password: boolean; google: boolean }; twoFactorEnabled?: boolean };
type RawProfile = {
  username: string; headline: string | null; bio: string | null; location: string | null; phone: string | null;
  visibility: Visibility; showEmail: boolean; showPhone: boolean; allowMessages: boolean; primarySkillCategoryId: string | null;
  availability: "OPEN_TO_WORK" | "OPEN_TO_OFFERS" | "NOT_AVAILABLE" | null; hourlyRate: number | null;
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

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="card card-pad settings-card"><h2>{title}</h2>{description && <p className="subtle">{description}</p>}{children}</section>;
}

async function endSession(to: string) {
  try { await logout(); } catch { /* The server already revoked the session; leave anyway. */ }
  window.location.assign(to);
}

export function SettingsWorkspace({ profile }: { profile: User }) {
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
    <div className="page-stack settings-page">
      <PageHeader eyebrow="Settings" title="Your account and preferences" description="Manage how you sign in, what people can see and how we contact you." />
      {error && <p role="alert" className="settings-error">{error} <button type="button" className="btn btn-secondary" onClick={reload}>Try again</button></p>}
      <div className="settings-layout">
        <nav aria-label="Settings sections" className="settings-nav">
          {SECTIONS.map(s => (
            <button key={s.id} type="button" aria-current={section === s.id ? "page" : undefined} onClick={() => choose(s.id)}>{s.label}</button>
          ))}
        </nav>
        <div className="settings-content">
          {!me || !raw ? (!error && <p role="status" className="subtle">Loading your settings…</p>) : (
            <>
              {section === "account" && <AccountSection me={me} raw={raw} profile={profile} onChanged={reload} />}
              {section === "profile" && <ProfileSection raw={raw} onChanged={reload} />}
              {section === "notifications" && <NotificationsSection />}
              {section === "privacy" && <PrivacySection raw={raw} onEdit={() => choose("profile")} />}
              {section === "preferences" && <PreferencesSection raw={raw} onChanged={reload} />}
              {section === "connected" && <ConnectedSection me={me} />}
              {section === "help" && <HelpSection />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AccountSection({ me, raw, profile, onChanged }: { me: Me; raw: RawProfile; profile: User; onChanged: () => void }) {
  const photo = useSaver();
  const name = useSaver();
  const phone = useSaver();
  const password = useSaver();
  const [avatar, setAvatar] = useState(profile.avatarUrl ?? null);
  const [displayName, setDisplayName] = useState(me.displayName);
  const [phoneValue, setPhoneValue] = useState(raw.phone ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (next !== confirm) { password.setError("The new passwords do not match."); password.setMessage(""); return; }
    const problem = passwordProblem(next);
    if (problem) { password.setError(problem); password.setMessage(""); return; }
    const done = await password.run(() => apiClient("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: current, newPassword: next }) }), "Password changed. Signing you out so you can sign in again…");
    if (done) window.setTimeout(() => void endSession("/login"), 1200);
  }

  return (
    <>
      <Card title="Photo">
        <div className="settings-photo">
          <span className="avatar avatar-lg">{avatar ? <img src={avatar} alt="Your profile" /> : profile.initials}</span>
          <div className="settings-row-stack">
            <input type="file" aria-label="Upload profile photo" accept="image/png,image/jpeg,image/webp" disabled={photo.busy}
              onChange={e => {
                const file = e.target.files?.[0]; e.target.value = "";
                if (file) void photo.run(async () => { const r = await uploadAvatar(file); setAvatar(r.data.url); }, "Photo updated.");
              }} />
            <small>PNG, JPEG or WebP, up to 2 MB.</small>
            {avatar && <button type="button" className="btn btn-secondary" disabled={photo.busy} onClick={() => void photo.run(async () => { await removeAvatar(); setAvatar(null); }, "Photo removed.")}>Remove photo</button>}
          </div>
        </div>
        <Status message={photo.message} error={photo.error} />
      </Card>

      <Card title="Name and contact">
        <form className="settings-form" onSubmit={e => { e.preventDefault(); void name.run(async () => { await apiClient("/auth/me", { method: "PATCH", body: JSON.stringify({ displayName }) }); onChanged(); }, "Name saved. It will update across the app on your next page load."); }}>
          <label className="field"><span>Full name</span><input className="input" value={displayName} minLength={2} maxLength={80} required onChange={e => setDisplayName(e.target.value)} /></label>
          <button className="btn" type="submit" disabled={name.busy || displayName.trim() === me.displayName}>{name.busy ? "Saving…" : "Save name"}</button>
          <Status message={name.message} error={name.error} />
        </form>
        <EmailChangeCard email={me.email} hasPassword={me.signInMethods.password} />
        <form className="settings-form" onSubmit={e => { e.preventDefault(); void phone.run(async () => { await apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify({ phone: phoneValue.trim() }) }); onChanged(); }, "Phone number saved."); }}>
          <label className="field"><span>Phone number</span><input className="input" type="tel" value={phoneValue} maxLength={20} onChange={e => setPhoneValue(e.target.value)} /></label>
          <button className="btn" type="submit" disabled={phone.busy || phoneValue.trim() === (raw.phone ?? "")}>{phone.busy ? "Saving…" : "Save phone"}</button>
          <Status message={phone.message} error={phone.error} />
        </form>
      </Card>

      <Card title="Password">
        {me.signInMethods.password ? (
          <form className="settings-form" onSubmit={e => void changePassword(e)}>
            <label className="field"><span>Current password</span><input className="input" type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} /></label>
            <label className="field"><span>New password</span><input className="input" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required value={next} onChange={e => setNext(e.target.value)} /></label>
            <label className="field"><span>Confirm new password</span><input className="input" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
            <small>{PASSWORD_HINT} Changing your password signs you out on every device.</small>
            <button className="btn" type="submit" disabled={password.busy}>{password.busy ? "Changing…" : "Change password"}</button>
            <Status message={password.message} error={password.error} />
          </form>
        ) : <p className="subtle">You sign in with Google, so there is no password to change here.</p>}
      </Card>

      <TwoFactorCard enabled={Boolean(me.twoFactorEnabled)} hasPassword={me.signInMethods.password} onChanged={onChanged} />

      <DangerZone hasPassword={me.signInMethods.password} />
    </>
  );
}

function DangerZone({ hasPassword }: { hasPassword: boolean }) {
  return (
    <Card title="Leave the platform" description="Pause your account, or remove it for good.">
      <AccountExit kind="DEACTIVATE" hasPassword={hasPassword} title="Deactivate account"
        explain="Your profile and proofs are hidden and you are signed out everywhere. Nothing is deleted: signing in again brings everything back."
        action="Deactivate my account" done="/login" />
      <AccountExit kind="DELETE" hasPassword={hasPassword} title="Delete account permanently"
        explain="Your name, contact details and every way to sign in are erased and your profile is removed. This cannot be undone. Company owners must transfer ownership first."
        action="Delete my account forever" done={publicAppHref("/")} danger />
    </Card>
  );
}

function AccountExit({ kind, hasPassword, title, explain, action, done, danger }: { kind: "DEACTIVATE" | "DELETE"; hasPassword: boolean; title: string; explain: string; action: string; done: string; danger?: boolean }) {
  const saver = useSaver();
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const ready = typed === kind && (!hasPassword || password.length > 0);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const request = kind === "DEACTIVATE"
      ? () => apiClient("/auth/deactivate", { method: "POST", body: JSON.stringify({ confirmation: kind, ...(hasPassword ? { currentPassword: password } : {}) }) })
      : () => apiClient("/auth/me", { method: "DELETE", body: JSON.stringify({ confirmation: kind, ...(hasPassword ? { currentPassword: password } : {}) }) });
    const ok = await saver.run(request, kind === "DELETE" ? "Your account has been deleted." : "Your account is deactivated.");
    if (ok) window.setTimeout(() => void endSession(done), 1200);
  }
  return (
    <details className={"settings-exit" + (danger ? " danger" : "")}>
      <summary>{title}</summary>
      <form className="settings-form" onSubmit={e => void submit(e)}>
        <p className="subtle">{explain}</p>
        <label className="field"><span>Type <strong>{kind}</strong> to confirm</span><input className="input" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} /></label>
        {hasPassword && <label className="field"><span>Your password</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>}
        <button type="submit" className={"btn" + (danger ? " btn-danger" : " btn-secondary")} disabled={!ready || saver.busy}>{saver.busy ? "Working…" : action}</button>
        <Status message={saver.message} error={saver.error} />
      </form>
    </details>
  );
}

function ProfileSection({ raw, onChanged }: { raw: RawProfile; onChanged: () => void }) {
  const saver = useSaver();
  const resume = useSaver();
  const [form, setForm] = useState({ username: raw.username, headline: raw.headline ?? "", bio: raw.bio ?? "", location: raw.location ?? "", visibility: raw.visibility, showEmail: raw.showEmail, showPhone: raw.showPhone, allowMessages: raw.allowMessages, availability: raw.availability ?? "", hourlyRate: raw.hourlyRate == null ? "" : String(raw.hourlyRate) });
  const [strength, setStrength] = useState<{ score: number; unmet: string[] } | null>(null);
  useEffect(() => { void getProfileStrength().then(setStrength).catch(() => setStrength(null)); }, [raw]);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(old => ({ ...old, [key]: value }));
  return (
    <>
      <Card title="Public profile">
        <form className="settings-form" onSubmit={e => { e.preventDefault(); void saver.run(async () => { await apiClient("/builder-profile", { method: "PATCH", body: JSON.stringify({ username: form.username, headline: form.headline, bio: form.bio, location: form.location, visibility: form.visibility, showEmail: form.showEmail, showPhone: form.showPhone, allowMessages: form.allowMessages, availability: form.availability || null, hourlyRate: form.hourlyRate.trim() === "" ? null : Number(form.hourlyRate) }) }); onChanged(); }, "Profile saved."); }}>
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
            </label>
            <label className="field"><span>Expected hourly rate (₹)</span><input className="input" type="number" min="0" max="1000000" step="50" value={form.hourlyRate} onChange={e => set("hourlyRate", e.target.value)} /><small>Only signed-in companies see this in Find Talent. It is not shown on your public profile.</small></label>
          </fieldset>

          <fieldset className="settings-fieldset">
            <legend>Who can see your profile</legend>
            <label className="field"><span>Profile visibility</span>
              <select className="input" value={form.visibility} onChange={e => set("visibility", e.target.value as Visibility)}>
                <option value="PUBLIC">Public: anyone can find your profile and public proofs</option>
                <option value="COMPANY_ONLY">Companies only: visible to signed-in company recruiters</option>
                <option value="PRIVATE">Private: hidden from search and talent lists</option>
              </select>
            </label>
            <label className="settings-check"><input type="checkbox" checked={form.showEmail} onChange={e => set("showEmail", e.target.checked)} /><span><strong>Show my email</strong><small>Visible on your profile to people who can see it.</small></span></label>
            <label className="settings-check"><input type="checkbox" checked={form.showPhone} onChange={e => set("showPhone", e.target.checked)} /><span><strong>Show my phone number</strong><small>Visible on your profile to people who can see it.</small></span></label>
            <label className="settings-check"><input type="checkbox" checked={form.allowMessages} onChange={e => set("allowMessages", e.target.checked)} /><span><strong>Allow messages</strong><small>Companies can start a conversation with you about roles and challenges. Turn it off and no one new can message you.</small></span></label>
          </fieldset>
          <button className="btn" type="submit" disabled={saver.busy}>{saver.busy ? "Saving…" : "Save profile"}</button>
          <Status message={saver.message} error={saver.error} />
        </form>
      </Card>
      <Card title="Resume" description="Shown to companies you apply to.">
        <input type="file" aria-label="Upload resume" accept=".pdf,.doc,.docx" disabled={resume.busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void resume.run(async () => { await uploadResume(file); onChanged(); }, "Resume uploaded."); }} />
        <Status message={resume.message} error={resume.error} />
      </Card>
      {strength && <Card title="Profile strength"><ProgressBar value={strength.score} label="Profile complete" /></Card>}
    </>
  );
}

function NotificationsSection() {
  const saver = useSaver();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => { apiClient("/notification-preferences").then(r => setPrefs(r.data)).catch(e => setLoadError(friendly(e))); }, []);
  if (loadError) return <p role="alert" className="settings-error">{loadError}</p>;
  if (!prefs) return <p role="status" className="subtle">Loading notification settings…</p>;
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

function PrivacySection({ raw, onEdit }: { raw: RawProfile; onEdit: () => void }) {
  const saver = useSaver();
  const visibilityText: Record<Visibility, string> = {
    PUBLIC: "Anyone can find your profile and your public proofs.",
    COMPANY_ONLY: "Only signed-in company recruiters can find your profile.",
    PRIVATE: "Your profile is hidden from search and talent lists.",
  };
  return (
    <>
      <Card title="Who can see what" description="A summary of your current choices.">
        <ul className="settings-summary">
          <li><strong>Profile</strong><span>{visibilityText[raw.visibility]}</span></li>
          <li><strong>Email</strong><span>{raw.showEmail ? "Shown on your profile." : "Hidden."}</span></li>
          <li><strong>Phone</strong><span>{raw.showPhone ? "Shown on your profile." : "Hidden."}</span></li>
          <li><strong>Messages</strong><span>{raw.allowMessages ? "Companies can message you." : "Nobody new can message you."}</span></li>
          <li><strong>Proofs</strong><span>Each proof has its own setting: Public, Unlisted (link only) or Private. <Link href="/user/proofs">Review your proofs</Link>.</span></li>
        </ul>
        <button type="button" className="btn btn-secondary" onClick={onEdit}>Change these settings</button>
      </Card>
      <Card title="Devices" description="If you used a shared computer, end every session.">
        <button type="button" className="btn btn-secondary" disabled={saver.busy} onClick={() => void saver.run(async () => { await apiClient("/auth/logout-all", { method: "POST" }); window.setTimeout(() => void endSession("/login"), 800); }, "Signed out everywhere. Redirecting…")}>Sign out on all devices</button>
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
    </Card>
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
