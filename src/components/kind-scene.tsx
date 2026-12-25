import type { CSSProperties } from "react";
import type { Category, RentKind } from "@/lib/categories";

/** w = พื้นขาว · y = พื้นเหลือง · k = พื้นดำ · l = เส้นดำ · o = เส้นขาว (พื้นการ์ดเป็นสีดำ) */
type Shape = [kind: "w" | "y" | "k" | "l" | "o", d: string, width?: number];

const box = (x: number, y: number, w: number, h: number, r = 0) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** ภาพขาว-เหลืองของแต่ละหมวด (ช่อง 64×64) ชุดเดียวกับไอคอนแถบเมนูพื้นดำ */
const ART: Record<Exclude<Category, "misc">, Shape[]> = {
  dorm: [
    ["w", box(12, 6, 40, 52, 3)],
    ["k", `${box(19, 13, 7, 8, 1)}${box(38, 13, 7, 8, 1)}${box(19, 27, 7, 8, 1)}`],
    ["y", `${box(28.5, 13, 7, 8, 1)}${box(38, 27, 7, 8, 1)}`],
    ["k", `${box(28.5, 27, 7, 8, 1)}${box(26, 43, 12, 15, 1)}`],
  ],
  office: [
    ["y", box(35, 22, 22, 36, 2)],
    ["l", "M43 30h8M43 38h8M43 46h8", 3],
    ["w", box(7, 6, 32, 52, 2)],
    ["k", `${box(13, 13, 20, 5, 1)}${box(13, 23, 20, 5, 1)}${box(13, 33, 20, 5, 1)}${box(18, 45, 10, 13, 1)}`],
  ],
  storage: [
    ["w", "M5 25L32 9l27 16v32H5z"],
    ["l", "M26 21h12", 3],
    ["k", box(14, 30, 36, 27)],
    ["w", `${box(14, 32, 36, 4)}${box(14, 38, 36, 4)}`],
    ["y", box(18, 45, 15, 12)],
    ["w", box(35, 49, 11, 8)],
    ["l", "M25.5 45v5"],
  ],
  parking: [
    ["o", "M32 46v12M23 58h18", 4],
    ["w", box(12, 5, 40, 42, 8)],
    ["k", "M24 13h10.5a9 9 0 0 1 0 18H30.5v9H24zM30.5 18.8v6.4h3.7a3.2 3.2 0 0 0 0-6.4z"],
    ["y", box(20, 55, 24, 5, 2.5)],
  ],
  market: [
    ["o", "M13 26v32M51 26v32", 4],
    ["w", box(8, 42, 48, 16, 2)],
    ["y", `${dot(21, 38, 4.5)}${dot(31, 38, 4.5)}${dot(41, 38, 4.5)}`],
    ["w", "M10 8h44l5 14v3a5.4 5.4 0 0 1-10.8 0a5.4 5.4 0 0 1-10.8 0a5.4 5.4 0 0 1-10.8 0a5.4 5.4 0 0 1-10.8 0A5.4 5.4 0 0 1 5 25v-3z"],
    ["y", "M18.5 8h9L26.6 25a5.4 5.4 0 0 1-10.8 0v-3zM36.5 8h9l2.7 14v3a5.4 5.4 0 0 1-10.8 0z"],
    ["l", "M15 50h34"],
  ],
  other: [
    ["w", "M12 40h40l8 18H4z"],
    ["l", "M24 41l-4 16M40 41l4 16M8.5 49h47"],
    ["k", "M32 53C20 39 14 31 14 22a18 18 0 0 1 36 0c0 9-6 17-18 31z"],
    ["y", "M32 49C21.5 36.5 17 30 17 22a15 15 0 0 1 30 0c0 8-4.5 14.5-15 27z"],
    ["k", dot(32, 22, 5.5)],
  ],
  vehicle: [
    ["w", "M4 47V37q0-5 6-6l8-2 8-10q2-3 6-3h11q4 0 6 4l5 9q6 1 6 7v11z"],
    ["k", "M24 29l6-7q1-1.5 3-1.5h3V29zM40 20.5h3q2 0 3 2l3 6.5h-9z"],
    ["y", box(4, 36, 7, 5, 1)],
    ["l", "M38 33v11M42 35h4"],
    ["k", `${dot(17, 48, 9)}${dot(47, 48, 9)}`],
    ["w", `${dot(17, 48, 6.5)}${dot(47, 48, 6.5)}`],
    ["k", `${dot(17, 48, 2.5)}${dot(47, 48, 2.5)}`],
  ],
  clothing: [
    ["o", "M32 13V9.5a3.5 3.5 0 1 0-3.5-3.5", 2.6],
    ["w", "M23 13q9 6 18 0l5 4-4 13 11 26q-21 6-42 0l11-26-4-13z"],
    ["y", "M22 29h20l2.3 6H19.7z"],
    ["l", "M27 42l-4 14M37 42l4 14"],
  ],
  jewelry: [
    ["o", dot(32, 42, 15.5), 5],
    ["y", "M22 5h20l7 9-17 15-17-15z"],
    ["l", "M15.5 14h33M26 14l6 14 6-14-6-8.5z", 2],
  ],
  equipment: [
    ["w", `M20 21l4-7h16l4 7h9q5 0 5 5v24q0 5-5 5H11q-5 0-5-5V26q0-5 5-5z`],
    ["k", dot(32, 37, 13)],
    ["y", dot(32, 37, 9.5)],
    ["k", dot(32, 37, 4.5)],
    ["l", "M48 28h3"],
  ],
};

