/**
 * Minimal loading skeletons. Neutral blocks with a soft shimmer that mirror the real layout.
 * Styles live in app/globals.css under `.sk*`; colours come from the --skeleton-* tokens.
 * Kept free of hooks so it can also be used from server components and `loading.tsx`.
 */
import type { CSSProperties, ReactNode } from "react";

type Size = number | string;
const px = (v?: Size) => (typeof v === "number" ? `${v}px` : v);

function Line({ w = "100%", h = 12, style }: { w?: Size; h?: Size; style?: CSSProperties }) {
  return <span className="sk sk-line" aria-hidden="true" style={{ width: px(w), height: px(h), ...style }} />;
}
function Block({ w = "100%", h = 120, r, style }: { w?: Size; h?: Size; r?: Size; style?: CSSProperties }) {
  return <span className="sk sk-block" aria-hidden="true" style={{ width: px(w), height: px(h), ...(r !== undefined ? { borderRadius: px(r) } : {}), ...style }} />;
}
function Circle({ size = 40 }: { size?: Size }) {
  return <span className="sk sk-circle" aria-hidden="true" style={{ width: px(size), height: px(size) }} />;
}
export const Sk = { Line, Block, Circle };

/** Wrapper that announces the loading state once instead of every block. */
function Frame({ children, label = "Loading", className = "" }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <div className={`sk-frame ${className}`.trim()} role="status" aria-busy="true" aria-live="polite">
      <span className="sk-sr">{label}…</span>
      {children}
    </div>
  );
}

export function ListSkeleton({ rows = 5, label }: { rows?: number; label?: string }) {
  return (
    <Frame label={label} className="sk-list">
      {Array.from({ length: rows }, (_, i) => (
        <div className="sk-row" key={i}>
          <Circle size={40} />
          <div className="sk-col"><Line w={`${48 + ((i * 13) % 30)}%`} h={13} /><Line w={`${28 + ((i * 17) % 26)}%`} h={10} /></div>
        </div>
      ))}
    </Frame>
  );
}

export function CardGridSkeleton({ cards = 6, label }: { cards?: number; label?: string }) {
  return (
    <Frame label={label} className="sk-grid">
      {Array.from({ length: cards }, (_, i) => (
        <div className="sk-card" key={i}>
          <Block h={132} r={10} />
          <Line w="72%" h={14} />
          <Line w="46%" h={10} />
        </div>
      ))}
    </Frame>
  );
}

function DashboardBody() {
  return (
    <>
      <div className="sk-col sk-gap-sm"><Line w={110} h={10} /><Line w="42%" h={26} /><Line w="58%" h={12} /></div>
      <div className="sk-stats">{[0, 1, 2, 3].map(i => <div className="sk-card" key={i}><Line w="40%" h={10} /><Line w="30%" h={24} /></div>)}</div>
      <div className="sk-list">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="sk-row" key={i}><Block w={48} h={48} r={10} /><div className="sk-col"><Line w={`${52 + ((i * 11) % 28)}%`} h={13} /><Line w="30%" h={10} /></div></div>
        ))}
      </div>
    </>
  );
}

export function DashboardSkeleton({ label }: { label?: string }) {
  return <Frame label={label} className="sk-page"><DashboardBody /></Frame>;
}

export function DetailSkeleton({ label }: { label?: string }) {
  return (
    <Frame label={label} className="sk-page sk-narrow">
      <Line w={90} h={10} />
      <Line w="64%" h={30} />
      <div className="sk-row"><Circle size={36} /><div className="sk-col"><Line w={140} h={12} /><Line w={90} h={10} /></div></div>
      <Block h={200} r={12} />
      <div className="sk-col"><Line h={12} /><Line h={12} /><Line w="86%" h={12} /><Line w="58%" h={12} /></div>
    </Frame>
  );
}

export function FormSkeleton({ fields = 4, label }: { fields?: number; label?: string }) {
  return (
    <Frame label={label} className="sk-page sk-narrow">
      <Line w="38%" h={22} />
      {Array.from({ length: fields }, (_, i) => (
        <div className="sk-col sk-gap-sm" key={i}><Line w={96} h={10} /><Block h={40} r={8} /></div>
      ))}
      <Block w={120} h={40} r={8} />
    </Frame>
  );
}

/** Whole-app placeholder shown while the session is restored: sidebar, top bar and a content slot. */
export function ShellSkeleton({ label = "Loading your workspace", children }: { label?: string; children?: ReactNode }) {
  return (
    <Frame label={label} className="sk-shell">
      <aside className="sk-side sk-rail">
        <Circle size={32} />
        <Circle size={36} />
        {Array.from({ length: 7 }, (_, i) => <div className="sk-rail-item" key={i}><Block w={40} h={32} r={10} /><Line w={44} h={8} /></div>)}
      </aside>
      <div className="sk-main">
        <div className="sk-top"><Line w={180} h={14} /><Circle size={34} /></div>
        {children ?? <div className="sk-page"><DashboardBody /></div>}
      </div>
    </Frame>
  );
}
