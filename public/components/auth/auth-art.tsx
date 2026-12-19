/** Original decorative artwork for the workspace cards on the sign-in page. Sample shapes only: no real people, companies or results. */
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
