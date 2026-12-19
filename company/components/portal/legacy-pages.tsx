"use client";
import { DetailSkeleton } from "@/components/common/skeleton";
import { apiClient } from '@/lib/api/client';

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MapPin, Plus, Trash2 } from "@/lib/icons";
import { PageHeader, StatusBadge } from "@/components/common";
import { updateOffice, deleteOffice, publishOpportunity, closeOpportunity, archiveOpportunity, restoreOpportunity, duplicateOpportunity } from "@/lib/data";
import type { OpportunityDto } from "@/types";
import { DataProfileProps, EmptyInline, Panel, Unknown } from "./shared";
import { formatEnumLabel } from "@/lib/utils";
import { canAdmin, canRecruit } from "@/lib/workspace";
import { jobStatusLabel } from "@/lib/jobs";
import { countryName } from "@/lib/office";
import { JobEditor } from "./job-page";
import { OfficeForm } from "./office-form";


export function OfficesPage({ data }: DataProfileProps) {
  const company = data.company!;
  const [offices, setOffices] = useState(data.offices);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");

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
    {showForm && <section className="card card-pad" style={{ marginBottom: 20 }}><OfficeForm companyId={company.id} isFirst={!offices.length} onCancel={() => setShowForm(false)} onSaved={office => { setOffices(prev => [...prev.map(o => office.isPrimary ? { ...o, isPrimary: false } : o), office]); setShowForm(false); }}/></section>}
    <div className="grid grid-3">{offices.map((office) => <div className="card card-pad" key={office.id}>
      <div className="program-card-top"><span className="icon-box"><MapPin size={18}/></span>{office.isPrimary && <StatusBadge value="Primary"/>}</div>
      <h3 style={{ marginTop: 14 }}>{office.label}</h3>
      <p className="subtle">{office.addressLine1}, {office.city}, {countryName(office.country)}</p>
      <div className="actions" style={{ marginTop: 14 }}>
        {canAdmin(company) && !office.isPrimary && <button className="btn btn-secondary btn-sm" onClick={() => handleSetPrimary(office.id)}>Set primary</button>}
        <button disabled={!canAdmin(company)} className="btn btn-secondary btn-sm" onClick={() => handleDelete(office.id)}><Trash2 size={14}/> Delete</button>
      </div>
    </div>)}</div>
    <EmptyInline items={offices} text="No offices added yet."/>
  </>;
}

export function OpportunityDetailPage({ id, data, profile }: { id: string } & DataProfileProps) {
  const [opportunity, setOpportunity] = useState<OpportunityDto | undefined>(data.opportunities.find((o) => o.id === id));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(useSearchParams().get("edit") === "1");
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
        <Panel title="Status"><StatusBadge value={jobStatusLabel(opportunity.status)}/><p className="tiny" style={{ marginTop: 10 }}>{opportunity.applicationCount} application(s)</p></Panel>
      </aside>
    </div>
  </>;
}
