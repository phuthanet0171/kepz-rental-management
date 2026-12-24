"use client";

/**
 * ชิ้นส่วนหน้าภาพรวม (วางในการ์ดพื้นดำ .card-dark): เลือกเดือน กราฟ 6 เดือน (รายได้/อัตราการเช่า) วงแหวนสถานะห้อง
 */
import clsx from "clsx";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { baht, shortMonth, thMonth } from "@/lib/format";


/** เลือกเดือนที่ต้องการดู (ย้อนหลัง 12 เดือน) ตัวเลขทั้งหน้าเปลี่ยนตาม */
export function MonthPicker({ value, options, basePath = "/" }: { value: string; options: string[]; basePath?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={clsx("relative inline-flex items-center", pending && "opacity-60")}>
      <CalendarDays className="pointer-events-none absolute left-3 size-4 text-ink-2" />
      <select
        aria-label="เลือกเดือน"
        value={value}
        onChange={(e) => start(() => router.push(e.target.value === options[0] ? basePath : `${basePath}?month=${e.target.value}`))}
        className="h-10 w-full appearance-none rounded-xl border border-line bg-surface pr-9 pl-9 text-base font-semibold sm:pointer-fine:text-sm outline-none focus:border-ink focus:ring-2 focus:ring-brand/60"
      >
        {options.map((m) => (
          <option key={m} value={m}>
            {thMonth(m)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted" />
    </label>
  );
}

function short(n: number) {
  if (n < 1000) return Math.round(n).toLocaleString("th-TH");
  const k = n / 1000;
  return `${k >= 100 ? Math.round(k) : +k.toFixed(1)}K`;
}

/** กราฟแท่ง 6 เดือน สลับดู รายได้ / อัตราการเช่า · เดือนที่เลือกเป็นสีเหลืองเข้ม */
export function TrendChart({ months, revenue, occupancy }: { months: string[]; revenue: number[]; occupancy: number[] }) {
  const [mode, setMode] = useState<"revenue" | "occupancy">("revenue");
  const values = mode === "revenue" ? revenue : occupancy;
  // ยังไม่มีรายได้ / ยอดน้อย: แกนเริ่มที่ 1,000 บาท (ไม่งั้นตัวเลขแกนปัดเป็น 1 1 1 0 0)
  const max = mode === "revenue" ? niceMax(Math.max(1000, ...values)) : 100;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((t) => t * max);
  const label = (v: number) => (mode === "revenue" ? baht(v) : `${Math.round(v)}%`);
  const last = months.length - 1;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2 sm:gap-3">
        <h2 className="min-w-0 text-sm font-semibold sm:text-[15px]">
          {mode === "revenue" ? "รายได้รวม" : "อัตราการเช่า"}{" "}
          <span className="font-normal text-muted max-sm:hidden">
            {mode === "revenue" ? "(รวมเงินประกัน · ย้อนหลัง 6 เดือน)" : "(ย้อนหลัง 6 เดือน)"}
          </span>
        </h2>
        <div className="inline-grid grid-cols-2 rounded-xl bg-line/50 p-1 text-[13px] font-medium" role="tablist">
          {(
            [
              ["revenue", "รายได้"],
              ["occupancy", "อัตราการเช่า"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={clsx("rounded-lg px-2.5 py-1.5 whitespace-nowrap transition sm:px-3", mode === k ? "bg-brand text-[#111] shadow-sm" : "text-muted hover:text-ink")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        {/* แกนตัวเลข */}
        <div className="flex h-36 flex-col justify-between pb-6 text-right text-xs text-muted sm:h-40">
          {ticks.map((t) => (
            <span key={t} className="tabular -translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {mode === "revenue" ? short(t) : `${t}%`}
            </span>
          ))}
        </div>
        <div className="relative h-36 sm:h-40">
          {/* เส้นตาราง */}
          <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="border-t border-line" />
            ))}
          </div>
          <div className="relative grid h-full grid-cols-6 gap-2 sm:gap-4" role="img" aria-label={`${mode === "revenue" ? "รายได้รวม" : "อัตราการเช่า"}ย้อนหลัง 6 เดือน`}>
            {months.map((m, i) => {
              const v = values[i] ?? 0;
              const pct = v > 0 ? Math.max(3, (v / max) * 100) : 0;
              const cur = i === last;
              return (
                <div key={m} className="flex min-w-0 flex-col items-center" title={`${thMonth(m)}: ${label(v)}`}>
                  <div className="relative w-full flex-1">
                    <span
                      className={clsx("tabular absolute inset-x-0 text-center text-xs font-semibold whitespace-nowrap", cur ? "text-ink" : "text-ink-2")}
                      style={{ bottom: `calc(${pct}% + 4px)` }}
                    >
                      {v > 0 ? (
                        mode === "revenue" ? (
                          <>
                            <span className="lg:hidden">{short(v)}</span>
                            <span className="max-lg:hidden">{baht(v)}</span>
                          </>
                        ) : (
                          `${Math.round(v)}%`
                        )
                      ) : mode === "revenue" ? (
                        "฿0"
                      ) : (
                        "0%"
                      )}
                    </span>
                    <div
                      className={clsx("absolute inset-x-0.5 bottom-0 rounded-t-lg transition-[height] duration-500 sm:inset-x-2", cur ? "bg-brand" : "bg-brand/70")}
                      style={{ height: pct ? `${pct}%` : "2px" }}
                    />
                  </div>
                  <span className={clsx("mt-1.5 h-4.5 text-xs whitespace-nowrap", cur ? "font-bold text-ink" : "text-ink-2")}>{shortMonth(m)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ปัดค่าสูงสุดของแกนให้เป็นเลขกลมๆ */
function niceMax(v: number) {
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** วงแหวนสัดส่วนห้อง: มีผู้เช่า (เหลือง) · ว่าง (เทา) · ปิดปรับปรุง (เทาอ่อน) */
export function OccupancyDonut({ occupied, available, maintenance }: { occupied: number; available: number; maintenance: number }) {
  const total = occupied + available + maintenance;
  const rate = total ? Math.round((occupied / total) * 100) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  const segs = [
    { n: occupied, color: "#ffd21f" },
    { n: available, color: "#9ca3af" },
    { n: maintenance, color: "#e5e7eb" },
  ];
  let offset = 0;
  return (
    <div className="relative size-24 shrink-0 sm:size-28">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" className="stroke-line" strokeWidth="12" />
        {total > 0 &&
          segs.map((s, i) => {
            const len = (s.n / total) * c;
            const el = (
              <circle
                key={i}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="12"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="tabular text-xl leading-none font-bold sm:text-2xl">{rate}%</div>
          <div className="mt-0.5 text-xs text-muted">อัตราการเช่า</div>
        </div>
      </div>
    </div>
  );
}
