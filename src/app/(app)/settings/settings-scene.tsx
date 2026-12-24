import type { ReactNode } from "react";

/**
 * ภาพหัวของแต่ละหัวข้อตั้งค่า (เจ้าของเลือกแบบ 25 ธ.ค. 2569) ช่อง 160×92
 * ขยับด้วย CSS ใน app/settings-scene.css · ปิดภาพเคลื่อนไหวในเครื่อง = ภาพนิ่ง
 */
export type SceneKey = "business" | "places" | "payment" | "billing" | "utilities" | "contract" | "documents" | "alerts";

const LINE = { stroke: "#111", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const SCENES: Record<SceneKey, { bg: string; art: ReactNode }> = {
  business: {
    bg: "#cfeaff",
    art: (
      <>
        <g {...LINE}>
          <rect x="42" y="38" width="76" height="46" fill="#fff" />
          <rect x="52" y="48" width="26" height="24" fill="#bfe6ff" />
          <rect x="88" y="52" width="20" height="32" fill="#ffd21f" />
          <path d="M36 38l8-18h72l8 18z" fill="#fff" />
          <path d="M44 20h14.4L55 38H36zM72.8 20h14.4v18H71zM101.6 20H116l8 18h-19z" fill="#f2555a" stroke="none" />
          <path d="M36 38l8-18h72l8 18z" fill="none" />
        </g>
        <circle cx="103" cy="69" r="1.9" />
        <g className="sc-swing" style={{ transformOrigin: "65px 50px" }}>
          <path d="M58 56l7-6 7 6" fill="none" stroke="#111" strokeWidth="1.8" />
          <rect x="55" y="56" width="20" height="10" rx="2.5" fill="#fff6cc" {...LINE} strokeWidth="1.8" />
        </g>
      </>
    ),
  },
  places: {
    bg: "#fff0b8",
    art: (
      <>
        <g {...LINE}>
          <rect x="28" y="50" width="34" height="34" fill="#fff" />
          <path d="M23 52l22-18 22 18z" fill="#43b581" />
          <rect x="40" y="66" width="11" height="18" fill="#ffd21f" />
          <rect x="98" y="50" width="34" height="34" fill="#fff" />
          <path d="M93 52l22-18 22 18z" fill="#4aa3f0" />
          <rect x="110" y="66" width="11" height="18" fill="#ffd21f" />
        </g>
        <path d="M66 82h28" stroke="#111" strokeWidth="2.4" strokeDasharray="4 5" />
        <g className="sc-hop">
          <path d="M80 60q-14-15-14-26a14 14 0 0 1 28 0q0 11-14 26z" fill="#f2555a" {...LINE} />
          <circle cx="80" cy="34" r="5" fill="#fff" {...LINE} />
        </g>
      </>
    ),
  },
  payment: {
    bg: "#c9f2dc",
    art: (
      <>
        <g {...LINE}>
          <path d="M58 74v10M100 74v10" strokeWidth="9" />
          <path d="M58 74v9M100 74v9" stroke="#ff9fb2" strokeWidth="4.6" />
          <ellipse cx="78" cy="60" rx="36" ry="24" fill="#ffb3c1" />
          <path d="M98 40l12-7 1 15z" fill="#ff9fb2" />
          <rect x="107" y="54" width="13" height="16" rx="6" fill="#ff9fb2" />
          <path d="M42 58q-9 0-7-9 6 0 5 6" fill="none" />
          <path d="M70 39h16" strokeWidth="3.6" />
        </g>
        <circle cx="98" cy="54" r="2.8" />
        <path d="M112 60v4M116 60v4" stroke="#111" strokeWidth="1.8" strokeLinecap="round" />
        <g className="sc-drop">
          <circle cx="78" cy="20" r="9.5" fill="#ffd21f" {...LINE} />
          <path d="M78 15.5v9" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </>
    ),
  },
  billing: {
    bg: "#ffe3c9",
    art: (
      <>
        <g {...LINE}>
          <rect x="36" y="22" width="60" height="56" rx="8" fill="#fff" />
          <path d="M36 38V30q0-8 8-8h44q8 0 8 8v8z" fill="#f2555a" />
          <path d="M52 16v11M80 16v11" />
        </g>
        <path
          d="M45 46h9v8h-9zM61 46h9v8h-9zM77 46h9v8h-9zM45 61h9v8h-9zM77 61h9v8h-9z"
          fill="#d9e5dd"
          stroke="#d9e5dd"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <rect className="sc-pulse" x="59" y="59" width="13" height="12" rx="3" fill="#ffd21f" stroke="#111" strokeWidth="2" />
        <g className="sc-slide">
          <path d="M98 36h30v44l-5-4-5 4-5-4-5 4-5-4-5 4z" fill="#fffdf2" {...LINE} />
          <path d="M105 46h16M105 54h16M105 62h9" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </>
    ),
  },
  utilities: {
    bg: "#d5e6ff",
    art: (
      <>
        <circle className="sc-glow" cx="58" cy="42" r="27" fill="#fff3b0" />
        <g {...LINE}>
          <path d="M58 1v20" />
          <path d="M46 41a12 12 0 1 1 24 0q0 6-5 10v6H51v-6q-5-4-5-10z" fill="#ffd21f" />
          <path d="M52 61h12" />
        </g>
        <g className="sc-slide">
          <path d="M106 32q15 18 15 28a15 15 0 0 1-30 0q0-10 15-28z" fill="#4db5ee" {...LINE} />
          <path d="M98 62q1 7 7 8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      </>
    ),
  },
  contract: {
    bg: "#e5dafd",
    art: (
      <>
        <g {...LINE}>
          <path d="M44 12h52l14 14v58H44z" fill="#fff" />
          <path d="M96 12v14h14" fill="#e9defb" />
        </g>
        <path d="M54 30h32M54 40h44M54 50h36" stroke="#c9bfe0" strokeWidth="3.6" strokeLinecap="round" />
        <path
          className="sc-ink"
          d="M56 72q6-14 10-4t9-3 8 3 12-4"
          fill="none"
          stroke="#2b50d8"
          strokeWidth="2.8"
          strokeLinecap="round"
          pathLength={1}
        />
        <path className="sc-pen" d="M98 66l22-28 9 7-22 28-11 4z" fill="#ffd21f" {...LINE} />
      </>
    ),
  },
  documents: {
    bg: "#ffd9e2",
    art: (
      <>
        <rect x="34" y="60" width="92" height="22" rx="4" fill="#fff" {...LINE} />
        <text x="80" y="76" textAnchor="middle" fontSize="13" fontWeight="700" fill="#d3372d">
          INV-0001
        </text>
        <path
          className="sc-press"
          d="M62 56h36v-7q0-5-6-5h-5q-2-8 2-15 3-12-9-12t-9 12q4 7 2 15h-5q-6 0-6 5z"
          fill="#8c5bd6"
          {...LINE}
        />
      </>
    ),
  },
  alerts: {
    bg: "#d6f0ee",
    art: (
      <>
        <g className="sc-ring" style={{ transformOrigin: "80px 14px" }}>
          <g {...LINE}>
            <path d="M73 74a7 7 0 0 0 14 0" fill="#111" />
            <path d="M52 70q8-8 8-26 0-22 20-24 20 2 20 24 0 18 8 26z" fill="#ffd21f" />
            <path d="M80 20v-6" />
          </g>
          <path d="M69 48q0-14 9-17" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
        <path
          className="sc-wave"
          d="M40 34q-7 10 0 22M120 34q7 10 0 22"
          fill="none"
          stroke="#111"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </>
    ),
  },
};

export const sceneBg = (k: SceneKey) => SCENES[k].bg;

export function SettingsScene({ name, className }: { name: SceneKey; className?: string }) {
  return (
    <svg viewBox="0 0 160 92" aria-hidden className={className}>
      {SCENES[name].art}
    </svg>
  );
}
