"use client";
import { useState } from "react";
import { Plus } from "@/lib/icons";
import { createOffice } from "@/lib/data";
import { countryOptions } from "@/lib/office";
import type { OfficeDto } from "@/types";
import { Feedback, InputField } from "./ui";

/**
 * Adds one office. Used on the Offices page and inside Post a job, so it is a group with its own button, not a
 * <form>: a form cannot sit inside another one, and Enter here must not submit the job around it.
 */
export function OfficeForm({ companyId, isFirst, onSaved, onCancel }: { companyId: string; isFirst: boolean; onSaved: (office: OfficeDto) => void; onCancel?: () => void }) {
  const [values, setValues] = useState({ label: isFirst ? "Headquarters" : "", addressLine1: "", city: "", country: "IN" });
  const [primary, setPrimary] = useState(isFirst), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const update = (key: keyof typeof values) => (value: string) => setValues(old => ({ ...old, [key]: value }));
  const ready = Boolean(values.label.trim() && values.addressLine1.trim() && values.city.trim());

  async function save() {
    if (!ready || busy) return;
    setBusy(true); setError("");
    try { onSaved(await createOffice(companyId, { label: values.label.trim(), addressLine1: values.addressLine1.trim(), city: values.city.trim(), country: values.country, isPrimary: primary })); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not add this office."); setBusy(false); }
  }

  return (
    <div className="office-form" role="group" aria-label="Add an office" onKeyDown={e => { if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "checkbox") { e.preventDefault(); void save(); } }}>
      <Feedback error message={error} />
      <div className="form-grid">
        <InputField label="Office name" value={values.label} onChange={update("label")} maxLength={120} placeholder="e.g. Headquarters" />
        <InputField label="Street address" value={values.addressLine1} onChange={update("addressLine1")} maxLength={200} placeholder="Building and street" />
        <InputField label="City" value={values.city} onChange={update("city")} maxLength={120} />
        <InputField label="Country" value={values.country} onChange={update("country")} options={countryOptions(values.country)} />
      </div>
      {!isFirst && <label className="check-line"><input type="checkbox" checked={primary} onChange={e => setPrimary(e.target.checked)} /> Make this the main office</label>}
      <div className="actions">
        <button type="button" className="btn btn-sm" disabled={!ready || busy} onClick={() => void save()}><Plus size={15} /> {busy ? "Saving…" : "Save office"}</button>
        {onCancel && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}
