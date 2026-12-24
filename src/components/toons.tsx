import type { ReactNode } from "react";
import { CatFace, DogFace } from "./pets";
import type { Category } from "@/lib/categories";

/** ตัวการ์ตูนของแอป: ของเช่าทุกหมวด (สัญลักษณ์หมวด + ถนนหน้าตั้งค่าเสร็จ) และไอคอนของสิ่งที่ต้องทำต่อ (ช่อง 64×64 · การขยับอยู่ใน globals.css) */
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

/** สีสำรอง: ให้เช่าหมวดเดียว ของบนรถจะได้ไม่เหมือนกันหมด */
const ALT = ["#7cc8f5", "#b6ecc0"];

/** ของเช่า 1 ชิ้น (ใส่ใน <svg> ช่อง 64×64) · alt = สีสำรองลำดับที่เท่าไร */
export function RentalToon({ category, alt = 0 }: { category: Category; alt?: number }) {
  const c = (main: string) => (alt > 0 ? ALT[(alt - 1) % ALT.length] : main);
  switch (category) {
    case "dorm":
      return (
        <>
          <Line>
            <rect x="14" y="5" width="36" height="54" rx="6" fill={c("#ffb27a")} />
          </Line>
          <Smile x1={25} x2={38} y={26} />
          <circle cx="43" cy="42" r="3" fill={INK} />
        </>
      );
    case "office":
      return (
        <>
          <Line>
            <rect x="11" y="5" width="42" height="54" rx="5" fill={c("#ffe07a")} />
          </Line>
          <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
            <path d="M18 12h7v7h-7zM28.5 12h7v7h-7zM39 12h7v7h-7z" fill="#dff3ff" />
            <path d="M26 59V48h12v11z" fill="#7cc8f5" />
          </g>
          <Smile x1={24} x2={40} y={30} />
        </>
      );
    case "storage":
      return (
        <>
          <Line>
            <path d="M7 22l8-11h34l8 11z" fill="#f0c48f" />
            <rect x="7" y="22" width="50" height="36" rx="4" fill={c("#d9a066")} />
          </Line>
          <Smile x1={24} x2={40} y={37} />
        </>
      );
    case "parking":
      return (
        <>
          <Line>
            <path d="M32 46v13" fill="none" />
            <rect x="9" y="4" width="46" height="43" rx="11" fill={alt > 0 ? c("") : "#7cc8f5"} />
          </Line>
          <text x="32" y="25" textAnchor="middle" fontSize="19" fontWeight="700" fill={INK}>
            P
          </text>
          <Smile x1={24} x2={40} y={31} />
        </>
      );
    case "market":
      return (
        <>
          <Line>
            <path d="M11 24v34M53 24v34" fill="none" />
            <rect x="8" y="36" width="48" height="22" rx="4" fill="#fff6cc" />
            <path
              d="M10 7h44l5 14a6.5 6.5 0 0 1-13.5 0 6.5 6.5 0 0 1-13.5 0 6.5 6.5 0 0 1-13.5 0 6.5 6.5 0 0 1-13.5 0z"
              fill={c("#ff8f8f")}
            />
          </Line>
          <Smile x1={24} x2={40} y={44} />
        </>
      );
    case "vehicle":
      return (
        <>
          <Line>
            <rect x="11" y="46" width="11" height="13" rx="4" fill={INK} />
            <rect x="42" y="46" width="11" height="13" rx="4" fill={INK} />
            <path d="M14 27l5-15h26l5 15z" fill="#dff3ff" />
            <rect x="5" y="26" width="54" height="25" rx="9" fill={c("#ff8f8f")} />
          </Line>
          <BigEyes x1={17} x2={47} y={37} rx={7} ry={7.5} />
          <path d="M26 42q6 7 12 0" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </>
      );
    case "clothing":
      return (
        <>
          <Line>
            <path d="M22 5l5 9h10l5-9 5 5-6 15 15 32q-24 6-48 0l15-32-6-15z" fill={c("#f9a8d4")} />
          </Line>
          <Smile x1={25} x2={39} y={37} />
        </>
      );
    case "jewelry":
      return (
        <>
          <circle cx="32" cy="45" r="14" fill="none" stroke={INK} strokeWidth="9" />
          <circle cx="32" cy="45" r="14" fill="none" stroke="#ffd21f" strokeWidth="4" />
          <Line>
            <path d="M19 4h26l9 11-22 20-22-20z" fill={c("#a5e3f7")} />
          </Line>
          <Smile x1={25} x2={39} y={15} />
        </>
      );
    case "equipment":
      return (
        <>
          <Line>
            <path d="M32 6v-3M32 7l27 50H5z" fill={c("#fdba74")} />
          </Line>
          <Smile x1={25} x2={39} y={36} />
        </>
      );
    case "misc":
      return (
        <>
          <g transform="translate(24 1) scale(.4)">
            <DogFace line={4.4} />
          </g>
          <g transform="translate(0 20) scale(.43)">
            <CatFace line={4.1} />
          </g>
        </>
      );
    default:
      return (
        <>
          <Line>
            <path d="M32 60C14 42 9 33 9 25a23 22 0 0 1 46 0c0 8-5 17-23 35z" fill={c("#c4b5fd")} />
          </Line>
          <Smile x1={23} x2={41} y={23} />
        </>
      );
  }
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
