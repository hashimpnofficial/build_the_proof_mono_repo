"use client";
import { useState } from "react";
import { Filter, Search } from "@/lib/icons";
import { AVAILABILITY_LABEL, type TalentFilters } from "@/lib/talent-filters";
import { Drawer } from "./ui";

type Option = { value: string; label: string };
type FieldsProps<T extends TalentFilters> = { value: T; onChange: (value: T) => void; categories: Option[]; skills: Option[] };

function Fields<T extends TalentFilters>({ value, onChange, categories, skills }: FieldsProps<T>) {
  const set = (key: keyof TalentFilters) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  const pick = (key: keyof TalentFilters, label: string, any: string, options: Option[]) => (
    <label>{label}<select className="input" value={value[key]} onChange={set(key)}><option value="">{any}</option>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
  );
  return <>
    {pick("category", "Category", "All categories", categories)}
    {pick("skill", "Skill", "All skills", skills)}
    <label>Role keyword<input className="input" value={value.role} maxLength={100} onChange={set("role")} placeholder="e.g. Product designer" /></label>
    <label>Location<input className="input" value={value.location} maxLength={100} onChange={set("location")} placeholder="City or country" /></label>
    {pick("availability", "Availability", "Any availability", Object.entries(AVAILABILITY_LABEL).map(([v, label]) => ({ value: v, label })))}
  </>;
}

/** Search and the five filters above a talent list. Below 1000px the filters move into a drawer. */
export function TalentToolbar<T extends TalentFilters & { q: string }>({ searchLabel, placeholder, ...props }: FieldsProps<T> & { searchLabel: string; placeholder: string }) {
  const { value, onChange } = props, [open, setOpen] = useState(false);
  return (
    <div className="talent-toolbar">
      <div className="directory-toolbar">
        <div className="search-wrap"><Search size={19} /><input aria-label={searchLabel} className="input" placeholder={placeholder} maxLength={100} value={value.q} onChange={e => onChange({ ...value, q: e.target.value })} /></div>
        <button type="button" className="btn btn-secondary filter-toggle" onClick={() => setOpen(true)}><Filter size={18} /> Filters</button>
      </div>
      <div className="talent-filter-row" role="group" aria-label="Filters"><Fields {...props} /></div>
      {open && <Drawer title="Filters" onClose={() => setOpen(false)}><div className="talent-filter-stack"><Fields {...props} /></div><button type="button" className="btn" onClick={() => setOpen(false)}>Show results</button></Drawer>}
    </div>
  );
}
