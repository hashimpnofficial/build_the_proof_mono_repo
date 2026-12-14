"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { createSkill } from "@/lib/data";
import { skillsForCategory } from "@/lib/proof-checklist";
import type { SkillDto } from "@/types";

type Option = { kind: "skill"; skill: SkillDto } | { kind: "create"; name: string };

const MAX_MATCHES = 8;
const MAX_SUGGESTED = 12;
const tidy = (value: string) => value.trim().replace(/\s+/g, " ");

/**
 * LinkedIn-style skill picker: the chosen skills as removable chips, the field's suggested
 * skills one click away, and an "Add skill" box that searches every skill and can add a new one.
 */
export function SkillPicker({
  skills,
  categoryId,
  selectedIds,
  onChange,
  onSkillCreated,
  max,
  label = "Skills",
  required = false,
  isHeadHidden = false,
}: {
  /** Every skill the app knows about, including ones added in this session. */
  skills: readonly SkillDto[];
  /** The field (category) a new skill joins. Adding is off until one is chosen. */
  categoryId: string | null | undefined;
  selectedIds: readonly string[];
  onChange: (ids: string[]) => void;
  onSkillCreated: (skill: SkillDto) => void;
  max: number;
  label?: string;
  required?: boolean;
  /** Leave out the "Skills (2/8)" line when the surrounding card already names the field and shows the count. */
  isHeadHidden?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const byId = useMemo(() => new Map(skills.map(skill => [skill.id, skill])), [skills]);
  const selected = selectedIds.map(id => byId.get(id)).filter((skill): skill is SkillDto => Boolean(skill));
  const full = selectedIds.length >= max;
  const suggested = skillsForCategory(skills, categoryId).filter(skill => !selectedIds.includes(skill.id)).slice(0, MAX_SUGGESTED);

  const typed = tidy(query);
  const options = useMemo<Option[]>(() => {
    if (!typed) return [];
    const needle = typed.toLowerCase();
    const matches = skills
      .filter(skill => !selectedIds.includes(skill.id) && skill.name.toLowerCase().includes(needle))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(needle)) - Number(!b.name.toLowerCase().startsWith(needle)) || a.name.localeCompare(b.name))
      .slice(0, MAX_MATCHES)
      .map(skill => ({ kind: "skill" as const, skill }));
    const exists = skills.some(skill => skill.name.toLowerCase() === needle);
    return exists ? matches : [...matches, { kind: "create" as const, name: typed }];
  }, [typed, skills, selectedIds]);

  const alreadyChosen = typed ? selected.find(skill => skill.name.toLowerCase() === typed.toLowerCase()) : undefined;

  function add(id: string) {
    setError("");
    if (selectedIds.includes(id)) return;
    if (full) {
      setError(`You can choose up to ${max} skills. Remove one to add another.`);
      return;
    }
    onChange([...selectedIds, id]);
  }

  function remove(id: string) {
    setError("");
    onChange(selectedIds.filter(item => item !== id));
  }

  async function choose(option: Option) {
    if (busy) return;
    if (full) {
      setError(`You can choose up to ${max} skills. Remove one to add another.`);
      return;
    }
    if (option.kind === "skill") {
      add(option.skill.id);
    } else {
      if (!categoryId) {
        setError("Choose your field first, then add a new skill to it.");
        return;
      }
      setBusy(true);
      setError("");
      try {
        const skill = await createSkill(option.name, categoryId);
        onSkillCreated(skill);
        if (!selectedIds.includes(skill.id)) onChange([...selectedIds, skill.id]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not add that skill.");
        return;
      } finally {
        setBusy(false);
      }
    }
    setQuery("");
    setActive(0);
    setOpen(false);
    inputRef.current?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && options.length) {
      event.preventDefault();
      setOpen(true);
      setActive(index => (index + 1) % options.length);
    } else if (event.key === "ArrowUp" && options.length) {
      event.preventDefault();
      setOpen(true);
      setActive(index => (index - 1 + options.length) % options.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[active] ?? options[0];
      if (option && !busy) void choose(option);
    } else if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "Backspace" && !query && selectedIds.length) {
      remove(selectedIds[selectedIds.length - 1]!);
    }
  }

  const showMenu = open && typed.length > 0 && (options.length > 0 || Boolean(alreadyChosen));

  return (
    <div className="skill-picker">
      {!isHeadHidden && (
        <div className="skill-picker-head">
          <span>{label} ({selectedIds.length}/{max}){required && <> <span className="req" aria-hidden="true">*</span></>}</span>
        </div>
      )}

      {selected.length > 0 ? (
        <ul className="skill-chips" aria-label="Your skills">
          {selected.map(skill => (
            <li key={skill.id} className="skill-chip skill-chip-on">
              {skill.name}
              <button type="button" aria-label={`Remove ${skill.name}`} onClick={() => remove(skill.id)}><X size={13} /></button>
            </li>
          ))}
        </ul>
      ) : isHeadHidden ? (
        <p className="skill-picker-empty">No skills yet. Pick from the suggestions below or search for one.</p>
      ) : null}

      <div className="skill-picker-box">
        <Search size={16} className="skill-picker-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          className="input"
          role="combobox"
          aria-label="Add skill"
          aria-required={required && selectedIds.length === 0 ? true : undefined}
          aria-expanded={showMenu}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showMenu && options[active] ? `${listId}-${active}` : undefined}
          placeholder={full ? `You've added ${max} skills` : "Add skill — e.g. Docker, Figma, Power BI"}
          value={query}
          // readOnly, not disabled: a disabled input drops focus, so the next skill could not be typed.
          readOnly={busy}
          aria-busy={busy}
          maxLength={60}
          onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); setError(""); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
        />
        {showMenu && (
          <ul className="skill-picker-menu" id={listId} role="listbox">
            {alreadyChosen && <li className="skill-picker-note">{alreadyChosen.name} is already in your skills.</li>}
            {options.map((option, index) => (
              <li
                key={option.kind === "skill" ? option.skill.id : "create"}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : undefined}
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => void choose(option)}
              >
                {option.kind === "skill" ? option.skill.name : <><Plus size={14} /> Add &ldquo;{option.name}&rdquo;{categoryId ? "" : " (choose your field first)"}</>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {busy && <p className="tiny" role="status">Adding skill…</p>}
      {error && <p className="tiny skill-picker-error" role="alert">{error}</p>}

      {suggested.length > 0 && (
        <div className="skill-suggestions">
          <span className="tiny">Suggested</span>
          <div className="skill-chips">
            {suggested.map(skill => (
              <button type="button" key={skill.id} className="skill-chip" onClick={() => add(skill.id)}>
                <Plus size={13} /> {skill.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
