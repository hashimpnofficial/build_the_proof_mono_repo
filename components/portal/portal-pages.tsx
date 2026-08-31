"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Building2, Eye, MapPin, Plus, Save, Search, ShieldCheck, Trash2, UploadCloud, UserPlus, X } from "lucide-react";
import { EmptyState, MetricCard, PageHeader, StatusBadge, LoadingSkeleton } from "@/components/common";
import {
  createCompany,
  createInvite,
  createOffice,
  createOpportunity,
  emptyAppData,
  getStageCounts,
  publishOpportunity,
  closeOpportunity,
  archiveOpportunity,
  restoreOpportunity,
  duplicateOpportunity,
  listTalentProofs,
  rejectApplication,
  removeMember,
  revokeInvite,
  submitVerification,
  updateApplicationStage,
  updateCareerPage,
  updateCompany,
  updateMemberRole,
  updateOffice,
  deleteOffice,
  updateOpportunity,
  uploadCompanyLogo,
  uploadVerificationDocument,
  useAppData,
  useAuthProfile,
  getApplicantProfile,
  scheduleInterview,
  type CompanyFormInput,
  type OfficeFormInput,
  type OpportunityFormInput,
} from "@/lib/data";
import type { CompanyApplicationDto, OpportunityDto, PublicProofDto, StageCounts, CandidateProfileDto } from "@/types";
import { DataProfileProps, EmptyInline, Field, Panel, Textarea, Unknown } from "./shared";
import { publicAppHref } from "@/lib/role-apps";
import { LoginForm } from "@/components/auth/login-form";
import { WrongWorkspace } from "@/components/auth/auth-guard";
import { formatEnumLabel } from "@/lib/utils";

const OPPORTUNITY_TYPES = ["FULL_TIME", "PART_TIME", "INTERNSHIP", "APPRENTICESHIP", "FREELANCE", "CONTRACT", "CAMPUS", "GRADUATE", "REMOTE", "WALK_IN"];
const WORK_MODES = ["ON_SITE", "HYBRID", "REMOTE"];
const EXPERIENCE_LEVELS = ["INTERN", "ENTRY", "JUNIOR", "MID", "SENIOR", "LEAD"];
const COMPANY_ROLES = ["VIEWER", "HIRING_MANAGER", "RECRUITER", "ADMIN", "OWNER"];
const APPLICATION_STAGES = ["APPLIED", "PROOF_REVIEW", "QUALIFIED", "SHORTLISTED", "ASSESSMENT", "INTERVIEW", "OFFER", "HIRED", "REJECTED"];

export function PortalPage({ segments }: { segments: string[] }) {
  const authProfile = useAuthProfile();
  const appData = useAppData(authProfile.profile?.id ?? null);
  const page = segments[0] || "dashboard";
  if (authProfile.loading) return <LoadingSkeleton />;
  if (!authProfile.profile) return <LoginForm/>;
  if (authProfile.profile.role !== "company") return <WrongWorkspace role={authProfile.profile.role || "unknown"} expected="company"/>;
  const profile = authProfile.profile;
  if (appData.loading) return <EmptyState title="Loading your workspace" description="Fetching the latest data." />;
  if (appData.error) return <EmptyState title="Couldn't load your workspace" description={appData.error} />;
  const data = appData.data || emptyAppData;

  if (!data.company) return <CreateCompanyPage/>;

  if (page === "dashboard") return <CompanyDashboard data={data} profile={profile}/>;
  if (page === "talent") return <TalentPage data={data} profile={profile}/>;
  if (page === "profile") return <CompanyProfilePage data={data} profile={profile}/>;
  if (page === "offices") return <OfficesPage data={data} profile={profile}/>;
  if (page === "team") return <TeamPage data={data} profile={profile}/>;
  if (page === "verification") return <VerificationPage data={data} profile={profile}/>;
  if (page === "opportunities" && segments[1] === "new") return <OpportunityForm data={data} profile={profile}/>;
  if (page === "opportunities" && segments.length === 1) return <OpportunitiesPage data={data} profile={profile}/>;
  if (page === "opportunities" && segments[1]) return <OpportunityDetailPage id={segments[1]} data={data} profile={profile}/>;
  if (page === "applications") return <ApplicationsPage data={data} profile={profile}/>;
  return <Unknown/>;
}

function CreateCompanyPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const input: CompanyFormInput = {
        legalName: String(form.get("legalName")),
        displayName: String(form.get("displayName")),
        description: String(form.get("description") || "") || undefined,
        website: String(form.get("website") || "") || undefined,
      };
      await createCompany(input);
      router.refresh();
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create your company.");
      setBusy(false);
    }
  }

  return <>
    <PageHeader eyebrow="Get started" title="Create your company" description="Set up your organisation before posting opportunities or building a team."/>
    <form className="card card-pad form-grid" onSubmit={handleSubmit} style={{ maxWidth: 640 }}>
      <Field name="legalName" label="Legal name"/>
      <Field name="displayName" label="Display name"/>
      <Field name="website" label="Website (https://...)" required={false}/>
      <Textarea name="description" label="Description" placeholder="What does your company do?" required={false}/>
      {message && <p className="badge badge-danger field-full">{message}</p>}
      <div className="field-full actions"><button className="btn" type="submit" disabled={busy}>{busy ? "Creating…" : "Create company"}</button></div>
    </form>
  </>;
}

function CompanyDashboard({ data }: DataProfileProps) {
  const company = data.company!;
  const published = data.opportunities.filter((o) => o.status === "PUBLISHED");
  return <>
    <PageHeader eyebrow="Company workspace" title={company.displayName} description="Your opportunities, team, and hiring pipeline in one place."/>
    <div className="stats-grid">
      <MetricCard label="Opportunities" value={String(data.opportunities.length)} detail={`${published.length} published`} icon={Building2}/>
      <MetricCard label="Applications" value={String(data.applications.length)} icon={UserPlus}/>
      <MetricCard label="Team members" value={String(data.members.length)} icon={UserPlus}/>
      <MetricCard label="Verification" value={formatEnumLabel(company.verificationStatus)} icon={ShieldCheck}/>
    </div>
    <div className="dashboard-grid">
      <Panel title="Recent opportunities" action={<Link className="tiny strong" href="/company/opportunities">View all</Link>}>
        <div className="data-wrap">
          <table className="data-table">
            <thead><tr><th>Title</th><th>Status</th><th>Applications</th><th></th></tr></thead>
            <tbody>{data.opportunities.slice(0, 5).map((o) => <tr key={o.id}>
              <td><strong>{o.title}</strong></td>
              <td><StatusBadge value={o.status}/></td>
              <td>{o.applicationCount}</td>
              <td><Link className="btn btn-secondary btn-sm" href={`/company/opportunities/${o.id}`}>Open</Link></td>
            </tr>)}</tbody>
          </table>
        </div>
        <EmptyInline items={data.opportunities} text="No opportunities yet."/>
      </Panel>
    </div>
  </>;
}

function CompanyProfilePage({ data }: DataProfileProps) {
  const company = data.company!;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await updateCompany(company.id, {
        legalName: String(form.get("legalName")),
        displayName: String(form.get("displayName")),
        description: String(form.get("description") || "") || undefined,
        website: String(form.get("website") || "") || undefined,
        brandColor: String(form.get("brandColor") || "") || undefined,
      });
      setMessage("Profile saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save your profile.");
    } finally { setBusy(false); }
  }

  async function handleLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await uploadCompanyLogo(company.id, file);
      setMessage("Logo uploaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Logo upload failed.");
    }
  }

  async function handleCareerPage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await updateCareerPage(company.id, {
        careerHeadline: String(form.get("careerHeadline") || "") || undefined,
        careerAbout: String(form.get("careerAbout") || "") || undefined,
        isCareerPageLive: form.get("isCareerPageLive") === "on",
      });
      setMessage("Career page saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the career page.");
    }
  }

  return <>
    <PageHeader eyebrow="Profile" title="Company profile" description="Branding and public details for your company."/>
    <div className="detail-grid">
      <form className="card card-pad form-grid" onSubmit={handleSubmit}>
        <div className="field field-full">
          <div className="person"><span className="avatar avatar-lg">{company.displayName.slice(0, 2).toUpperCase()}</span><div><strong>{company.displayName}</strong><div className="tiny">@{company.slug}</div></div></div>
        </div>
        <Field name="legalName" label="Legal name" value={company.legalName}/>
        <Field name="displayName" label="Display name" value={company.displayName}/>
        <Field name="website" label="Website" value={company.website ?? ""} required={false}/>
        <Field name="brandColor" label="Brand color (#hex)" value={company.brandColor ?? ""} required={false}/>
        <Textarea name="description" label="Description" placeholder="What does your company do?" defaultValue={company.description ?? ""} required={false}/>
        <div className="field field-full">
          <label>Logo</label>
          <label className="btn btn-secondary" style={{ cursor: "pointer", width: "fit-content" }}><UploadCloud size={16}/> Upload logo<input type="file" accept="image/*" hidden onChange={handleLogo}/></label>
        </div>
        {message && <p className="badge badge-success field-full">{message}</p>}
        <div className="field field-full"><button className="btn" type="submit" disabled={busy}><Save size={16}/> {busy ? "Saving…" : "Save profile"}</button></div>
      </form>
      <aside className="stack">
        <Panel title="Career page">
          <form className="form-grid" onSubmit={handleCareerPage}>
            <Field name="careerHeadline" label="Headline" value={company.careerHeadline ?? ""} required={false}/>
            <Textarea name="careerAbout" label="About" placeholder="What's it like to work here?" defaultValue={company.careerAbout ?? ""} required={false}/>
            <div className="field field-full"><label><input type="checkbox" name="isCareerPageLive" defaultChecked={company.isCareerPageLive}/> Career page is live</label></div>
            <div className="field-full actions"><button className="btn btn-secondary" type="submit">Save career page</button></div>
          </form>
        </Panel>
      </aside>
    </div>
  </>;
}

