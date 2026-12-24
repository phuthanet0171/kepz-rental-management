import type { ReactNode } from "react";

/** ไอคอนการ์ตูนของสิ่งที่ต้องทำต่อ (ช่อง 64×64) และตาโตของรถบนถนนหน้าตั้งค่าเสร็จ · การขยับอยู่ใน globals.css · รูปของเช่าอยู่ที่ rental-toon.tsx */
const INK = "#111111";

/** ตา 2 จุด + ปากยิ้ม */
function Smile({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  const mid = (x1 + x2) / 2;
  return (
    <>
      <g className="toon-blink" fill={INK}>
        <circle cx={x1} cy={y} r="3.2" />
        <circle cx={x2} cy={y} r="3.2" />
      </g>
      <path d={`M${mid - 5} ${y + 6}q5 6 10 0`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </>
  );
}

/** ตากลมโตมีประกาย */
export function BigEyes({ x1, x2, y, rx, ry }: { x1: number; x2: number; y: number; rx: number; ry: number }) {
  return (
    <g className="toon-blink">
      {[x1, x2].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fff" />
          <circle cx={x + 1} cy={y + 2} r={rx * 0.55} fill={INK} />
          <circle cx={x + rx * 0.3} cy={y - ry * 0.2} r={rx * 0.2} fill="#fff" />
        </g>
      ))}
    </g>
  );
}

function Line({ children }: { children: ReactNode }) {
  return (
    <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      {children}
    </g>
  );
}

export type StepToonName = "tenant" | "contract" | "bill" | "book" | "calendar" | "daily" | "plan";

/** ไอคอนของสิ่งที่ต้องทำต่อ */
export function StepToon({ name }: { name: StepToonName }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className="size-full overflow-visible">
      {name === "tenant" && (
        <>
          <Line>
            <path d="M23 18v-6a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v6" fill="none" />
            <rect x="7" y="18" width="50" height="38" rx="9" fill="#7cc8f5" />
          </Line>
          <Smile x1={24} x2={40} y={34} />
        </>
      )}
      {name === "contract" && (
        <>
          <Line>
            <path d="M14 6h26l12 12v40H14z" fill="#fff" />
            <path d="M40 6v12h12" fill="none" />
          </Line>
          <Smile x1={26} x2={40} y={30} />
          <path d="M23 49q4-6 7 0t7 0 6-1" fill="none" stroke="#1d4ed8" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {name === "bill" && (
        <>
          <Line>
            <path d="M12 6h40v50l-7-5-6.5 5-6.5-5-6.5 5-6.5-5-7 5z" fill="#b6ecc0" />
            <path d="M22 41h20" fill="none" />
          </Line>
          <Smile x1={25} x2={39} y={22} />
        </>
      )}
      {name === "book" && (
        <>
          <Line>
            <rect x="8" y="11" width="48" height="46" rx="8" fill="#fff" />
            <path d="M8 25v-6a8 8 0 0 1 8-8h32a8 8 0 0 1 8 8v6z" fill="#ff8f8f" />
            <path d="M20 6v9M44 6v9" fill="none" />
          </Line>
          <Smile x1={24} x2={40} y={37} />
        </>
      )}
      {name === "calendar" && (
        <>
          <Line>
            <path d="M43 43l14 14" fill="none" strokeWidth="8" />
            <circle cx="28" cy="28" r="21" fill="#dff3ff" />
          </Line>
          <Smile x1={20} x2={36} y={25} />
        </>
      )}
      {name === "daily" && (
        <>
          <Line>
            <circle cx="32" cy="32" r="25" fill="#ffd21f" />
          </Line>
          <Smile x1={24} x2={40} y={28} />
        </>
      )}
      {name === "plan" && (
        <>
          <Line>
            <path d="M6 14l17-6 18 6 17-6v42l-17 6-18-6-17 6z" fill="#b6ecc0" />
            <path d="M23 8v7M41 49v7" fill="none" />
          </Line>
          <Smile x1={24} x2={40} y={28} />
        </>
      )}
    </svg>
  );
}