/** อื่นๆ = แมวกับหมา (เจ้าของเลือกให้เป็นสัญลักษณ์ของหมวดนี้) */
const PETS: Shape[][] = [
  [
    ["w", "M10 8l13 8q9-3 18 0l13-8v26q0 22-22 22T10 34z"],
    ["y", "M14.5 15l6 4-6 6zM49.5 15l-6 4 6 6z"],
    ["k", `${dot(23, 33, 2.8)}${dot(41, 33, 2.8)}M29 39h6l-3 3.5z`],
    ["l", "M32 42v2M26.5 45q3 3 5.5-1 2.5 4 5.5 1M12 40l7 1M52 40l-7 1"],
  ],
  [
    ["w", "M32 9q19 0 19 24 0 23-19 23T13 33Q13 9 32 9z"],
    ["y", "M19 11Q5 11 6 29q0 9 5 9t6-9zM45 11q14 0 13 18 0 9-5 9t-6-9z"],
    ["k", `${dot(24.5, 30, 2.8)}${dot(39.5, 30, 2.8)}M27 37q5-3 10 0-1 6-5 6t-5-6z`],
    ["l", "M32 43v3M26 46.5q4 4 6-.5 2 4.5 6 .5"],
  ],
];

const FILL = { w: "#fff", y: "var(--color-brand)", k: "#111" };

function Art({ shapes }: { shapes: Shape[] }) {
  return shapes.map(([kind, d, width = 2.4], i) =>
    kind === "l" || kind === "o" ? (
      <path key={i} d={d} fill="none" stroke={kind === "o" ? "#fff" : "#111"} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <path key={i} d={d} fill={FILL[kind]} fillRule={kind === "k" ? "evenodd" : undefined} />
    ),
  );
}

/**
 * ภาพบนการ์ดของกลุ่มที่ให้เช่า (เจ้าของเลือกแบบ "ดำเหลือง" 25 ธ.ค. 2569): พื้นดำ ภาพขาว-เหลือง เส้นเหลืองด้านล่าง
 * เต็มกล่องแม่ (ต้องเป็น relative) · มีหลายหมวด = ค่อยๆ สลับภาพ จังหวะอยู่ใน globals.css (.kind-of-2 ถึง 6)
 * ปิดภาพเคลื่อนไหวในเครื่อง = เห็นภาพแรกภาพเดียว
 */
export function KindScene({ kind, categories }: { kind: RentKind; categories: Category[] }) {
  const pictures = kind === "misc" ? PETS : categories.flatMap((c) => (c === "misc" ? [] : [ART[c]])).slice(0, 6);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden border-b-[5px] border-brand bg-[#111]">
      {pictures.map((shapes, i) => (
        <div
          key={i}
          className={`absolute inset-0 grid place-items-center ${pictures.length > 1 ? `kind-swap kind-of-${pictures.length}` : ""} ${i ? "motion-reduce:hidden" : ""}`}
          style={{ "--i": i, "--n": pictures.length } as CSSProperties}
        >
          <svg viewBox="0 0 64 64" className="w-[62%] max-w-24 sm:w-[42%] sm:max-w-28">
            <Art shapes={shapes} />
          </svg>
        </div>
      ))}
    </div>
  );
}
