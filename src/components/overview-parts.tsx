import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { CountUp } from "@/components/count-up";
import { baht } from "@/lib/format";

/** ชิ้นส่วนหน้าภาพรวมแบบ "ดำนุ่ม" ใช้ทั้งกิจการรายเดือนและรายวัน (สีและเงาอยู่ใน overview.css) */

/** ยอดเงินที่เศษสตางค์ตัวเล็กลง ให้อ่านหลักบาทก่อน (ไม่เล็กกว่า 11px) */
export function Money({ value }: { value: number | string }) {
  const text = typeof value === "string" ? value : baht(value);
  const dot = text.lastIndexOf(".");
  const whole = dot < 0 ? text : text.slice(0, dot);
  return (
    <>
      <CountUp text={whole} value={Number(whole.replace(/[^\d]/g, ""))} />
      {dot >= 0 && <span className="inline-block text-[max(11px,0.62em)] font-semibold opacity-70">{text.slice(dot)}</span>}
    </>
  );
}

/** ฝนเหรียญ: [ระยะจากขอบขวา px บนการ์ดกว้าง 360, ขนาด px, วินาทีต่อรอบ, เริ่มที่ส่วนไหนของรอบ] เวลาไม่เท่ากัน จึงตกสลับกันตลอดไม่เป็นชุด */
const COINS = [
  [16, 24, 3.4, 0.05],
  [92, 22, 3.9, 0.3],
  [54, 24, 3.1, 0.62],
  [118, 18, 4.4, 0.78],
  [34, 19, 4.1, 0.45],
  [74, 23, 3.6, 0.9],
  [104, 20, 3.3, 0.55],
  [4, 20, 4.6, 0.7],
  [64, 18, 4.8, 0.16],
];

/** การ์ดเหลืองยอดรายได้: วงแหวนจางๆ มุมขวา มีเหรียญตกเป็นฝนตลอด (เจ้าของเลือก) */
export function IncomeCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        "relative isolate flex flex-col justify-center overflow-hidden rounded-card bg-brand px-3.5 py-3.5 shadow-[0_14px_30px_-14px_rgb(214_168_0/0.8)] sm:px-4",
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 360 110" preserveAspectRatio="xMaxYMid slice" className="pointer-events-none absolute inset-0 -z-10 size-full" fill="none" stroke="#fff">
        <circle cx="330" cy="55" r="34" strokeWidth="13" opacity=".6" />
        <circle cx="330" cy="55" r="62" strokeWidth="11" opacity=".38" />
        <circle cx="330" cy="55" r="89" strokeWidth="9" opacity=".22" />
      </svg>
      {COINS.map(([right, size, sec, from]) => (
        // การ์ดแคบ: ขยับชิดขวาตามสัดส่วน ไม่บังตัวเลข
        <span
          key={right}
          aria-hidden
          className="income-coin"
          style={{ right: `min(${right}px, ${(right / 3.6).toFixed(1)}%)`, width: size, height: size, animationDuration: `${sec}s`, animationDelay: `${-sec * from}s` }}
        >
          ฿
        </span>
      ))}
      {children}
    </div>
  );
}

/** การ์ดดำคู่กับการ์ดเหลือง */
export function DarkCard({ icon, label, value, title }: { icon: OverviewIconName; label: string; value: ReactNode; title?: string }) {
  return (
    <div className="flex flex-col justify-center rounded-card bg-coal px-3 py-3 text-white shadow-[0_16px_30px_-20px_rgb(30_25_5/0.55)] sm:px-4 sm:py-3.5" title={title}>
      <div className="flex flex-col items-start gap-1.5 text-xs leading-tight text-white/75 sm:flex-row sm:items-center sm:gap-2.5 sm:text-sm">
        <OverviewIcon name={icon} className="size-9 sm:size-10" />
        {label}
      </div>
      <div className="tabular mt-1.5 text-lg font-bold tracking-tight md:text-xl xl:text-2xl">{value}</div>
    </div>
  );
}

