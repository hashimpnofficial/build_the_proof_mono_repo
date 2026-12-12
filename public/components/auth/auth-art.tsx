/** Original decorative artwork for the sign-in and sign-up cards. Sample shapes only: no real people, companies or results. */
const svg = { fill: "none", "aria-hidden": true, focusable: false } as const;
const font = { fontFamily: "var(--font-family-body)" } as const;

function Person({ x, y, r, tone }: { x: number; y: number; r: number; tone: "blue" | "rose" | "sand" }) {
  const t = { blue: ["#cfe2ff", "#8a5a44", "#2f6fe0"], rose: ["#f3dcee", "#b9785c", "#8a5bd6"], sand: ["#dfe3ff", "#6b4636", "#1f9a6c"] }[tone];
  const clip = `pp-${tone}-${x}-${y}`;
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 20})`}>
      <clipPath id={clip}><circle r="20" /></clipPath>
      <g clipPath={`url(#${clip})`}><circle r="20" fill={t[0]} /><ellipse cy="19" rx="14" ry="11" fill={t[2]} /><rect x="-3.4" y="3" width="6.8" height="8" rx="3" fill={t[1]} /><circle cy="-2.5" r="7.6" fill={t[1]} /><path d="M-8.4-2C-9-12 9-12 8.4-2 6-7-5-7-8.4-2z" fill="#1c1f3a" /></g>
    </g>
  );
}

const Shadow = ({ id }: { id: string }) => <filter id={id} x="-60%" y="-60%" width="220%" height="240%"><feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#2a55b8" floodOpacity=".18" /></filter>;

