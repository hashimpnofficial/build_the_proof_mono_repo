import type { LucideIcon } from "@/lib/icons";
import { Award, CheckCircle2, FileText, MessageCircle } from "@/lib/icons";
import { badgeClass, formatEnumLabel } from "@/lib/utils";

export function StatusBadge({ value }: { value: string }) {
  return <span className={badgeClass(value)}>{formatEnumLabel(value)}</span>;
}

/** Shows a proof's status or a challenge result such as Winner. Build The Proof does not verify identity or work. */
export function ProofBadge({ value }: { value: string }) {
  if (!value) return null;
  const Icon = ["Winner", "WINNER"].includes(value) ? Award : CheckCircle2;
  return <span className={badgeClass(value)}><Icon size={12}/>{value}</span>;
}

export function MetricCard({ label, value, detail, icon: Icon }: { label: string; value: string; detail?: string; icon?: LucideIcon }) {
  return <div className="card metric-card"><div className="metric-top"><span>{label}</span>{Icon && <span className="icon-box"><Icon size={18}/></span>}</div><div className="metric-value">{value}</div>{detail && <div className="metric-delta">{detail}</div>}</div>;
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return <div>{label && <div style={{display:"flex",justifyContent:"space-between",marginBottom:7,fontSize:12}}><span>{label}</span><strong>{value}%</strong></div>}<div className="progress-track"><div className="progress-fill" style={{width:`${value}%`}}/></div></div>;
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  return <div className="page-header"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p className="subtle" style={{margin:0,maxWidth:720}}>{description}</p>}</div>{actions && <div className="actions">{actions}</div>}</div>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="card empty"><div><FileText size={38}/><h3>{title}</h3><p className="subtle">{description}</p>{action}</div></div>;
}

export function MiniActivity({ title, body, meta, icon: Icon = MessageCircle }: { title: string; body: string; meta: string; icon?: LucideIcon }) {
  return <div className="list-row"><div className="person"><span className="icon-box"><Icon size={17}/></span><div><div className="strong" style={{fontSize:13}}>{title}</div><div className="tiny">{body}</div></div></div><span className="tiny">{meta}</span></div>;
}

export function LoadingSkeleton() {
  return (
    <div style={{ padding: "40px 20px", maxWidth: 800, margin: "0 auto" }}>
      <style>{`
        @keyframes shimmer {
          0% { background-position: -1000px 0; }
          100% { background-position: 1000px 0; }
        }
        .skeleton-pulse {
          animation: shimmer 2s infinite linear;
          background: linear-gradient(to right, #eef1f5 4%, #e2e7ee 25%, #eef1f5 36%);
          background-size: 1000px 100%;
          border-radius: 4px;
        }
      `}</style>
      <div className="skeleton-pulse" style={{ height: 40, width: "60%", marginBottom: 16 }}></div>
      <div className="skeleton-pulse" style={{ height: 20, width: "100%", marginBottom: 8 }}></div>
      <div className="skeleton-pulse" style={{ height: 20, width: "100%", marginBottom: 8 }}></div>
      <div className="skeleton-pulse" style={{ height: 20, width: "80%" }}></div>
    </div>
  );
}