function OfficesPage({ data }: DataProfileProps) {
  const company = data.company!;
  const [offices, setOffices] = useState(data.offices);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input: OfficeFormInput = {
      label: String(form.get("label")),
      addressLine1: String(form.get("addressLine1")),
      city: String(form.get("city")),
      country: String(form.get("country")),
      isPrimary: form.get("isPrimary") === "on",
    };
    try {
      const office = await createOffice(company.id, input);
      setOffices((prev) => [...prev, office]);
      setShowForm(false);
      event.currentTarget.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add this office.");
    }
  }

  async function handleSetPrimary(officeId: string) {
    try {
      await updateOffice(company.id, officeId, { isPrimary: true });
      setOffices((prev) => prev.map((o) => ({ ...o, isPrimary: o.id === officeId })));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update this office.");
    }
  }

  async function handleDelete(officeId: string) {
    try {
      await deleteOffice(company.id, officeId);
      setOffices((prev) => prev.filter((o) => o.id !== officeId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete this office — it may be referenced by an opportunity.");
    }
  }

  return <>
    <PageHeader eyebrow="Locations" title="Offices" description="Where your team and opportunities are based." actions={<button className="btn" onClick={() => setShowForm((v) => !v)}><Plus size={16}/> Add office</button>}/>
    {message && <p className="badge badge-danger">{message}</p>}
    {showForm && <form className="card card-pad form-grid" onSubmit={handleAdd} style={{ marginBottom: 20 }}>
      <Field name="label" label="Label" placeholder="HQ, Remote hub..."/>
      <Field name="addressLine1" label="Address"/>
      <Field name="city" label="City"/>
      <Field name="country" label="Country code (e.g. US)"/>
      <div className="field field-full"><label><input type="checkbox" name="isPrimary"/> Set as primary office</label></div>
      <div className="field-full actions"><button className="btn" type="submit">Save office</button></div>
    </form>}
    <div className="grid grid-3">{offices.map((office) => <div className="card card-pad" key={office.id}>
      <div className="program-card-top"><span className="icon-box"><MapPin size={18}/></span>{office.isPrimary && <StatusBadge value="Primary"/>}</div>
      <h3 style={{ marginTop: 14 }}>{office.label}</h3>
      <p className="subtle">{office.addressLine1}, {office.city}, {office.country}</p>
      <div className="actions" style={{ marginTop: 14 }}>
        {!office.isPrimary && <button className="btn btn-secondary btn-sm" onClick={() => handleSetPrimary(office.id)}>Set primary</button>}
        <button className="btn btn-secondary btn-sm" onClick={() => handleDelete(office.id)}><Trash2 size={14}/> Delete</button>
      </div>
    </div>)}</div>
    <EmptyInline items={offices} text="No offices added yet."/>
  </>;
}

function TeamPage({ data }: DataProfileProps) {
  const company = data.company!;
  const [members, setMembers] = useState(data.members);
  const [invites, setInvites] = useState(data.invites);
  const [message, setMessage] = useState("");

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const invite = await createInvite(company.id, String(form.get("email")), String(form.get("role")));
      setInvites((prev) => [...prev, invite]);
      event.currentTarget.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send this invite.");
    }
  }

  async function handleRoleChange(memberId: string, role: string) {
    try {
      const updated = await updateMemberRole(company.id, memberId, role);
      setMembers((prev) => prev.map((m) => (m.id === memberId ? updated : m)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not change this member's role.");
    }
  }

  async function handleRemove(memberId: string) {
    try {
      await removeMember(company.id, memberId);
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove this member.");
    }
  }

  async function handleRevoke(inviteId: string) {
    try {
      await revokeInvite(company.id, inviteId);
      setInvites((prev) => prev.filter((i) => i.id !== inviteId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not revoke this invite.");
    }
  }

  return <>
    <PageHeader eyebrow="Team" title="Team & invites" description="Manage who has access to this workspace."/>
    {message && <p className="badge badge-danger">{message}</p>}
    <div className="detail-grid">
      <div className="stack">
        <Panel title="Members">
          <div className="data-wrap"><table className="data-table">
            <thead><tr><th>Name</th><th>Role</th><th></th></tr></thead>
            <tbody>{members.map((m) => <tr key={m.id}>
              <td><strong>{m.user.displayName}</strong><div className="tiny">{m.user.email}</div></td>
              <td><select className="select" value={m.role} onChange={(e) => handleRoleChange(m.id, e.target.value)} disabled={m.role === "OWNER"}>{COMPANY_ROLES.map((r) => <option key={r} value={r}>{formatEnumLabel(r)}</option>)}</select></td>
              <td>{m.role !== "OWNER" && <button className="btn btn-secondary btn-sm" onClick={() => handleRemove(m.id)}>Remove</button>}</td>
            </tr>)}</tbody>
          </table></div>
        </Panel>
      </div>
      <aside className="stack">
        <Panel title="Invite a teammate">
          <form className="form-grid" onSubmit={handleInvite}>
            <Field name="email" label="Email" type="email"/>
            <div className="field"><label>Role</label><select className="select" name="role" defaultValue="VIEWER">{COMPANY_ROLES.filter((r) => r !== "OWNER").map((r) => <option key={r} value={r}>{formatEnumLabel(r)}</option>)}</select></div>
            <div className="field-full actions"><button className="btn" type="submit"><UserPlus size={16}/> Send invite</button></div>
          </form>
        </Panel>
        <Panel title="Pending invites">
          {invites.filter((i) => i.status === "PENDING").map((invite) => <div className="list-row" key={invite.id}>
            <div><strong style={{ fontSize: 13 }}>{invite.email}</strong><div className="tiny">{formatEnumLabel(invite.role)}</div></div>
            <button className="btn btn-secondary btn-sm" onClick={() => handleRevoke(invite.id)}><X size={14}/></button>
          </div>)}
          <EmptyInline items={invites.filter((i) => i.status === "PENDING")} text="No pending invites."/>
        </Panel>
      </aside>
    </div>
  </>;
}

function VerificationPage({ data }: DataProfileProps) {
  const company = data.company!;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(company.verificationStatus);
  const [documentCount, setDocumentCount] = useState(0);

  async function handleDocument(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setMessage("");
    try {
      await uploadVerificationDocument(company.id, file);
      setDocumentCount((c) => c + 1);
      setMessage("Document uploaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally { setBusy(false); }
  }

  async function handleSubmit() {
    setBusy(true); setMessage("");
    try {
      await submitVerification(company.id);
      setStatus("PENDING");
      setMessage("Submitted for verification.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit for verification. Make sure your legal name, website, an office, and at least one document are all in place.");
    } finally { setBusy(false); }
  }

  return <>
    <PageHeader eyebrow="Trust" title="Company verification" description="Verified companies unlock public opportunity listings and career pages."/>
    <div className="detail-grid">
      <div className="stack">
        <Panel title="Status">
          <StatusBadge value={status}/>
          {message && <p className="badge badge-success" style={{ marginTop: 12 }}>{message}</p>}
        </Panel>
        <Panel title="Verification documents">
          <label className="btn btn-secondary" style={{ cursor: "pointer", width: "fit-content" }}><UploadCloud size={16}/> Upload document<input type="file" accept=".pdf,.png,.jpg,.jpeg" hidden onChange={handleDocument}/></label>
          <p className="tiny" style={{ marginTop: 10 }}>{documentCount} document(s) uploaded this session.</p>
        </Panel>
      </div>
      <aside>
        <Panel title="Ready to submit?">
          <p className="subtle">You&apos;ll need a legal name, website, at least one office, and one uploaded document.</p>
          <button className="btn" disabled={busy || status === "PENDING" || status === "VERIFIED"} onClick={handleSubmit}><ShieldCheck size={16}/> {busy ? "Submitting…" : "Submit for verification"}</button>
        </Panel>
      </aside>
    </div>
  </>;
}

function OpportunitiesPage({ data }: DataProfileProps) {
  const [statusFilter, setStatusFilter] = useState("All");
  const statuses = ["All", "DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"];
  const filtered = data.opportunities.filter((o) => statusFilter === "All" || o.status === statusFilter);

  return <>
    <PageHeader eyebrow="Hiring" title="Opportunities" description="Roles you're hiring for." actions={<Link className="btn" href="/company/opportunities/new"><Plus size={16}/> New opportunity</Link>}/>
    <div className="filters"><select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>{statuses.map((s) => <option key={s} value={s}>{s === "All" ? "All" : formatEnumLabel(s)}</option>)}</select></div>
    <div className="data-wrap"><table className="data-table">
      <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Applications</th><th></th></tr></thead>
      <tbody>{filtered.map((o) => <tr key={o.id}>
        <td><strong>{o.title}</strong></td>
        <td>{formatEnumLabel(o.type)}</td>
        <td><StatusBadge value={o.status}/></td>
        <td>{o.applicationCount}</td>
        <td><Link className="btn btn-secondary btn-sm" href={`/company/opportunities/${o.id}`}>Open</Link></td>
      </tr>)}</tbody>
    </table></div>
    <EmptyInline items={filtered} text="No opportunities match this filter."/>
  </>;
}

function OpportunityForm({ data }: DataProfileProps) {
  const router = useRouter();
  const company = data.company!;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [skillIds, setSkillIds] = useState<string[]>([]);
  const [officeId, setOfficeId] = useState("");

  function toggleSkill(id: string) {
    setSkillIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const input: OpportunityFormInput = {
        title: String(form.get("title")),
        description: String(form.get("description") || "") || undefined,
        type: String(form.get("type")),
        workMode: String(form.get("workMode")),
        experienceLevel: String(form.get("experienceLevel")),
        officeId: officeId || undefined,
        locationText: String(form.get("locationText") || "") || undefined,
        skills: skillIds.map((id) => ({ skillId: id, isRequired: true })),
      };
      const opportunity = await createOpportunity(company.id, input);
      router.push(`/company/opportunities/${opportunity.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create this opportunity.");
    } finally { setBusy(false); }
  }

  return <>
    <PageHeader eyebrow="Hiring" title="New opportunity" description="Describe the role you're hiring for."/>
    <form className="card card-pad form-grid" onSubmit={handleSubmit}>
      <Field name="title" label="Title"/>
      <div className="field"><label>Type</label><select className="select" name="type" defaultValue="FULL_TIME">{OPPORTUNITY_TYPES.map((t) => <option key={t} value={t}>{formatEnumLabel(t)}</option>)}</select></div>
      <div className="field"><label>Work mode</label><select className="select" name="workMode" defaultValue="REMOTE">{WORK_MODES.map((t) => <option key={t} value={t}>{formatEnumLabel(t)}</option>)}</select></div>
      <div className="field"><label>Experience level</label><select className="select" name="experienceLevel" defaultValue="MID">{EXPERIENCE_LEVELS.map((t) => <option key={t} value={t}>{formatEnumLabel(t)}</option>)}</select></div>
      <div className="field"><label>Office</label><select className="select" value={officeId} onChange={(e) => setOfficeId(e.target.value)}><option value="">No office (remote)</option>{data.offices.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
      <Field name="locationText" label="Location text" placeholder="Remote (US timezones)" required={false}/>
      <Textarea name="description" label="Description" placeholder="What will this person do?" required={false}/>
      <div className="field field-full">
        <label>Required skills</label>
        <div className="tag-row">{data.skills.map((s) => <button type="button" key={s.id} className={`tag ${skillIds.includes(s.id) ? "tag-active" : ""}`} onClick={() => toggleSkill(s.id)}>{s.name}</button>)}</div>
      </div>
      {message && <p className="badge badge-danger field-full">{message}</p>}
      <div className="field-full actions"><button className="btn" type="submit" disabled={busy}><Save size={16}/> {busy ? "Saving…" : "Save as draft"}</button></div>
    </form>
  </>;
}

function OpportunityDetailPage({ id, data }: { id: string } & DataProfileProps) {
  const [opportunity, setOpportunity] = useState<OpportunityDto | undefined>(data.opportunities.find((o) => o.id === id));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  if (!opportunity) return <Unknown/>;
  const editable = opportunity.status === "DRAFT";

  async function runAction(action: (id: string) => Promise<OpportunityDto>) {
    setBusy(true); setMessage("");
    try {
      setOpportunity(await action(opportunity!.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed.");
    } finally { setBusy(false); }
  }

  async function saveEdits(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const form = new FormData(event.currentTarget);
      const updated = await updateOpportunity(opportunity!.id, {
        title: String(form.get("title")),
        description: String(form.get("description") || "") || undefined,
      });
      setOpportunity(updated);
      setEditing(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save your changes.");
    } finally { setBusy(false); }
  }

  return <>
    <PageHeader
      eyebrow="Opportunity"
      title={opportunity.title}
      description={`${formatEnumLabel(opportunity.type)} · ${formatEnumLabel(opportunity.workMode)}`}
      actions={<>
        {editable && !editing && <button className="btn btn-secondary" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
        {opportunity.status === "DRAFT" && <button className="btn" disabled={busy} onClick={() => runAction(publishOpportunity)}>Publish</button>}
        {opportunity.status === "PUBLISHED" && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(closeOpportunity)}>Close</button>}
        {(opportunity.status === "PUBLISHED" || opportunity.status === "CLOSED") && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(archiveOpportunity)}>Archive</button>}
        {opportunity.status === "ARCHIVED" && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(restoreOpportunity)}>Restore</button>}
        <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(duplicateOpportunity)}>Duplicate</button>
      </>}
    />
    {message && <p className="badge badge-danger">{message}</p>}
    <div className="detail-grid">
      <div className="stack">
        <Panel title="Overview" action={editable && editing && <button type="button" className="tiny strong" onClick={() => setEditing(false)}>Cancel</button>}>
          {editing ? <form className="form-grid" onSubmit={saveEdits}>
            <Field name="title" label="Title" value={opportunity.title}/>
            <Textarea name="description" label="Description" placeholder="What will this person do?" defaultValue={opportunity.description ?? ""} required={false}/>
            <div className="field-full actions"><button className="btn" type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
          </form> : <>
            <p className="subtle">{opportunity.description || "No description yet."}</p>
            <div className="tag-row">{opportunity.skills.map((s) => <span className="tag" key={s.skill.id}>{s.skill.name}</span>)}</div>
          </>}
        </Panel>
      </div>
      <aside>
        <Panel title="Status"><StatusBadge value={opportunity.status}/><p className="tiny" style={{ marginTop: 10 }}>{opportunity.applicationCount} application(s)</p></Panel>
      </aside>
    </div>
  </>;
}

function ApplicationsPage({ data }: DataProfileProps) {
  const company = data.company!;
  const [applications, setApplications] = useState<CompanyApplicationDto[]>(data.applications);
  const [message, setMessage] = useState("");
  const [stageCounts, setStageCounts] = useState<StageCounts | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getStageCounts(company.id)
      .then((counts) => { if (!cancelled) setStageCounts(counts); })
      .catch(() => { if (!cancelled) setStageCounts(null); });
    return () => { cancelled = true; };
  }, [company.id]);

  async function handleStageChange(app: CompanyApplicationDto, toStage: string) {
    try {
      const updated = await updateApplicationStage(app.id, toStage, app.updatedAt);
      setApplications((prev) => prev.map((a) => (a.id === app.id ? updated : a)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update this application's stage.");
    }
  }

  async function handleReject(app: CompanyApplicationDto) {
    const reason = window.prompt("Internal reason for rejection (min 20 characters):");
    if (!reason) return;
    try {
      const updated = await rejectApplication(app.id, reason, app.updatedAt);
      setApplications((prev) => prev.map((a) => (a.id === app.id ? updated : a)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not reject this application.");
    }
  }

  return <>
    <PageHeader eyebrow="Pipeline" title="Applications" description={`Candidates applying to ${company.displayName}.`}/>
    {stageCounts && <div className="tag-row" style={{ marginBottom: 16 }}>{APPLICATION_STAGES.map((s) => <span className="tag" key={s}>{formatEnumLabel(s)}: {stageCounts[s as keyof StageCounts] ?? 0}</span>)}</div>}
    {message && <p className="badge badge-danger">{message}</p>}
    <div className="data-wrap"><table className="data-table">
      <thead><tr><th>Candidate</th><th>Opportunity</th><th>Stage</th><th></th></tr></thead>
      <tbody>{applications.map((app) => <tr key={app.id}>
        <td><strong>{app.applicant.displayName}</strong><div className="tiny">@{app.applicant.username}</div></td>
        <td>{data.opportunities.find((o) => o.id === app.opportunityId)?.title ?? "—"}</td>
        <td>
          <select className="select" value={app.stage} onChange={(e) => handleStageChange(app, e.target.value)} disabled={app.stage === "HIRED" || app.stage === "REJECTED"}>
            {APPLICATION_STAGES.map((s) => <option key={s} value={s}>{formatEnumLabel(s)}</option>)}
          </select>
        </td>
        <td className="actions">
          <button className="btn btn-primary btn-sm" onClick={() => setSelectedAppId(app.id)}>Details</button>
          {app.stage !== "REJECTED" && app.stage !== "HIRED" && <button className="btn btn-secondary btn-sm" style={{ marginLeft: 8 }} onClick={() => handleReject(app)}>Reject</button>}
        </td>
      </tr>)}</tbody>
    </table></div>
    <EmptyInline items={applications} text="No applications yet."/>
    
    {selectedAppId && (
      <ApplicationDetailModal 
        app={applications.find(a => a.id === selectedAppId)!} 
        onClose={() => setSelectedAppId(null)} 
        onUpdate={(updated) => setApplications(prev => prev.map(a => a.id === updated.id ? updated : a))}
      />
    )}
  </>;
}

function ApplicationDetailModal({ app, onClose, onUpdate }: { app: CompanyApplicationDto, onClose: () => void, onUpdate: (app: CompanyApplicationDto) => void }) {
  const [profile, setProfile] = useState<CandidateProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [scheduling, setScheduling] = useState(false);
  const [error, setError] = useState("");
  const [interviewForm, setInterviewForm] = useState({ scheduledAt: "", durationMinutes: 60, type: "VIDEO", location: "" });

  useEffect(() => {
    getApplicantProfile(app.id)
      .then(setProfile)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [app.id]);

  async function handleSchedule(e: React.FormEvent) {
    e.preventDefault();
    try {
      setError("");
      setScheduling(true);
      const newInterview = await scheduleInterview(app.id, {
        ...interviewForm,
        scheduledAt: new Date(interviewForm.scheduledAt).toISOString()
      });
      setScheduling(false);
      
      const updatedApp = {
        ...app,
        stage: "INTERVIEW", // The backend auto-advances the stage
        interviews: [...(app.interviews || []), newInterview]
      };
      
      onUpdate(updatedApp as CompanyApplicationDto);
      setInterviewForm({ scheduledAt: "", durationMinutes: 60, type: "VIDEO", location: "" });
      alert("Interview scheduled successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setScheduling(false);
    }
  }

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div className="modal-content panel" style={{ width: 600, maxHeight: '90vh', overflow: 'auto', padding: 24, backgroundColor: 'var(--panel-bg)', borderRadius: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 className="heading-2">Application Details</h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
        
        {error && <p className="badge badge-danger">{error}</p>}
        {loading ? <p>Loading profile...</p> : profile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div>
              <h3 className="heading-3">{profile.user.displayName}</h3>
              <p className="tiny">@{profile.username} • {profile.location || 'No location'}</p>
              <p style={{ marginTop: 8 }}>{profile.headline || 'No headline provided.'}</p>
              {profile.user.email && <p className="tiny" style={{ marginTop: 4 }}>Email: {profile.user.email}</p>}
              {profile.phone && <p className="tiny">Phone: {profile.phone}</p>}
            </div>

            <div>
              <h4 className="heading-4" style={{ marginBottom: 8 }}>Experience</h4>
              {profile.experience.length === 0 ? <p className="tiny">None listed.</p> : profile.experience.map(exp => (
                <div key={exp.id} style={{ marginBottom: 8 }}>
                  <strong>{exp.role}</strong> at {exp.company}
                  <div className="tiny">{new Date(exp.startDate).getFullYear()} - {exp.isCurrent ? 'Present' : (exp.endDate ? new Date(exp.endDate).getFullYear() : '')}</div>
                </div>
              ))}
            </div>

            <div>
              <h4 className="heading-4" style={{ marginBottom: 8 }}>Interviews</h4>
              {app.interviews && app.interviews.length > 0 ? (
                app.interviews.map(inv => (
                  <div key={inv.id} className="panel" style={{ padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{inv.type}</strong> • {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(inv.scheduledAt))} ({inv.durationMinutes}m)
                      {inv.location && <div className="tiny"><MapPin size={12} style={{ display: 'inline', marginRight: 4 }}/>{inv.location}</div>}
                    </div>
                    <StatusBadge value={inv.status} />
                  </div>
                ))
              ) : <p className="tiny">No interviews scheduled.</p>}
            </div>

            {!scheduling ? (
              <button className="btn btn-primary" onClick={() => setScheduling(true)}>Schedule Interview</button>
            ) : (
              <form onSubmit={handleSchedule} className="panel" style={{ padding: 16 }}>
                <h4 className="heading-4" style={{ marginBottom: 16 }}>New Interview</h4>
                <div className="form-group">
                  <label className="label">Date & Time</label>
                  <input type="datetime-local" className="input" required min={new Date().toISOString().slice(0, 16)} value={interviewForm.scheduledAt} onChange={e => setInterviewForm({...interviewForm, scheduledAt: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="label">Type</label>
                  <select className="select" required value={interviewForm.type} onChange={e => setInterviewForm({...interviewForm, type: e.target.value})}>
                    <option value="VIDEO">Video</option>
                    <option value="PHONE">Phone</option>
                    <option value="IN_PERSON">In Person</option>
                    <option value="TECHNICAL">Technical</option>
                    <option value="PANEL">Panel</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="label">Duration (minutes)</label>
                  <input type="number" className="input" required min={15} max={480} value={interviewForm.durationMinutes} onChange={e => setInterviewForm({...interviewForm, durationMinutes: parseInt(e.target.value)})} />
                </div>
                <div className="form-group">
                  <label className="label">Location / Link</label>
                  <input type="text" className="input" value={interviewForm.location} onChange={e => setInterviewForm({...interviewForm, location: e.target.value})} />
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                  <button type="submit" className="btn btn-primary">Schedule</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setScheduling(false)}>Cancel</button>
                </div>
              </form>
            )}
          </div>
        ) : <p>Profile not found.</p>}
      </div>
    </div>
  );
}

const TALENT_SORT_OPTIONS = [
  ["verifiedAt", "Most recently published"],
  ["views", "Most viewed"],
] as const;

function TalentPage({ data }: DataProfileProps) {
  const [query, setQuery] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [skillSlug, setSkillSlug] = useState("");
  const [sort, setSort] = useState<"verifiedAt" | "views">("verifiedAt");
  const [items, setItems] = useState<PublicProofDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const categorySlugById = new Map(data.skillCategories.map((c) => [c.id, c.slug]));
  const skillsForCategory = categorySlug
    ? data.skills.filter((s) => s.categoryId && categorySlugById.get(s.categoryId) === categorySlug)
    : data.skills;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const debounce = setTimeout(() => {
      listTalentProofs({
        ...(query.trim().length >= 2 ? { q: query.trim() } : {}),
        ...(categorySlug ? { skillCategorySlug: categorySlug } : {}),
        ...(skillSlug ? { skillSlug } : {}),
        sort,
      })
        .then((page) => {
          if (cancelled) return;
          setItems(page.items);
          setCursor(page.nextCursor);
          setHasMore(page.hasMore);
        })
        .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not load builder proofs."); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(debounce); };
  }, [query, categorySlug, skillSlug, sort]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await listTalentProofs({
        ...(query.trim().length >= 2 ? { q: query.trim() } : {}),
        ...(categorySlug ? { skillCategorySlug: categorySlug } : {}),
        ...(skillSlug ? { skillSlug } : {}),
        sort,
        cursor,
      });
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more results.");
    } finally {
      setLoadingMore(false);
    }
  }

  return <>
    <PageHeader eyebrow="Discover" title="Discover talent" description="Search published, verified proofs across every builder on the platform — not resumes, actual work."/>
    <div className="filters">
      <div className="search-wrap"><Search size={17}/><input className="input" placeholder="Search by title or summary" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search proofs"/></div>
      <select className="select" value={categorySlug} onChange={(e) => { setCategorySlug(e.target.value); setSkillSlug(""); }} aria-label="Category">
        <option value="">All categories</option>
        {data.skillCategories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
      </select>
      <select className="select" value={skillSlug} onChange={(e) => setSkillSlug(e.target.value)} aria-label="Skill">
        <option value="">All skills</option>
        {skillsForCategory.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}
      </select>
      <select className="select" value={sort} onChange={(e) => setSort(e.target.value as "verifiedAt" | "views")} aria-label="Sort">
        {TALENT_SORT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
    {error && <p className="badge badge-danger">{error}</p>}
    {!loading && <p className="subtle">{items.length} result{items.length === 1 ? "" : "s"}</p>}
    <div className="grid grid-3">{items.map((proof) => <TalentProofCard proof={proof} key={proof.id}/>)}</div>
    {!loading && <EmptyInline items={items} text="No proofs match these filters."/>}
    {hasMore && <div className="actions" style={{ marginTop: 18 }}><button className="btn btn-secondary" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button></div>}
  </>;
}

function TalentProofCard({ proof }: { proof: PublicProofDto }) {
  const coverImage = proof.files.find((f) => f.kind === "LINK" && f.url)?.url;
  return <div className="card card-hover">
    {coverImage && (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={coverImage} alt="" style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: "12px 12px 0 0" }} />
    )}
    <div className="card-pad">
      <div className="eyebrow">{proof.skills[0]?.name ?? "Proof"}</div>
      <h3 style={{ fontSize: 18, marginTop: 8 }}>{proof.title}</h3>
      <p className="subtle" style={{ fontSize: 13, margin: "0 0 12px" }}>{proof.summary}</p>
      <div className="tag-row">{proof.skills.slice(0, 4).map((s) => <span className="tag" key={s.id}>{s.name}</span>)}</div>
      <div className="proof-meta" style={{ marginTop: 16 }}>
        <span className="tiny">@{proof.owner.username ?? "anonymous"}</span>
        <span className="tiny"><Eye size={13}/> {proof.metrics.views.toLocaleString()}</span>
      </div>
      <div className="actions" style={{ marginTop: 12 }}>
        <a className="btn btn-secondary btn-sm" href={publicAppHref(`/proofs/${proof.slug}`)} target="_blank" rel="noreferrer">Open proof</a>
        {proof.owner.username && <a className="btn btn-secondary btn-sm" href={publicAppHref(`/builders/${proof.owner.username}`)} target="_blank" rel="noreferrer">View profile</a>}
      </div>
    </div>
  </div>;
}
