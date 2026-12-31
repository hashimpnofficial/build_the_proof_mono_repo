/** Original decorative artwork for page heroes. Always aria-hidden: nothing here carries information. */
import type { ReactNode } from "react";

const svg = { fill: "none", "aria-hidden": true, focusable: false } as const;

/** A fan of paper cards with one white card on top, used by most heroes. */
export function CardFan({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 360 250" className={className} preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="fan-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6aa5ff" /><stop offset="1" stopColor="#0f55e6" /></linearGradient>
        <linearGradient id="fan-green" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#5fd6a2" /><stop offset="1" stopColor="#14a673" /></linearGradient>
        <linearGradient id="fan-amber" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffd67a" /><stop offset="1" stopColor="#ffab24" /></linearGradient>
        <filter id="fan-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="#1c3f94" floodOpacity=".16" /></filter>
      </defs>
      <ellipse cx="190" cy="262" rx="170" ry="96" fill="#cfe0ff" opacity=".6" />
      <rect x="52" y="104" width="130" height="180" rx="14" fill="url(#fan-amber)" transform="rotate(-17 117 194)" />
      <rect x="210" y="112" width="120" height="170" rx="14" fill="url(#fan-green)" transform="rotate(17 270 197)" />
      <rect x="176" y="34" width="134" height="190" rx="14" fill="url(#fan-blue)" transform="rotate(15 243 129)" />
      <rect x="116" y="26" width="130" height="180" rx="14" fill="url(#fan-green)" opacity=".75" transform="rotate(-6 181 116)" />
      <g filter="url(#fan-shadow)" transform="rotate(7 188 170)"><rect x="104" y="50" width="172" height="240" rx="16" fill="#fff" />{children}</g>
    </svg>
  );
}

/** Handwritten lines on the white card, with a simple mark above them. */
export function FanLabel({ mark, lines }: { mark: "bolt" | "plane" | "bookmark"; lines: string[] }) {
  const marks = {
    bolt: <path d="M190 78l-30 40h20l-7 30 33-42h-21l5-28z" fill="#0b0b45" />,
    plane: <path d="M212 82l-58 24 22 9 8 24 28-57zm-36 33l22-20" fill="#0b0b45" stroke="#fff" strokeWidth="2" />,
    bookmark: <path d="M166 88a6 6 0 016-6h36a6 6 0 016 6v60l-24-16-24 16V88z" fill="#0062ff" />,
  };
  return <>{marks[mark]}{lines.map((line, i) => <text key={line} x="136" y={178 + i * 24} fontSize="22" fill="#0b0b45" className="font-note">{line}</text>)}</>;
}

/** An open door with light spilling out. */
export function DoorArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 320 240" className={className} preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id="door-in" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#0a1166" /><stop offset=".6" stopColor="#3c3bb0" /><stop offset="1" stopColor="#ffb07a" /></linearGradient>
        <linearGradient id="door-leaf" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#8fe3d0" /><stop offset="1" stopColor="#d8f6ef" /></linearGradient>
        <linearGradient id="door-light" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffc59a" /><stop offset=".5" stopColor="#f5b8e0" stopOpacity=".8" /><stop offset="1" stopColor="#8fd6ff" stopOpacity=".2" /></linearGradient>
      </defs>
      <circle cx="180" cy="170" r="120" fill="#d5e4ff" opacity=".6" />
      <path d="M132 196h108l70 46H60l72-46z" fill="url(#door-light)" />
      <path d="M96 78l40-26v148l-40 22V78z" fill="url(#door-leaf)" />
      <path d="M132 26l12-4v178h-12V26z" fill="#fff" />
      <path d="M144 22l98 24v148h-98V22z" fill="url(#door-in)" />
      <path d="M242 46l8 2v150l-8-4V46z" fill="#2b5fe0" />
      <path d="M144 200l46-30 52 24v6h-98z" fill="#ffc08d" opacity=".85" />
    </svg>
  );
}

