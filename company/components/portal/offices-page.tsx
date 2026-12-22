"use client";
import { useState } from "react";
import { Building2, Plus, Trash2 } from "@/lib/icons";
import { deleteOffice, updateOffice } from "@/lib/data";
import { countryName } from "@/lib/office";
import { canAdmin } from "@/lib/workspace";
import { OfficeForm } from "./office-form";
import type { DataProfileProps } from "./shared";
import { Feedback } from "./ui";
import { matClass } from "./work";

export function OfficesPage({ data }: DataProfileProps) {
  const company = data.company!, admin = canAdmin(company);
  const [offices, setOffices] = useState(data.offices), [adding, setAdding] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState("");

  async function run(id: string, action: () => Promise<unknown>, done: () => void, fallback: string) {
    setBusy(id); setError("");
    try { await action(); done(); } catch (e) { setError(e instanceof Error ? e.message : fallback); } finally { setBusy(""); }
  }
  const makeMain = (id: string) => run(id, () => updateOffice(company.id, id, { isPrimary: true }), () => setOffices(old => old.map(o => ({ ...o, isPrimary: o.id === id }))), "Could not update this office.");
  const remove = (id: string) => run(id, () => deleteOffice(company.id, id), () => setOffices(old => old.filter(o => o.id !== id)), "Could not delete this office. A job may still use it.");
  const add = <button type="button" className="btn" onClick={() => setAdding(true)}><Plus size={17} /> Add office</button>;

  return (
    <div className="wf-page">
      <header className="wf-head" style={{ marginBottom: 0 }}><div><h1 className="wf-title">Offices</h1><p className="wf-by">Where your team works, and the places you can choose when you post a job.</p></div>{admin && !adding && offices.length > 0 && add}</header>
      <Feedback error message={error} />
      {adding && <OfficeForm companyId={company.id} isFirst={!offices.length} onCancel={() => setAdding(false)} onSaved={office => { setOffices(old => [...old.map(o => office.isPrimary ? { ...o, isPrimary: false } : o), office]); setAdding(false); }} />}
      {offices.length > 0 ? (
        <ul className="wf-offices">{offices.map((office, i) => (
          <li key={office.id}>
            <div className={matClass(i) + " wf-office-top"}><Building2 size={150} weight="fill" aria-hidden="true" />{office.isPrimary && <span className="badge">Main office</span>}<strong>{office.city}</strong></div>
            <div className="wf-office-body">
              <h3>{office.label}</h3><p>{[office.addressLine1, office.addressLine2, office.region, countryName(office.country)].filter(Boolean).join(", ")}</p>
              {admin && <div className="actions">
                {!office.isPrimary && <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => void makeMain(office.id)}>Set as main<span className="visually-hidden">: {office.label}</span></button>}
                <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => void remove(office.id)}><Trash2 size={15} /> Delete<span className="visually-hidden"> {office.label}</span></button>
              </div>}
            </div>
          </li>
        ))}</ul>
      ) : !adding && <section className="wf-empty"><h2>No offices yet</h2><p>Add the place where your team works. Candidates see it on your jobs.</p>{admin && add}</section>}
    </div>
  );
}
