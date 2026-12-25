import clsx from "clsx";
import type { ReactNode } from "react";
import { ArtIcon, type ArtName } from "@/components/art-icon";
import { baht } from "@/lib/format";

/** ชิ้นส่วนหน้าภาพรวมแบบ "ดำนุ่ม" ใช้ทั้งกิจการรายเดือนและรายวัน (สีและเงาอยู่ใน overview.css) */

/** ยอดเงินที่เศษสตางค์ตัวเล็กลง ให้อ่านหลักบาทก่อน (ไม่เล็กกว่า 11px) */
export function Money({ value }: { value: number | string }) {
  const text = typeof value === "string" ? value : baht(value);
  const dot = text.lastIndexOf(".");
  if (dot < 0) return text;
  return (
    <>
      {text.slice(0, dot)}
      <span className="inline-block text-[max(11px,0.62em)] font-semibold opacity-70">{text.slice(dot)}</span>
    </>
  );
}

/** การ์ดเหลืองยอดรายได้ มีวงแหวนจางๆ มุมขวา */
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
      {children}
    </div>
  );
}

/** การ์ดดำคู่กับการ์ดเหลือง */
export function DarkCard({ icon, label, value, title }: { icon: ArtName; label: string; value: ReactNode; title?: string }) {
  return (
    <div className="flex flex-col justify-center rounded-card bg-coal px-3 py-3 text-white shadow-[0_16px_30px_-20px_rgb(30_25_5/0.55)] sm:px-4 sm:py-3.5" title={title}>
      <div className="flex flex-col items-start gap-1.5 text-xs leading-tight text-white/75 sm:flex-row sm:items-center sm:gap-2.5 sm:text-sm">
        <ArtTile name={icon} className="size-9 rounded-[13px]" iconClassName="size-[23px]" />
        {label}
      </div>
      <div className="tabular mt-1.5 text-lg font-bold tracking-tight md:text-xl xl:text-2xl">{value}</div>
    </div>
  );
}

/** ไอคอนเต็มสีบนช่องขาว (เส้นไอคอนเป็นสีดำ วางบนพื้นดำตรงๆ ไม่ได้) */
export function ArtTile({ name, className, iconClassName }: { name: ArtName; className?: string; iconClassName?: string }) {
  return (
    <span className={clsx("grid shrink-0 place-items-center bg-white", className)}>
      <ArtIcon name={name} className={iconClassName} />
    </span>
  );
}

/** [x, y, กว้าง, หน้าต่างต่อแถว, จำนวนแถว] ของตึก 3 หลัง · สลับ 3 ทรงให้แต่ละสาขาไม่เหมือนกัน */
const SKYLINES = [
  [[70, 38, 54, 3, 4], [128, 18, 64, 4, 5], [196, 50, 54, 3, 3]],
  [[62, 24, 60, 4, 5], [126, 46, 70, 4, 3], [200, 32, 56, 3, 4]],
  [[74, 48, 60, 3, 3], [138, 28, 54, 3, 4], [196, 14, 60, 4, 5]],
];

/** รูปตึกบนการ์ดสาขาที่ยังไม่ใส่รูป: หน้าต่างสีเหลือง = สัดส่วนห้องที่มีผู้เช่า */
export function BranchScene({ index, rate }: { index: number; rate: number }) {
  const buildings = SKYLINES[index % SKYLINES.length];
  const all = buildings.reduce((n, [, , , cols, rows]) => n + cols * rows, 0);
  // มีผู้เช่าบ้าง = เปิดไฟอย่างน้อย 1 บาน · ยังไม่เต็ม = เหลือมืดอย่างน้อย 1 บาน
  const lit = rate <= 0 ? 0 : rate >= 1 ? all : Math.min(all - 1, Math.max(1, Math.round(all * rate)));
  const windows = buildings.flatMap(([x, y, w, cols, rows]) => {
    const gap = (w - cols * 8) / (cols + 1);
    return Array.from({ length: cols * rows }, (_, k) => ({ x: x + gap + (k % cols) * (8 + gap), y: y + 10 + Math.floor(k / cols) * 15 }));
  });
  return (
    <svg viewBox="0 0 320 112" preserveAspectRatio="xMidYMax slice" className="block size-full bg-[#fffaf0]" aria-hidden>
      <g fill="#f3ecd6">
        <path d="M22 44a9 9 0 0 1 15-6 11 11 0 0 1 20 4 7 7 0 0 1 0 14H29a8 8 0 0 1-7-12z" />
        <path d="M268 36a7 7 0 0 1 12-5 9 9 0 0 1 16 3 6 6 0 0 1 0 12h-22a6 6 0 0 1-6-10z" />
      </g>
      <g stroke="#111" strokeLinejoin="round">
        {buildings.map(([x, y, w], k) => (
          <path key={x} d={`M${x} 112V${y + 7}a7 7 0 0 1 7-7h${w - 14}a7 7 0 0 1 7 7V112z`} fill={k === 1 ? "#ffe58a" : "#fff"} strokeWidth="2.2" />
        ))}
        {/* กระจายบานที่เปิดไฟให้ทั่วตึก (7 กับจำนวนบานไม่มีตัวหารร่วม จึงได้ครบทุกบานพอดี) */}
        {windows.map((p, n) => (
          <rect key={n} x={p.x} y={p.y} width="8" height="9" rx="2.2" fill={(n * 7) % all < lit ? "#ffd21f" : "#fff"} strokeWidth="1.4" />
        ))}
        <path d="M0 111h320" strokeWidth="2.2" />
      </g>
    </svg>
  );
}