/** A drawing tablet, a pen pot and a plant on a desk, used on the job page. */
export function DeskArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 460 260" className={className} preserveAspectRatio="xMaxYMax meet">
      <defs>
        <linearGradient id="desk-screen" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#dfeaff" /></linearGradient>
        <linearGradient id="desk-mark" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#5a9bff" /><stop offset="1" stopColor="#0052e0" /></linearGradient>
        <linearGradient id="desk-leaf" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#4cc487" /><stop offset="1" stopColor="#0f7a4b" /></linearGradient>
        <linearGradient id="desk-pot" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#d9e3f5" /></linearGradient>
        <filter id="desk-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="9" stdDeviation="9" floodColor="#1c3f94" floodOpacity=".22" /></filter>
      </defs>
      <circle cx="250" cy="130" r="190" fill="#b9d3ff" opacity=".5" />
      <path d="M0 260c70-60 180-84 300-78 70 4 120 12 160 26v52H0z" fill="#fff" opacity=".85" />
      <g filter="url(#desk-shadow)">
        <path d="M150 206h168l26 22a6 6 0 01-4 10H132a6 6 0 01-5-9l14-19a10 10 0 019-4z" fill="#c3cfe6" /><path d="M160 211h150l14 12H150z" fill="#93a3c4" />
        <g transform="rotate(-7 226 120)">
          <rect x="128" y="42" width="200" height="154" rx="14" fill="#10163a" /><rect x="141" y="54" width="174" height="130" rx="6" fill="url(#desk-screen)" />
          <rect x="196" y="78" width="46" height="46" rx="14" fill="url(#desk-mark)" /><rect x="222" y="104" width="46" height="46" rx="14" fill="#8dbbff" opacity=".9" /><circle cx="209" cy="138" r="15" fill="#2f74ee" opacity=".75" />
        </g>
      </g>
      <g filter="url(#desk-shadow)"><path d="M80 184l-15-66" stroke="#10163a" strokeWidth="8" strokeLinecap="round" /><path d="M66 122l-5-20" stroke="#2f74ee" strokeWidth="6" strokeLinecap="round" /><path d="M54 176h54l-4 48a10 10 0 01-10 9H68a10 10 0 01-10-9z" fill="#1c2350" /><ellipse cx="81" cy="176" rx="27" ry="7" fill="#0b0f2c" /></g>
      <g filter="url(#desk-shadow)">
        <path d="M398 160c-6-40-2-74 6-104 12 32 12 68 2 104zM396 162c-22-26-42-40-58-48 4 26 22 44 50 54zM408 162c20-30 34-42 48-50-2 28-14 46-40 56zM394 160c-18-34-24-58-26-80 22 16 34 42 34 76zM410 158c8-34 18-52 32-68 4 28-6 50-26 72z" fill="url(#desk-leaf)" />
        <path d="M372 158h62l-6 58a12 12 0 01-12 11h-26a12 12 0 01-12-11z" fill="url(#desk-pot)" />
      </g>
    </svg>
  );
}

/** A paper plane and the path it flew, for the corner of the apply form. */
export function PlaneArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 190 90" className={className}>
      <path d="M12 74c26-2 48-8 52-24 3-13-14-16-17-4-4 16 20 28 44 22 20-5 30-16 40-26" stroke="#fff" strokeWidth="2.5" strokeDasharray="5 6" strokeLinecap="round" />
      <path d="M182 8l-58 26 22 7 8 23z" fill="#fff" /><path d="M182 8l-36 33 3 21 7-13z" fill="#dbe8ff" />
    </svg>
  );
}

/** Soft overlapping sheets, used behind call-to-action banners and the Settings hero. */
export function SheetsArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 280 150" className={className} preserveAspectRatio="xMidYMax meet">
      <path d="M10 150C30 60 110 20 170 40s90 60 100 110H10z" fill="#cdd9ff" opacity=".55" />
      <rect x="60" y="40" width="90" height="130" rx="10" fill="#b9a8ff" opacity=".55" transform="rotate(-28 105 105)" />
      <rect x="100" y="16" width="96" height="150" rx="10" fill="#6fdac0" opacity=".75" transform="rotate(-12 148 90)" />
      <rect x="150" y="34" width="84" height="140" rx="10" fill="#ffc96b" opacity=".85" transform="rotate(14 192 104)" />
      <rect x="80" y="78" width="110" height="110" rx="10" fill="#5b9dff" opacity=".8" transform="rotate(-20 135 133)" />
    </svg>
  );
}

/** Large soft curves and a spark, used by the My proofs hero. */
export function WavesArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 520 240" className={className} preserveAspectRatio="xMaxYMid slice">
      <defs>
        <linearGradient id="wave-a" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#a9ccff" /><stop offset="1" stopColor="#e9d4fb" stopOpacity=".4" /></linearGradient>
        <linearGradient id="wave-b" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#cbd8ff" /><stop offset="1" stopColor="#f3dcfb" /></linearGradient>
        <linearGradient id="spark" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a77be6" /><stop offset="1" stopColor="#5b3aa8" /></linearGradient>
      </defs>
      <path d="M150 240C70 140 120 10 250 0h270v240H150z" fill="url(#wave-b)" opacity=".7" />
      <path d="M0 240c50-70 100-70 160-76 90-8 110-100 160-164h200v240H0z" fill="url(#wave-a)" opacity=".55" />
      <path d="M462 38c3 18 7 22 24 25-17 3-21 7-24 25-3-18-7-22-24-25 17-3 21-7 24-25z" fill="url(#spark)" />
    </svg>
  );
}

/** A leafy globe for the dark challenge spotlight, shown when the challenge has no cover image. */
export function GlobeArt({ className = "" }: { className?: string }) {
  return (
    <svg {...svg} viewBox="0 0 300 180" className={className} preserveAspectRatio="xMidYMax meet">
      <defs><radialGradient id="globe" cx=".35" cy=".3" r=".9"><stop stopColor="#5fc7e8" /><stop offset=".55" stopColor="#155e8a" /><stop offset="1" stopColor="#04182b" /></radialGradient></defs>
      <circle cx="182" cy="104" r="88" fill="url(#globe)" />
      <path d="M134 62c20-20 44-14 52-2s-14 18-8 32-18 26-34 14-24-30-10-44zM206 92c18-8 40 0 46 18s-14 44-34 40-16-18-10-28-14-24-2-30zM168 150c14-6 30 2 34 14s-20 22-34 16-12-26 0-30z" fill="#3f9d5a" />
      <path d="M22 62c54-18 96 10 102 62-50 16-96-12-102-62z" fill="#7fc45b" /><path d="M22 62c40 12 74 34 102 62" stroke="#d8f0bd" strokeWidth="2" />
    </svg>
  );
}