/** A tilted project board with an activity chart in front. */
export function BuilderWorkspaceArt() {
  return (
    <svg {...svg} viewBox="0 0 286 390" style={font}>
      <defs><Shadow id="bw-s" /><linearGradient id="bw-g" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#2f6bff" stopOpacity=".18" /><stop offset="1" stopColor="#2f6bff" stopOpacity="0" /></linearGradient></defs>
      <circle cx="196" cy="170" r="132" fill="#e3edff" /><circle cx="60" cy="280" r="92" fill="#edf3ff" />
      <g transform="rotate(8 150 200)">
        <rect x="22" y="72" width="330" height="222" rx="16" fill="#fbfcff" stroke="#dbe6fb" filter="url(#bw-s)" />
        <rect x="76" y="84" width="290" height="200" rx="12" fill="#fff" />
        <rect x="40" y="90" width="15" height="15" rx="4.5" fill="#0062ff" />
        <g stroke="#93a3c8" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <path d="M41 122h5l2 2.5h7v10H41z" /><rect x="41" y="158" width="13" height="13" rx="2.5" /><path d="M44 167v-3M47.5 167v-6M51 167v-4" /><path d="M42 194h8l4 4v11H42zM45 202h6M45 205.5h4" /><circle cx="47.5" cy="234" r="3.4" /><path d="M41 245c1-6 12-6 13 0" />
        </g>
        <text x="90" y="112" fontSize="16" fontWeight="700" fill="#0b0b45">Your Projects</text>
        {["#e4e0ff", "#cfeafd", "#d3f5e2", "#ffdfe1"].map((c, i) => <g key={c}><rect x={90 + i * 62} y="126" width="53" height="40" rx="8" fill={c} /><rect x={102 + i * 62} y="144" width="26" height="4" rx="2" fill="#0b0b45" opacity=".14" /><rect x={90 + i * 62} y="176" width="46" height="5" rx="2.5" fill="#e5ebf7" /><rect x={90 + i * 62} y="187" width="34" height="5" rx="2.5" fill="#eef2fa" /></g>)}
        <rect x="96" y="202" width="206" height="118" rx="14" fill="#fff" stroke="#e3ebfb" filter="url(#bw-s)" />
        <text x="112" y="230" fontSize="14" fontWeight="600" fill="#0b0b45">Your Activity</text>
        <path d="M110 290c22-2 34 6 52-4s22-22 40-14 24 4 36-12 22 4 32-8l16-18v66H110z" fill="url(#bw-g)" />
        <path d="M110 290c22-2 34 6 52-4s22-22 40-14 24 4 36-12 22 4 32-8l16-18" stroke="#0062ff" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** A tilted list of open roles with a small bar chart in front. */
export function CompanyWorkspaceArt() {
  const rows = [["Frontend Developer", "Active", "#d5f6e4", "#08693f", "blue"], ["Full Stack Engineer", "Active", "#e4efff", "#0050d6", "rose"], ["Backend Developer", "Draft", "#eceef6", "#4d5273", "sand"]] as const;
  return (
    <svg {...svg} viewBox="0 0 286 390" style={font}>
      <defs><Shadow id="cw-s" /><linearGradient id="cw-b" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5b9bff" /><stop offset="1" stopColor="#a9ccff" /></linearGradient></defs>
      <circle cx="196" cy="170" r="132" fill="#e8effc" /><circle cx="50" cy="290" r="88" fill="#f0f4fd" />
      <g transform="rotate(7 150 200)">
        <rect x="26" y="66" width="270" height="226" rx="16" fill="#fff" stroke="#dbe6fb" filter="url(#cw-s)" />
        <text x="44" y="98" fontSize="16" fontWeight="700" fill="#0b0b45">Hiring Pipeline</text>
        {rows.map(([name, status, bg, ink, tone], i) => (
          <g key={name} transform={`translate(0 ${i * 52})`}>
            <Person x={58} y={134} r={15} tone={tone} />
            <text x="82" y="131" fontSize="12.5" fontWeight="600" fill="#0b0b45">{name}</text><rect x="82" y="138" width={[70, 58, 64][i]} height="5" rx="2.5" fill="#e3e9f6" />
            <rect x="216" y="122" width="50" height="22" rx="11" fill={bg} /><text x="241" y="137" fontSize="11" fontWeight="600" textAnchor="middle" fill={ink}>{status}</text>
            {i < 2 && <path d="M44 160h220" stroke="#eef2fa" />}
          </g>
        ))}
        <rect x="84" y="262" width="198" height="84" rx="14" fill="#fff" stroke="#e3ebfb" filter="url(#cw-s)" />
        <text x="102" y="290" fontSize="14" fontWeight="600" fill="#0b0b45">Your Hires</text><rect x="102" y="304" width="56" height="6" rx="3" fill="#e3e9f6" /><rect x="102" y="317" width="38" height="6" rx="3" fill="#eef2fa" />
        {[14, 24, 35, 48].map((h, i) => <rect key={h} x={198 + i * 18} y={332 - h} width="11" height={h} rx="2.5" fill="url(#cw-b)" />)}
      </g>
    </svg>
  );
}

/** A portfolio page with a code badge. */
export function PortfolioArt() {
  return (
    <svg {...svg} viewBox="0 0 186 190" className="h-auto w-full">
      <defs><Shadow id="pa-s" /><linearGradient id="pa-i" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a9d2ff" /><stop offset="1" stopColor="#4d90ff" /></linearGradient><linearGradient id="pa-f" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#dfeaff" /></linearGradient></defs>
      <ellipse cx="130" cy="110" rx="112" ry="96" fill="#e8f0ff" opacity=".7" />
      <path d="M2 170h184" stroke="#c9d9f7" strokeWidth="4" strokeLinecap="round" />
      <rect x="22" y="10" width="200" height="160" rx="12" fill="#fff" stroke="#dde8fb" filter="url(#pa-s)" /><path d="M22 22a12 12 0 0112-12h188v24H22z" fill="#d9e7ff" />
      <circle cx="36" cy="22" r="4" fill="#9a6bff" /><circle cx="49" cy="22" r="4" fill="#fff" /><circle cx="62" cy="22" r="4" fill="#4aa8ff" />
      <rect x="38" y="50" width="12" height="42" rx="6" fill="#eef3fd" /><rect x="60" y="50" width="50" height="42" rx="7" fill="url(#pa-i)" /><path d="M64 88l13-17 9 10 6-7 14 14z" fill="#1f6bf2" />
      {[[122, 54, 46], [122, 69, 66], [122, 84, 40], [38, 108, 44], [38, 124, 76], [38, 140, 64]].map(([x, y, w]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height="7" rx="3.5" fill="#dfe8fb" />)}
      <g filter="url(#pa-s)"><rect x="106" y="112" width="66" height="60" rx="12" fill="url(#pa-f)" stroke="#e3ecfd" /></g>
      <path d="M128 131l-11 11 11 11M150 131l11 11-11 11M143 128l-8 28" stroke="#0062ff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A shortlist of people with a briefcase badge. */
export function CandidatesArt() {
  return (
    <svg {...svg} viewBox="0 0 200 200" className="h-auto w-full">
      <defs><Shadow id="ca-s" /><linearGradient id="ca-b" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#3d8bff" /><stop offset="1" stopColor="#0052ea" /></linearGradient></defs>
      <circle cx="112" cy="104" r="96" fill="#e9eefc" opacity=".8" />
      <rect x="16" y="18" width="168" height="168" rx="14" fill="#fbfcff" stroke="#e0e8f9" filter="url(#ca-s)" />
      {(["blue", "rose", "sand"] as const).map((tone, i) => <g key={tone}><Person x={52} y={56 + i * 47} r={17} tone={tone} />{[[40, 0], [76, 12], [54, 22]].map(([w, dy]) => <rect key={dy} x="80" y={44 + i * 47 + dy} width={w} height="6" rx="3" fill={dy ? "#e1e8f8" : "#cfdaf5"} />)}</g>)}
      <g filter="url(#ca-s)"><rect x="136" y="128" width="46" height="44" rx="11" fill="url(#ca-b)" /></g>
      <path d="M147 145h24a2 2 0 012 2v12a3 3 0 01-3 3h-22a3 3 0 01-3-3v-12a2 2 0 012-2zM154 145v-3a2 2 0 012-2h6a2 2 0 012 2v3M145 152h28" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}