const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** w = พื้นขาว · y = พื้นเหลือง · l = เส้น (สีเดียวกับการ์ด จึงเห็นเป็นช่องไฟระหว่างชิ้น) */
type Layer = [kind: "w" | "y" | "l", d: string];
const ICONS = {
  money: [
    ["y", circle(20, 12, 8.5)],
    ["w", rr(4, 15, 38, 28, 8)],
    ["y", rr(29, 24, 15, 11, 5.5)],
    ["l", "M36 29.5v.1"],
  ],
  deposit: [
    ["y", "M24 3.5l16.5 6V23c0 11-7 18-16.5 21.5C14.5 41 7.5 34 7.5 23V9.5z"],
    ["l", "M16.5 24l5.5 5.5 10-11.5"],
  ],
  people: [
    ["y", circle(33.5, 17, 6.5) + "M22 41c0-9 4-14.5 11.5-14.5S45 32 45 41z"],
    ["w", circle(17, 14.5, 8.5) + "M3 43c0-11 5-17 14-17s14 6 14 17z"],
  ],
  contract: [
    ["w", rr(7, 4, 29, 39, 6)],
    ["y", "M25 37.5L38 22.5q2.5-2 5 0t.5 5.5L30 42l-6.5 2z"],
    ["l", "M14 14h15M14 22h15M14 30h7"],
  ],
  late: [
    ["y", "M20.2 7.5q3.8-6 7.6 0L44 36.5q2.5 6-4 6H8q-6.5 0-4-6z"],
    ["l", "M24 17v11M24 35v.1"],
  ],
  expiring: [
    ["w", "M13 9h22c0 9-7 11-7 15s7 6 7 15H13c0-9 7-11 7-15s-7-6-7-15z"],
    ["y", rr(9, 4, 30, 7, 3.5) + rr(9, 37, 30, 7, 3.5) + "M17 37c1-5 4-7 7-7s6 2 7 7z"],
  ],
  book: [
    ["w", rr(5, 9, 38, 34, 8)],
    ["y", "M5 20v-3a8 8 0 0 1 8-8h22a8 8 0 0 1 8 8v3z" + rr(12, 3, 6, 11, 3) + rr(30, 3, 6, 11, 3)],
    ["l", "M15 28h.1M24 28h.1M33 28h.1M15 35.5h.1M24 35.5h.1"],
  ],
} satisfies Record<string, Layer[]>;
export type OverviewIconName = keyof typeof ICONS;

/** ไอคอนของหน้าภาพรวม: ขาวแต้มเหลือง วางบนการ์ดดำได้เลย ไม่ต้องมีช่องรอง (เจ้าของเลือก 25 ธ.ค. 2569) · ขยับเป็นครั้งคราวใน overview.css */
export function OverviewIcon({ name, className }: { name: OverviewIconName; className?: string }) {
  const layers: readonly Layer[] = ICONS[name];
  return (
    <svg viewBox="0 0 48 48" aria-hidden data-icon={name} className={clsx("ov-icon shrink-0 stroke-coal", className)} strokeLinecap="round" strokeLinejoin="round">
      {layers.map(([kind, d]) => (
        <path key={d} d={d} fill={kind === "l" ? "none" : kind === "y" ? "#ffd21f" : "#fff"} strokeWidth={kind === "l" ? 3.6 : 2.4} />
      ))}
    </svg>
  );
}

/** [x, y, กว้าง, หน้าต่างต่อแถว, จำนวนแถว] ของตึก 3 หลัง · สลับ 3 ทรงให้แต่ละสาขาไม่เหมือนกัน */
const SKYLINES = [
  [[70, 38, 54, 3, 4], [128, 18, 64, 4, 5], [196, 50, 54, 3, 3]],
  [[62, 24, 60, 4, 5], [126, 46, 70, 4, 3], [200, 32, 56, 3, 4]],
  [[74, 48, 60, 3, 3], [138, 28, 54, 3, 4], [196, 14, 60, 4, 5]],
];

