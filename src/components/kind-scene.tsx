import type { CSSProperties, ReactNode } from "react";
import type { Category, RentKind } from "@/lib/categories";
import { CatFace, DogFace } from "./pets";
import { RentalToon } from "./rental-toon";

/** สีฉากของแต่ละกลุ่ม · off = เวลาเหลื่อม (วินาที) การ์ดหลายใบจะได้ไม่กระโดดพร้อมกัน */
const SCENE: Record<RentKind, { sky: string; ring: string; dot: string; off: number }> = {
  place: { sky: "from-[#bfe8cb] to-[#e9f8ec]", ring: "#7fd39a", dot: "#9adbae", off: 0 },
  thing: { sky: "from-[#ffc9da] to-[#ffeef3]", ring: "#ff9dbd", dot: "#ffafc9", off: 0.9 },
  misc: { sky: "from-[#bfe5fa] to-[#eaf6fd]", ring: "#8fd0f2", dot: "#a5daf5", off: 1.7 },
};

const DOTS = [
  [20, 30],
  [140, 22],
  [12, 84],
  [150, 78],
  [52, 10],
  [108, 6],
];
const STARS = [
  [34, 46],
  [126, 42],
  [30, 96],
  [130, 98],
];

/** ตัวการ์ตูนที่ขึ้นเวที: หมวดที่มีให้เช่าจริง · มีหมวดเดียว = ตัวเดิม 3 สี · อื่นๆ = แมวกับหมา */
function actorsOf(kind: RentKind, categories: Category[]): ReactNode[] {
  if (kind === "misc") return [<CatFace key="cat" />, <DogFace key="dog" />];
  if (categories.length === 1) return [0, 1, 2].map((alt) => <RentalToon key={alt} category={categories[0]} alt={alt} />);
  return categories.map((c) => <RentalToon key={c} category={c} />);
}

/**
 * ภาพบนการ์ดของกลุ่มที่ให้เช่า (เจ้าของเลือกแบบ "เวทีสลับตัว" 25 ธ.ค. 2569): ผลัดกันกระโดดขึ้นเวทีทีละตัว
 * เต็มกล่องแม่ (ต้องเป็น relative) · เวทีชิดล่างเสมอ ทั้งการ์ดทรงสูงบนมือถือและทรงกว้างบนคอม
 * จังหวะอยู่ใน globals.css (.stage-act) มีให้ 2–6 ตัว · ปิดภาพเคลื่อนไหวในเครื่อง = ตัวแรกยืนนิ่ง
 */
export function KindScene({ kind, categories }: { kind: RentKind; categories: Category[] }) {
  const { sky, ring, dot, off } = SCENE[kind];
  const actors = actorsOf(kind, categories);
  return (
    <div aria-hidden className={`absolute inset-0 overflow-hidden bg-linear-to-b ${sky}`} style={{ "--off": `${off}s` } as CSSProperties}>
      <svg viewBox="0 0 160 160" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 size-full overflow-visible">
        {DOTS.map(([x, y], i) => (
          <circle key={i} className="stage-dot" style={{ "--i": i } as CSSProperties} cx={x} cy={y} r={i % 2 ? 5 : 7} fill={dot} />
        ))}
        {/* แสงส่องเวที และพื้น: วาดเลยกรอบไว้ การ์ดทรงไหนก็เต็ม */}
        <path d="M44-200h72l34 336H10z" fill="#fff" opacity="0.38" />
        <path d="M-300 146h800v200h-800z" fill="var(--color-brand)" />
        <g stroke="#111" strokeWidth="3.5">
          <path d="M22 132v10a58 13 0 0 0 116 0v-10z" fill={ring} />
          <ellipse cx="80" cy="132" rx="58" ry="13" fill="#fff" />
        </g>
        <ellipse className="stage-shade" cx="80" cy="133" rx="30" ry="5" fill="#111" opacity="0.14" />
        {actors.map((toon, i) => (
          <g key={i} className={`stage-act stage-of-${actors.length} ${i ? "motion-reduce:hidden" : ""}`} style={{ "--i": i } as CSSProperties}>
            <g className="stage-wiggle">
              <g transform={kind === "misc" ? "translate(32 41) scale(.97)" : "translate(29 32) scale(1.6)"}>{toon}</g>
            </g>
          </g>
        ))}
        {STARS.map(([x, y], i) => (
          <path
            key={i}
            className="stage-star motion-reduce:hidden"
            d={`M${x} ${y - 10}q2 8 10 10-8 2-10 10-2-8-10-10 8-2 10-10z`}
            fill="var(--color-brand)"
            stroke="#111"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </div>
  );
}
