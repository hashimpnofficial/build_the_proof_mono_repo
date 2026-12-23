import type { ReactNode } from "react";
import type { LucideIcon } from "@/lib/icons";

/** One settings topic: an icon, what it is, its state and main action on one line, then the details. */
export function SettingsCard({ icon: Icon, tone = "", title, id, description, badge, action, children }: {
  icon: LucideIcon; tone?: string; title: string; id?: string; description?: ReactNode; badge?: { text: string; good?: boolean }; action?: ReactNode; children?: ReactNode;
}) {
  return (
    <section className="wf-card" aria-labelledby={id}>
      <div className="wf-card-head">
        <div className="wf-card-title"><span className={"wf-tile " + tone} aria-hidden="true"><Icon size={22} /></span><div><h2 id={id}>{title}{badge && <span className={"badge" + (badge.good ? " badge-success" : "")}>{badge.text}</span>}</h2>{description && <p>{description}</p>}</div></div>
        {action}
      </div>
      {children}
    </section>
  );
}