/**
 * รูปตึกบนการ์ดสาขาที่ยังไม่ใส่รูป: หน้าต่างสีเหลือง = สัดส่วนห้องที่มีผู้เช่า
 * 3 สาขาแรกมีเมฆลอย ไฟหน้าต่างกะพริบบางบาน และรถวิ่งผ่าน (ที่เหลือนิ่ง ไม่ให้มือถือทำงานหนัก)
 */
export function BranchScene({ index, rate }: { index: number; rate: number }) {
  const buildings = SKYLINES[index % SKYLINES.length];
  const all = buildings.reduce((n, [, , , cols, rows]) => n + cols * rows, 0);
  // มีผู้เช่าบ้าง = เปิดไฟอย่างน้อย 1 บาน · ยังไม่เต็ม = เหลือมืดอย่างน้อย 1 บาน
  const lit = rate <= 0 ? 0 : rate >= 1 ? all : Math.min(all - 1, Math.max(1, Math.round(all * rate)));
  const lively = index < 3;
  const windows = buildings.flatMap(([x, y, w, cols, rows]) => {
    const gap = (w - cols * 8) / (cols + 1);
    return Array.from({ length: cols * rows }, (_, k) => ({ x: x + gap + (k % cols) * (8 + gap), y: y + 10 + Math.floor(k / cols) * 15 }));
  });
  return (
    <svg viewBox="0 0 320 112" preserveAspectRatio="xMidYMax slice" className="block size-full bg-[#fffaf0]" aria-hidden>
      <g fill="#f3ecd6">
        <path className={lively ? "scene-cloud" : undefined} d="M22 44a9 9 0 0 1 15-6 11 11 0 0 1 20 4 7 7 0 0 1 0 14H29a8 8 0 0 1-7-12z" />
        <path className={lively ? "scene-cloud" : undefined} d="M268 36a7 7 0 0 1 12-5 9 9 0 0 1 16 3 6 6 0 0 1 0 12h-22a6 6 0 0 1-6-10z" />
      </g>
      <g stroke="#111" strokeLinejoin="round">
        {buildings.map(([x, y, w], k) => (
          <path key={x} d={`M${x} 112V${y + 7}a7 7 0 0 1 7-7h${w - 14}a7 7 0 0 1 7 7V112z`} fill={k === 1 ? "#ffe58a" : "#fff"} strokeWidth="2.2" />
        ))}
        {/* กระจายบานที่เปิดไฟให้ทั่วตึก (7 กับจำนวนบานไม่มีตัวหารร่วม จึงได้ครบทุกบานพอดี) */}
        {windows.map((p, n) => {
          const on = (n * 7) % all < lit;
          const blink = lively && on && n % 9 === index;
          return (
            <rect
              key={n}
              className={blink ? "scene-blink" : undefined}
              style={blink ? ({ "--k": n } as CSSProperties) : undefined}
              x={p.x}
              y={p.y}
              width="8"
              height="9"
              rx="2.2"
              fill={on ? "#ffd21f" : "#fff"}
              strokeWidth="1.4"
            />
          );
        })}
        <path d="M0 111h320" strokeWidth="2.2" />
      </g>
      {lively && (
        <g className="scene-car" style={{ "--k": index } as CSSProperties} stroke="#111" strokeWidth="2" strokeLinejoin="round">
          <path d="M2 106v-7q0-3 4-3.5l5-7q1.5-2 4-2h10q2.5 0 4 2l4.5 6.5 6 1.5q3 1 3 4v5.5z" fill="#ffd21f" />
          <path d="M12 95l3.5-5.5h4V95zM22.5 95v-5.5h3l4 5.5z" fill="#fff" />
          <circle cx="12" cy="106" r="4" fill="#111" />
          <circle cx="33" cy="106" r="4" fill="#111" />
        </g>
      )}
    </svg>
  );
}
