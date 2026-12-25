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
export function MonthPicker({ value, options, basePath = "/", pill }: { value: string; options: string[]; basePath?: string; /** หน้าภาพรวม: ช่องมนเต็ม มีเงานุ่ม */ pill?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={clsx("relative inline-flex items-center", pending && "opacity-60")}>
      <CalendarDays className="pointer-events-none absolute left-3 size-4 text-ink-2" />
      <select
        aria-label="เลือกเดือน"
        value={value}
        onChange={(e) => start(() => router.push(e.target.value === options[0] ? basePath : `${basePath}?month=${e.target.value}`))}
        className={clsx(
          "h-10 w-full appearance-none border bg-surface pr-9 pl-9 text-base font-semibold sm:pointer-fine:text-sm outline-none focus:border-ink focus:ring-2 focus:ring-brand/60",
          pill ? "rounded-full border-transparent shadow-[0_6px_18px_-10px_rgb(60_50_10/0.35)]" : "rounded-xl border-line",
        )}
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

/** กราฟแท่ง 6 เดือน สลับดู รายได้ / อัตราการเช่า · เดือนที่เลือกเป็นสีเหลือง เดือนอื่นสีเทาจาง */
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
        <h2 className="min-w-0 text-[15px] font-semibold">
          {mode === "revenue" ? "รายได้รวม" : "อัตราการเช่า"}{" "}
          <span className="font-normal text-muted max-sm:hidden">
            {mode === "revenue" ? "(รวมเงินประกัน · ย้อนหลัง 6 เดือน)" : "(ย้อนหลัง 6 เดือน)"}
          </span>
        </h2>
        <div className="inline-grid grid-cols-2 rounded-full bg-ink/8 p-1 text-[13px] font-medium" role="tablist">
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
              className={clsx("rounded-full px-2.5 py-1.5 whitespace-nowrap transition max-[359px]:px-1.5 max-[359px]:text-xs sm:px-3", mode === k ? "bg-brand text-[#111] shadow-sm" : "text-muted hover:text-ink")}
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
              <span key={t} className="border-t border-dashed border-line" />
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
                      className={clsx(
                        "trend-bar absolute inset-x-0 bottom-0 mx-auto w-[76%] max-w-[58px] transition-[height] duration-500",
                        // แท่งเตี้ยมาก: มุมเล็กลง ไม่งั้นบีบเป็นวงรี
                        pct >= 20 ? "rounded-xl" : "rounded",
                        cur ? "bg-brand shadow-[0_0_26px_rgb(255_210_31/0.35)]" : "bg-ink/17",
                      )}
                      style={{ height: pct ? `${pct}%` : "2px", ["--i" as string]: i }}
                    />
                  </div>
                  <span className={clsx("mt-1.5 h-4.5 text-xs whitespace-nowrap", cur ? "font-bold text-ink" : "text-ink-2")}>
                    {shortMonth(m).split(" ")[0]}
                    {/* จอแคบมาก: ไม่ใส่ปี ไม่งั้นชื่อเดือนชนกัน */}
                    <span className="max-[359px]:hidden"> {shortMonth(m).split(" ")[1]}</span>
                  </span>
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

/** วงแหวนสัดส่วนห้อง: มีผู้เช่า (เหลือง) · ว่าง (เทา) · ปิดปรับปรุง (ขาวนวล) · ปลายมน เว้นช่องระหว่างส่วน */
export function OccupancyDonut({ occupied, available, maintenance }: { occupied: number; available: number; maintenance: number }) {
  const total = occupied + available + maintenance;
  const rate = total ? Math.round((occupied / total) * 100) : 0;
  const r = 43;
  const w = 10;
  const c = 2 * Math.PI * r;
  const parts = [
    { n: occupied, color: "#ffd21f" },
    { n: available, color: "#8f8a7d" },
    { n: maintenance, color: "#f1eee6" },
  ].filter((p) => p.n > 0);
  const arcs = parts.map((p, i) => {
    const start = (parts.slice(0, i).reduce((a, x) => a + x.n, 0) / total) * c;
    const len = (p.n / total) * c;
    // ปลายมนยื่นออกข้างละครึ่งความหนา จึงหักออกจากความยาว · ส่วนที่สั้นเกินใช้ปลายตัด
    const inner = len - w - 4;
    if (parts.length === 1) return { color: p.color, dash: c, at: 0, round: false };
    if (inner > 0.5) return { color: p.color, dash: inner, at: start + (len - inner) / 2, round: true };
    const flat = Math.max(1.5, len - 4);
    return { color: p.color, dash: flat, at: start + (len - flat) / 2, round: false };
  });
  return (
    <div className="relative size-26 shrink-0 sm:size-28">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        {total === 0 && <circle cx="50" cy="50" r={r} fill="none" className="stroke-line" strokeWidth={w} />}
        {arcs.map((a) => (
          <circle
            key={a.color}
            className="donut-arc"
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={w}
            strokeLinecap={a.round ? "round" : "butt"}
            strokeDasharray={`${a.dash} ${c}`}
            strokeDashoffset={-a.at}
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="tabular text-xl leading-none font-bold sm:text-2xl">{rate}%</div>
          <div className="mt-0.5 text-[11px] text-muted">อัตราการเช่า</div>
        </div>
      </div>
    </div>
  );
}
