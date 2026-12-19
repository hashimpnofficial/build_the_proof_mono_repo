"use client";
import { useEffect, useId, useState } from "react";
import { Plus, Search, X } from "@/lib/icons";
import { apiClient } from "@/lib/api/client";
import { suggestSkills } from "@/lib/jobs";

export type PickedSkill = { id: string; name: string };
type Skill = PickedSkill & { categoryId?: string | null };

/** Search for skills and keep the chosen ones as chips, instead of listing every skill on the platform. */
export function SkillPicker({ skills, chosen, onChange, categoryId, max = 20 }: { skills: Skill[]; chosen: PickedSkill[]; onChange: (next: PickedSkill[]) => void; categoryId: string; max?: number }) {
  const id = useId(), [query, setQuery] = useState(""), [found, setFound] = useState<Skill[]>([]);
  const typed = query.trim(), full = chosen.length >= max;
  // The page loads the first 100 skills; a search also asks the server, so every skill can be found.
  useEffect(() => {
    if (typed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => { apiClient("/skills?limit=20&q=" + encodeURIComponent(typed), { signal: controller.signal }).then(r => { if (!controller.signal.aborted) setFound(r.data); }).catch(() => { /* The loaded skills still match. */ }); }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [typed]);
  const options = suggestSkills([...skills, ...found], chosen.map(s => s.id), query, categoryId);
  function add(skill: Skill) { if (full) return; onChange([...chosen, { id: skill.id, name: skill.name }]); setQuery(""); }

  return (
    <div className="field skill-picker">
      <label htmlFor={id}>Required skills <span className="required">*</span></label>
      {chosen.length > 0 && <ul className="picked-skills" aria-label="Chosen skills">{chosen.map(s => <li key={s.id}>{s.name}<button type="button" aria-label={"Remove " + s.name} onClick={() => onChange(chosen.filter(c => c.id !== s.id))}><X size={13} /></button></li>)}</ul>}
      <div className="search-wrap">
        <Search size={17} />
        <input id={id} type="search" className="input" autoComplete="off" value={query} disabled={full} aria-describedby={id + "-hint"} placeholder={full ? "You have chosen " + max + " skills" : "Search skills, e.g. React"}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (typed && options[0]) add(options[0]); } }} />
      </div>
      {!full && options.length > 0 && <div className="skill-suggestions" role="group" aria-label={typed ? "Matching skills" : "Suggested skills"}>{options.map(s => <button type="button" className="tag" key={s.id} onClick={() => add(s)}><Plus size={12} aria-hidden="true" />{s.name}</button>)}</div>}
      <small id={id + "-hint"} aria-live="polite">{typed && !options.length && !full ? "No skill matches “" + typed + "”." : chosen.length + " of " + max + " chosen. At least one is needed to publish."}</small>
    </div>
  );
}
