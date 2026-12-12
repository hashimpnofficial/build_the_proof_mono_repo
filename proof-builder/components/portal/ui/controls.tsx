"use client";
import type { ReactNode } from "react";
import { Bookmark, Search } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";

export type Option = { value: string; label: string };

/** Search box for the list on this page. */
export function SearchBox({ label, placeholder, value, onChange, className = "min-w-56 flex-1" }: { label: string; placeholder: string; value: string; onChange: (v: string) => void; className?: string }) {
  return <TextInput type="search" size="lg" label={label} isLabelHidden placeholder={placeholder} startIcon={<Search size={17} />} value={value} onChange={onChange} hasClear containerClassName={className} />;
}

/** Dropdown whose first option means "no filter" (value ""). Astryx options need a value, so "" travels as "all". */
export function Pick({ label, value, onChange, options, width = 160, isLabelHidden = true, hasSearch = false }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; width?: number | string; isLabelHidden?: boolean; hasSearch?: boolean }) {
  return <Selector label={label} isLabelHidden={isLabelHidden} size="lg" width={width} hasSearch={hasSearch} value={value || "all"} options={options.map(o => ({ value: o.value || "all", label: o.label }))} onChange={v => onChange(!v || v === "all" ? "" : v)} />;
}

export function SaveButton({ saved, title, isDisabled, onClick, className }: { saved: boolean; title: string; isDisabled?: boolean; onClick: () => void; className?: string }) {
  return <IconButton variant="ghost" label={(saved ? "Unsave " : "Save ") + title} aria-pressed={saved} isDisabled={isDisabled} icon={<Bookmark size={19} fill={saved ? "currentColor" : "none"} className={saved ? "text-accent-bg" : undefined} /> as ReactNode} onClick={onClick} className={className} />;
}
