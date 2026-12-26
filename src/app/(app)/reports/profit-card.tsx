"use client";

import clsx from "clsx";
import { useState } from "react";
import { Card } from "@/components/ui";
import { money, thMonth, thMonthLong } from "@/lib/format";
import { signed } from "./signed";

export type MonthMoney = { month: string; income: number; expense: number };

/** การ์ดดำบนสุดของรายงาน: กำไรทั้งปี + แท่งกำไรแต่ละเดือน แตะแท่งแล้วตัวเลขบนการ์ดเปลี่ยนเป็นของเดือนนั้น */
export function ProfitCard({ year, months }: { year: number; months: MonthMoney[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const one = months.find((m) => m.month === picked);
  const shown = one ?? { income: months.reduce((a, m) => a + m.income, 0), expense: months.reduce((a, m) => a + m.expense, 0) };
  const net = shown.income - shown.expense;

  // เดือนที่ขาดทุนแท่งลงใต้เส้นศูนย์
  const nets = months.map((m) => m.income - m.expense);
  const up = Math.max(0, ...nets);
  const down = Math.max(0, ...nets.map((n) => -n));
  const span = up + down || 1;
  const zero = (down / span) * 100;

  return (
    <Card className="card-dark mb-3.5 grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-end lg:gap-10">
      <div aria-live="polite">
        <div className="text-[13px] text-muted">
          {net < 0 ? "ขาดทุน" : "กำไร"}
          {one ? thMonthLong(one.month) : `ปี ${year + 543}`}
        </div>
        <div className={clsx("tabular flex flex-wrap items-baseline gap-x-2 text-[2rem] leading-tight font-bold sm:text-4xl", net < 0 && "text-bad")}>
          {signed(net)} <span className="text-base font-medium">บาท</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            ["รายรับ", shown.income],
            ["รายจ่าย", shown.expense],
          ].map(([label, n]) => (
            <div key={label} className="min-w-0 rounded-xl bg-white/10 px-3 py-2.5">
              <div className="text-[13px] text-muted">{label}</div>
              <div className="tabular font-bold [overflow-wrap:anywhere] sm:text-lg">{money(n)}</div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="flex min-h-10 items-center justify-between gap-2 text-[13px] text-muted">
          <span>กำไรแต่ละเดือน</span>
          {one ? (
            <button type="button" onClick={() => setPicked(null)} className="no-print -mr-2 min-h-10 rounded-lg px-2 font-semibold text-ink">
              ดูทั้งปี
            </button>
          ) : (
            <span className="no-print">แตะดูทีละเดือน</span>
          )}
        </div>
        <div className="-mx-1 grid grid-cols-12 gap-0.5" role="group" aria-label="กำไรแต่ละเดือน">
          {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((month, i) => {
            const n = nets[i];
            const on = picked === month;
            const h = n ? Math.max(4, (Math.abs(n) / span) * 100) : 0;
            return (
              <button
                key={month}
                type="button"
                disabled={n === undefined}
                aria-pressed={on}
                aria-label={`${thMonthLong(month)} ${n === undefined ? "ยังไม่ถึง" : signed(n)}`}
                title={n === undefined ? undefined : `${thMonth(month)} ${signed(n)}`}
                onClick={() => setPicked(on ? null : month)}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-md pt-1"
              >
                <span aria-hidden className="relative block h-24 w-full sm:h-32">
                  <span
                    className={clsx(
                      "absolute inset-x-0 mx-auto w-full max-w-6 transition-opacity",
                      !n ? "h-0.5 rounded-full bg-white/20" : n > 0 ? "rounded-t bg-brand" : "rounded-b bg-bad",
                      one && !on && "opacity-40",
                    )}
                    style={n && n < 0 ? { top: `${100 - zero}%`, height: `${h}%` } : { bottom: `${zero}%`, height: h ? `${h}%` : undefined }}
                  />
                </span>
                <span className={clsx("text-xs whitespace-nowrap", on ? "font-bold text-ink" : "text-muted", i % 2 === 1 && "max-[374px]:invisible")}>{thMonth(month).split(" ")[0]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
