"use client";
import { ListSkeleton, DetailSkeleton } from "@/components/common/skeleton";
import { usePagedCollection } from '@/lib/workspace-api';
import { apiClient } from '@/lib/api/client';

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MapPin, Plus, Trash2 } from "@/lib/icons";
import { PageHeader, StatusBadge } from "@/components/common";
import { createOffice, updateOffice, deleteOffice, publishOpportunity, closeOpportunity, archiveOpportunity, restoreOpportunity, duplicateOpportunity, type OfficeFormInput } from "@/lib/data";
import type { OpportunityDto } from "@/types";
import { DataProfileProps, EmptyInline, Field, Panel, Unknown } from "./shared";
import { formatEnumLabel } from "@/lib/utils";
import { canAdmin, canRecruit } from "@/lib/workspace";
import { JobEditor } from "./job-page";


export function OfficesPage({ data }: DataProfileProps) {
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
    <PageHeader eyebrow="Locations" title="Offices" description="Where your team and opportunities are based." actions={canAdmin(company)&&<button className="btn" onClick={() => setShowForm((v) => !v)}><Plus size={16}/> Add office</button>}/>
    {message && <p role="alert" className="feedback error">{message}</p>}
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
        {canAdmin(company) && !office.isPrimary && <button className="btn btn-secondary btn-sm" onClick={() => handleSetPrimary(office.id)}>Set primary</button>}
        <button disabled={!canAdmin(company)} className="btn btn-secondary btn-sm" onClick={() => handleDelete(office.id)}><Trash2 size={14}/> Delete</button>
      </div>
    </div>)}</div>
    <EmptyInline items={offices} text="No offices added yet."/>
  </>;
}

export function OpportunitiesPage({ data }: DataProfileProps) {
  const [statusFilter, setStatusFilter] = useState("All");
  const statuses = ["All", "DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"];
  const collection=usePagedCollection<OpportunityDto>(`/companies/${data.company!.id}/opportunities?limit=25${statusFilter==="All"?"":"&status="+statusFilter}`);
  const filtered = collection.items;

  return <>
    <PageHeader eyebrow="Hiring" title="Opportunities" description="Roles you're hiring for." actions={<Link className="btn" href="/company/opportunities/new" aria-disabled={!canRecruit(data.company!)}><Plus size={16}/> New opportunity</Link>}/>
    <div className="filters"><select aria-label="Opportunity status" className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>{statuses.map((s) => <option key={s} value={s}>{s === "All" ? "All" : formatEnumLabel(s)}</option>)}</select></div>
    <div className="data-wrap" tabIndex={0} role="region" aria-label="Company records"><table className="data-table">
      <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Applications</th><th></th></tr></thead>
      <tbody>{filtered.map((o) => <tr key={o.id}>
        <td><strong>{o.title}</strong></td>
        <td>{formatEnumLabel(o.type)}</td>
        <td><StatusBadge value={o.status}/></td>
        <td>{o.applicationCount}</td>
        <td><Link className="btn btn-secondary btn-sm" href={`/company/opportunities/${o.id}`}>Open</Link></td>
      </tr>)}</tbody>
    </table></div>
    {collection.error&&<p role="alert">{collection.error}</p>}{collection.loading?<ListSkeleton label="Loading opportunities"/>:<EmptyInline items={filtered} text="No opportunities match this filter."/>}
    {collection.cursor&&<button className="btn btn-secondary" disabled={collection.busy} onClick={collection.more}>Load more opportunities</button>}
  </>;
}

export function OpportunityDetailPage({ id, data, profile }: { id: string } & DataProfileProps) {
  const [opportunity, setOpportunity] = useState<OpportunityDto | undefined>(data.opportunities.find((o) => o.id === id));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const router=useRouter();

  const [loading,setLoading]=useState(true);
  useEffect(()=>{const controller=new AbortController();setLoading(true);setOpportunity(undefined);
    apiClient(`/opportunities/${id}`,{signal:controller.signal}).then(r=>{if(!controller.signal.aborted)setOpportunity(r.data);}).catch(e=>{if(!controller.signal.aborted)setMessage(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();
  },[id,data.company]);
  if(loading)return <DetailSkeleton label="Loading opportunity"/>;
  if (!opportunity) return <><p role="alert">{message}</p><Unknown/></>;
  const canManage = canRecruit(data.company!) || (data.company!.yourRole === "HIRING_MANAGER" && opportunity.hiringManager?.id === profile.id);
  const editable=opportunity.status === "DRAFT" && canManage;

  async function runAction(action: (id: string) => Promise<OpportunityDto>) {
    setBusy(true); setMessage("");
    try {
      const updated=await action(opportunity!.id);setOpportunity(updated);if(updated.id!==opportunity!.id)router.push("/company/opportunities/"+updated.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed.");
    } finally { setBusy(false); }
  }


  return <>
    <PageHeader
      eyebrow="Opportunity"
      title={opportunity.title}
      description={`${formatEnumLabel(opportunity.type)} · ${formatEnumLabel(opportunity.workMode)}`}
      actions={<>
        {editable && !editing && <button className="btn btn-secondary" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
        {canManage && opportunity.status === "DRAFT" && <button className="btn" disabled={busy} onClick={() => runAction(publishOpportunity)}>Publish</button>}
        {canManage && opportunity.status === "PUBLISHED" && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(closeOpportunity)}>Close</button>}
        {canManage && opportunity.status === "CLOSED" && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(archiveOpportunity)}>Archive</button>}
        {canManage && opportunity.status === "ARCHIVED" && <button className="btn btn-secondary" disabled={busy} onClick={() => runAction(restoreOpportunity)}>Restore</button>}
        <button className="btn btn-secondary" disabled={busy||!canRecruit(data.company!)} onClick={() => runAction(duplicateOpportunity)}>Duplicate</button>
      </>}
    />
    {message && <p role="alert" className="feedback error">{message}</p>}
    <div className="detail-grid">
      <div className="stack">
        <Panel title="Overview" action={editable && editing && <button type="button" className="tiny strong" onClick={() => setEditing(false)}>Cancel</button>}>
          {editing ? <JobEditor initial={opportunity} onSaved={updated=>{setOpportunity(updated);setEditing(false);}}/> : <>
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
