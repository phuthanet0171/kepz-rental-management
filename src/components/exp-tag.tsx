import clsx from "clsx";
import type { CSSProperties } from "react";
import { daysBetween, thDate, thDateShort, todayTH } from "@/lib/format";

/** วันสิ้นสุดสัญญาเทียบวันนี้: past = เลยวันแล้ว · soon = ใกล้หมด (ตามที่ระบบแจ้ง หรือภายใน 30 วัน) */
export function expTone(end: string, expiring?: boolean): "past" | "soon" | "ok" {
  const left = daysBetween(todayTH(), end);
  return left < 0 ? "past" : expiring || left <= 30 ? "soon" : "ok";
}

const TONE = {
  ok: "opacity-80",
  soon: "rounded bg-[#ffedd5] px-1 font-semibold text-[#c2410c]",
  past: "rounded bg-bad px-1 font-semibold text-white ring-1 ring-white/70",
} as const;

/**
 * "Exp 7 ต.ค. 70" = วันสิ้นสุดสัญญาบนช่องห้อง (ผังและรายการ)
 * สีส้ม = ใกล้หมดสัญญา · สีแดง = เลยวันสิ้นสุดแล้วแต่ยังไม่ปิดสัญญา
 */
export function ExpTag({
  end,
  expiring,
  className,
  style,
}: {
  end: string;
  expiring?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const tone = expTone(end, expiring);
  const left = daysBetween(todayTH(), end);
  return (
    <span
      className={clsx("max-w-full truncate leading-snug whitespace-nowrap", TONE[tone], className)}
      style={style}
      title={`สัญญาสิ้นสุด ${thDate(end)}${left < 0 ? ` (เลยมา ${-left} วัน)` : ` (อีก ${left} วัน)`}`}
    >
      Exp {thDateShort(end)}
    </span>
  );
}

/** ตัวอย่างในคำอธิบายสัญลักษณ์ */
export function ExpLegend() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="rounded bg-[#ffedd5] px-1 text-[10px] font-semibold text-[#c2410c]">Exp</span>
      วันหมดสัญญา
    </span>
  );
}
