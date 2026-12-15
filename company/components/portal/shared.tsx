import { useId } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Eye, FileText, Search } from "@/lib/icons";
import type { User } from "@/types";
import type { useAppData } from "@/lib/data";
import { EmptyState } from "@/components/common";
import { publicAppHref } from "@/lib/role-apps";

export type AppDataLocal = ReturnType<typeof useAppData>["data"];
export interface DataProfileProps { data: AppDataLocal; profile: User; }

export function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) { return <section className="card card-pad"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>; }
export function Filters({ children }: { children: React.ReactNode }) { return <div className="filters">{children}</div>; }
export function ActionRow({ href, label, meta }: { href: string; label: string; meta: string }) { return <Link href={href} className="list-row"><div><strong style={{ fontSize: "var(--text-card-desc)" }}>{label}</strong><div className="tiny">{meta}</div></div><ChevronRight size={16}/></Link>; }
export function InfoLine({ label, value }: { label: string; value: string }) { return <div className="list-row"><span className="subtle" style={{ fontSize: "var(--text-card-desc)" }}>{label}</span><strong style={{ fontSize: "var(--text-card-desc)" }}>{value}</strong></div>; }
export function InfoTile({ label, value }: { label: string; value: string }) { return <div style={{ padding: "14px", border: "1px solid var(--line)", borderRadius: 12 }}><div className="tiny">{label}</div><strong style={{ display: "block", marginTop: 6, textTransform: "capitalize" }}>{value}</strong></div>; }
export function FileRow({ name, meta, href }: { name: string; meta: string; href?: string }) {
  const content = <><span className="icon-box"><FileText size={18}/></span><div style={{ flex: 1 }}><strong>{name}</strong><div className="tiny">{meta}</div></div><Eye size={16}/></>;
  if (href) return <a className="file-card" href={href} target="_blank" rel="noreferrer">{content}</a>;
  return <div className="file-card">{content}</div>;
}
export function TimelineItem({ done, current, title, text }: { done?: boolean; current?: boolean; title: string; text: string }) { return <div className={`timeline-item ${done ? "done" : ""} ${current ? "current" : ""}`}><span className="timeline-dot"/><div><strong style={{ fontSize: "var(--text-card-desc)" }}>{title}</strong><div className="tiny">{text}</div></div></div>; }
export function FeatureLine({ text, done = true }: { text: string; done?: boolean }) { return <div className="person"><CheckCircle2 size={17} color={done ? "var(--teal)" : "var(--muted)"}/><span style={{ fontSize: "var(--text-card-desc)", opacity: done ? 1 : 0.6 }}>{text}</span></div>; }
export function FilterRow({ query, setQuery, placeholder = "Search by name, skill, or headline" }: { query: string; setQuery: (value: string) => void; placeholder?: string }) { return <div className="filters"><div className="search-wrap"><Search size={17}/><input className="input" placeholder={placeholder} value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search"/></div></div>; }
export function Field({ label, value, placeholder, name, type = "text", required = true }: { label: string; value?: string; placeholder?: string; name?: string; type?: string; required?: boolean }) { const id=useId();return <div className="field"><label htmlFor={id}>{label}</label><input id={id} name={name} type={type} className="input" required={required} defaultValue={value} placeholder={placeholder}/></div>; }
export function Textarea({ label, placeholder, name, defaultValue, required = true }: { label: string; placeholder: string; name?: string; defaultValue?: string; required?: boolean }) { const id=useId();return <div className="field field-full"><label htmlFor={id}>{label}</label><textarea id={id} name={name} className="textarea" required={required} placeholder={placeholder} defaultValue={defaultValue}/></div>; }
export function Sparkline({ values, labels }: { values: number[]; labels: string[] }) { const max = Math.max(...values, 1); return <div className="chart" role="img" aria-label={`Trend from ${values[0]} to ${values.at(-1)}`}>{values.map((value, index) => <div className="chart-bar-group" key={`${labels[index]}-${value}`}><div className="chart-bar" style={{ height: `${Math.max(12, (value / max) * 145)}px` }} title={String(value)}/><span>{labels[index]}</span></div>)}</div>; }
export function EmptyInline<T>({ items, text }: { items: T[]; text: string }) { return items.length ? null : <p className="subtle">{text}</p>; }
export function splitList(value: string) { return value.split(",").map((item) => item.trim()).filter(Boolean); }
export function average(values: number[]) { if (!values.length) return 0; return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length); }
export function Unknown() { return <EmptyState title="This page is not available" description="Return to the dashboard and choose another section." action={<Link className="btn" href={publicAppHref("/login")}>Switch workspace</Link>}/>; }
