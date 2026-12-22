import type { ReactNode } from "react";
import "./lost-page.css";

/*
 * What people see when a page is missing or breaks. Same file in all three apps; each app
 * supplies its own links. `inside` is for the signed-in shell, which already has a <main>.
 */
export function LostPage({ kind = "missing", title, text, inside = false, home, children }: { kind?: "missing" | "broken"; title: string; text: string; inside?: boolean; home?: string; children: ReactNode }) {
  const Frame = inside ? "div" : "main";
  return (
    <Frame {...(inside ? {} : { id: "main-content" })} className={`lost ${inside ? "is-inside" : ""}`}>
      {home && <a className="lost-home" href={home}>Build The Proof</a>}
      <div className="lost-body">
        <LostArt broken={kind === "broken"} />
        <h1>{title}</h1>
        <p>{text}</p>
        <div className="lost-actions">{children}</div>
      </div>
    </Frame>
  );
}

/** A row of work with one piece missing (or slipped out of place). */
function LostArt({ broken }: { broken: boolean }) {
  return (
    <svg className="lost-art" viewBox="0 0 520 190" aria-hidden="true" focusable="false">
      <rect x="4" y="28" width="156" height="126" rx="18" fill="#cfe0ff" />
      <rect x="22" y="46" width="120" height="90" rx="6" fill="#fff" />
      <rect x="34" y="58" width="46" height="8" rx="4" fill="#1a73e8" />
      <path d="M34 124v-20h14v20zm20 0V92h14v32zm20 0V80h14v44zm20 0v-26h14v26z" fill="#8ab4f8" />
      <rect x="360" y="28" width="156" height="126" rx="18" fill="#cdebd6" />
      <rect x="378" y="46" width="120" height="90" rx="6" fill="#fff" />
      <circle cx="406" cy="78" r="16" fill="#81c995" />
      <path d="M378 130v-8l34-26 26 20 24-32 36 34v12a6 6 0 0 1-6 6H384a6 6 0 0 1-6-6z" fill="#34a853" opacity=".75" />
      {broken ? (
        <g transform="rotate(-9 260 95)">
          <rect x="182" y="28" width="156" height="126" rx="18" fill="#fbd9cb" />
          <path d="M200 52a6 6 0 0 1 6-6h50l-10 26 18 14-14 22 8 28h-52a6 6 0 0 1-6-6z" fill="#fff" />
          <path d="M268 46h46a6 6 0 0 1 6 6v78a6 6 0 0 1-6 6h-44l-8-26 14-24-18-14z" fill="#fff" />
        </g>
      ) : (
        <>
          <rect x="183.5" y="29.5" width="153" height="123" rx="17" fill="#f8fafd" stroke="#8c99ad" strokeWidth="3" strokeDasharray="10 9" />
          <path d="M247 82c0-8 6-13 13.5-13S274 74 274 81c0 9-13 10-13 20" fill="none" stroke="#5f6b7e" strokeWidth="6" strokeLinecap="round" />
          <circle cx="261" cy="114" r="4" fill="#5f6b7e" />
        </>
      )}
    </svg>
  );
}
