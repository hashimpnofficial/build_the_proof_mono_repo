"use client";
import type { ReactNode } from "react";

/** Banner at the top of a list page: what it is, one line of context and decorative artwork. */
export function PageHero({ eyebrow, title, text, art, action }: { eyebrow: string; title: ReactNode; text: string; art: ReactNode; action?: ReactNode }) {
  return (
    <header className="page-hero">
      <div className="page-hero-copy"><p className="page-hero-eyebrow">{eyebrow}</p><h1 className="page-hero-title">{title}</h1><p className="page-hero-text">{text}</p>{action}</div>
      <div className="page-hero-art" aria-hidden="true">{art}</div>
    </header>
  );
}

/* Original drawings. Decoration only: they carry no information. */
const svg = { fill: "none", focusable: false } as const;

export function BriefcaseArt() {
  return (
    <svg {...svg} viewBox="0 0 420 210" preserveAspectRatio="xMaxYMid meet">
      <defs>
        <linearGradient id="bc-lid" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#3b82f6" /><stop offset="1" stopColor="#1d4ed8" /></linearGradient>
        <linearGradient id="bc-body" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#1e40af" /><stop offset="1" stopColor="#152e7a" /></linearGradient>
        <filter id="bc-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#1c3f94" floodOpacity=".22" /></filter>
      </defs>
      <circle cx="300" cy="120" r="150" fill="#b9d6ff" opacity=".45" /><path d="M20 210c40-90 130-120 210-96s150 10 190 96H20z" fill="#9cc5ff" opacity=".45" />
      <path d="M96 62l14 22M74 92l24 10M128 44l5 24" stroke="#5b9bff" strokeWidth="8" strokeLinecap="round" />
      <g filter="url(#bc-shadow)">
        <path d="M212 60V46a14 14 0 0114-14h44a14 14 0 0114 14v14" stroke="#152e7a" strokeWidth="12" />
        <rect x="160" y="58" width="176" height="126" rx="18" fill="url(#bc-body)" /><path d="M160 76a18 18 0 0118-18h140a18 18 0 0118 18v28c-50 22-126 22-176 0V76z" fill="url(#bc-lid)" />
        <rect x="234" y="104" width="28" height="30" rx="7" fill="#eef4ff" />
      </g>
      <g filter="url(#bc-shadow)" transform="rotate(8 350 150)">
        <rect x="292" y="106" width="112" height="82" rx="12" fill="#fff" /><circle cx="318" cy="132" r="9" fill="#2563eb" /><path d="M303 158c1-18 29-18 30 0z" fill="#2563eb" />
        <path d="M344 128h44M344 142h34M344 156h40M304 172h82" stroke="#c4d7fb" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** A candidate's page on top of a folder, with a paper plane: applications arriving. */
export function ApplicationsArt() {
  return (
    <svg {...svg} viewBox="0 0 420 210" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <linearGradient id="ap-back" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7fb0ff" /><stop offset="1" stopColor="#0d5be8" /></linearGradient>
        <linearGradient id="ap-page" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#e3edff" /></linearGradient>
        <filter id="ap-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#1c3f94" floodOpacity=".2" /></filter>
      </defs>
      <path d="M0 210C70 130 150 90 220 0h200v210z" fill="#b5d2ff" opacity=".5" /><path d="M330 210c30-50 60-70 90-86v86z" fill="#fff" opacity=".45" />
      <g filter="url(#ap-shadow)"><rect x="66" y="78" width="150" height="190" rx="16" fill="url(#ap-back)" transform="rotate(-17 140 170)" /></g>
      <g filter="url(#ap-shadow)" transform="rotate(-10 220 150)">
        <rect x="122" y="34" width="186" height="240" rx="16" fill="url(#ap-page)" /><rect x="140" y="54" width="56" height="58" rx="14" fill="#cfe0ff" /><circle cx="168" cy="76" r="11" fill="#1267f1" /><path d="M150 103c2-20 34-20 36 0z" fill="#1267f1" />
        <path d="M212 64h74M212 80h50M212 96h38M142 134h98M142 150h64M142 166h118M142 182h84" stroke="#b7cffb" strokeWidth="7" strokeLinecap="round" />
      </g>
      <g filter="url(#ap-shadow)"><circle cx="318" cy="106" r="40" fill="#0b5cff" /><path d="M298 108l42-20-12 40-11-13z" fill="#fff" /><path d="M340 88l-23 27 1 14 6-9z" fill="#cfe0ff" /></g>
      <path d="M350 56l-5-15M364 64l12-14M371 78l16-4" stroke="#0b5cff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function TalentArt() {
  return (
    <svg {...svg} viewBox="0 0 420 210" preserveAspectRatio="xMaxYMid slice">
      <defs><linearGradient id="ta-a" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#a9ccff" /><stop offset="1" stopColor="#d9e0ff" stopOpacity=".4" /></linearGradient></defs>
      <path d="M60 210C20 120 90 10 210 0h210v210H60z" fill="#d6e4ff" opacity=".7" /><path d="M0 210c50-60 90-60 140-66 80-8 90-90 130-144h150v210H0z" fill="url(#ta-a)" opacity=".6" />
      {[[228, 44, "#2563eb"], [304, 66, "#14a673"], [266, 112, "#e8a200"]].map(([x, y, color], i) => <g key={i}><rect x={Number(x)} y={Number(y)} width="92" height="66" rx="12" fill="#fff" stroke="#dbe6fb" /><rect x={Number(x) + 8} y={Number(y) + 8} width="76" height="30" rx="7" fill={String(color)} opacity=".85" /><circle cx={Number(x) + 15} cy={Number(y) + 51} r="6" fill={String(color)} opacity=".5" /><path d={`M${Number(x) + 27} ${Number(y) + 51}h44`} stroke="#c4d7fb" strokeWidth="6" strokeLinecap="round" /></g>)}
    </svg>
  );
}

export function SavedArt() {
  return (
    <svg {...svg} viewBox="0 0 420 210" preserveAspectRatio="xMaxYMax meet">
      <ellipse cx="290" cy="222" rx="160" ry="84" fill="#cfe0ff" opacity=".7" />
      <rect x="176" y="72" width="104" height="160" rx="14" fill="#ffc355" transform="rotate(-15 228 152)" /><rect x="308" y="78" width="100" height="150" rx="14" fill="#35bd86" transform="rotate(16 358 152)" />
      <rect x="284" y="26" width="108" height="170" rx="14" fill="#2f74ee" transform="rotate(10 338 110)" />
      <g transform="rotate(4 290 130)"><rect x="222" y="40" width="136" height="200" rx="16" fill="#fff" stroke="#dbe6fb" /><path d="M264 76a6 6 0 016-6h40a6 6 0 016 6v62l-26-17-26 17V76z" fill="#1a73e8" /><path d="M248 164h84M248 180h56" stroke="#d4e2fb" strokeWidth="8" strokeLinecap="round" /></g>
    </svg>
  );
}

export function ChallengeArt() {
  return (
    <svg {...svg} viewBox="0 0 420 210" preserveAspectRatio="xMaxYMid slice">
      <path d="M40 210C20 110 120 20 230 14S420 60 420 60v150H40z" fill="#cfe1ff" opacity=".75" /><path d="M120 210c20-60 90-96 160-90s110 40 140 90z" fill="#a9ccff" opacity=".6" />
      <rect x="150" y="128" width="78" height="82" rx="10" fill="#fff" stroke="#dbe6fb" /><rect x="228" y="92" width="84" height="118" rx="10" fill="#2563eb" /><rect x="312" y="148" width="78" height="62" rx="10" fill="#fff" stroke="#dbe6fb" />
      <rect x="164" y="142" width="50" height="30" rx="6" fill="#14a673" /><rect x="326" y="162" width="50" height="24" rx="6" fill="#ef7d57" />
      <path d="M250 28h40v20a20 20 0 01-40 0z" fill="#f5b51b" /><path d="M250 34h-10c0 14 5 20 13 21M290 34h10c0 14-5 20-13 21" stroke="#f5b51b" strokeWidth="5" strokeLinecap="round" /><path d="M270 66v12M258 82h24" stroke="#c98b00" strokeWidth="7" strokeLinecap="round" />
      <path d="M262 142l8 8 14-16" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
