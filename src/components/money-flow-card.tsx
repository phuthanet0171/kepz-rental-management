import clsx from "clsx";
import type { CSSProperties } from "react";
import { Money } from "@/components/overview-parts";
import { baht } from "@/lib/format";
import { moneyFlow } from "@/lib/money-flow";

/** รายรับ / รายจ่าย / คงเหลือ เป็นช่องน้ำตามสัดส่วน + เหรียญ 10 เหรียญที่เหลือ (ภาพเคลื่อนไหวอยู่ใน overview.css) */
export function MoneyFlowCard({ income, expense }: { income: number; expense: number }) {
  const net = income - expense;
  const { kept, spent, coins } = moneyFlow(income, expense);
  const loss = net < 0;
  const tanks = [
    { label: "รายรับ", value: baht(income), level: income > 0 ? 100 : 0, pct: income > 0 ? "100%" : null, water: "#3fbf74" },
    { label: "รายจ่าย", value: baht(expense), level: spent ?? (expense > 0 ? 100 : 0), pct: spent === null ? null : `${spent}%`, water: "#e8695f" },
    { label: "คงเหลือ", value: `${loss ? "−" : ""}${baht(Math.abs(net))}`, level: kept ?? 0, pct: loss || kept === null ? null : `${kept}%`, water: "#ffd21f", loss },
  ];
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {tanks.map((t) => (
          <div key={t.label} className="tank" style={{ "--water": t.water, "--level": `${Math.min(100, t.level) * 0.9}%` } as CSSProperties}>
            {t.level > 0 && (
              <span aria-hidden className="tank-water">
                <svg viewBox="0 0 200 8" preserveAspectRatio="none">
                  <path d="M0 8V4q12.5-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V8z" />
                </svg>
              </span>
            )}
            <div className="text-xs text-white/85 sm:text-[13px]">{t.label}</div>
            <div className={clsx("tabular mt-0.5 text-[13px] leading-tight font-bold tracking-tight [overflow-wrap:anywhere] min-[400px]:text-sm sm:text-xl", t.loss && "text-[#ffaba4]")}>
              <Money value={t.value} />
            </div>
            {t.pct && <span className="tabular absolute right-2.5 bottom-1.5 text-xs font-bold sm:right-4 sm:bottom-2.5">{t.pct}</span>}
          </div>
        ))}
      </div>
      {coins && (
        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-5">
          <div aria-hidden className="grid w-full max-w-[26rem] grid-cols-10 gap-1.5">
            {coins.map((c, i) => (
              <span key={i} className={clsx("coin", c < 0.3 && "is-spent")} style={{ "--k": i, "--left": `${c * 100}%` } as CSSProperties}>
                ฿
              </span>
            ))}
          </div>
          <p className="text-[13px] text-white/85 sm:text-sm">
            {loss ? (
              <>
                เดือนนี้<b className="text-[#ffaba4]">จ่ายมากกว่ารับ</b>
              </>
            ) : (
              <>
                รับมา 100 บาท เหลือ <b className="text-brand">{kept} บาท</b>
              </>
            )}
          </p>
        </div>
      )}
    </>
  );
}
