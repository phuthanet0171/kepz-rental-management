"use client";

import clsx from "clsx";
import { Repeat } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/ui";
import { HideIfDeleting } from "@/components/ui/toast";
import { byCategory, EXPENSE_METHOD_LABEL, type Expense } from "@/lib/expenses";
import { baht, money, thDateShort } from "@/lib/format";
import { CategoryIcon } from "./category-icon";
import { ExpenseRow, type ExpenseFormCtx } from "./expense-forms";

const total = (rows: Expense[]) => rows.reduce((a, e) => a + Number(e.amount), 0);

/** รายจ่ายที่จ่ายแล้วของเดือน เป็นใบเสร็จใบยาว: แยกตามวัน แตะหมวดเพื่อดูเฉพาะหมวด แตะรายการเพื่อแก้ */
export function Receipt({ ctx, rows, places }: { ctx: ExpenseFormCtx; rows: Expense[]; /** ที่อยู่ของแต่ละรายการ ตาม id */ places: Record<string, string> }) {
  const cats = byCategory(rows);
  const [picked, setPicked] = useState<string | null>(null);
  const cat = cats.some((c) => c.category === picked) ? picked : null;
  const list = cat ? rows.filter((e) => e.category === cat) : rows;
  const days = [...new Set(list.map((e) => e.paid_on))].map((on) => ({ on, items: list.filter((e) => e.paid_on === on) }));

  return (
    <section className="receipt-shadow min-w-0" aria-label="จ่ายไปแล้ว">
      <div className="receipt">
        <div className="flex items-baseline justify-between gap-3 px-4 sm:px-5">
          <h2 className="text-lg font-bold">จ่ายไปแล้ว</h2>
          {rows.length > 0 && <span className="text-[13px] text-muted">{list.length} รายการ</span>}
        </div>
        {rows.length === 0 ? (
          <EmptyState scene="paid" title="เดือนนี้ยังไม่มีรายจ่าย" description="กด “เพิ่มรายจ่าย” เพื่อบันทึกเงินที่จ่ายออก" />
        ) : (
          <>
            {cats.length > 1 && (
              <div className="no-scrollbar mt-2 mb-1 flex gap-1.5 overflow-x-auto px-4 sm:px-5 lg:flex-wrap" role="group" aria-label="เลือกหมวด">
                {[{ category: null as string | null, total: 0 }, ...cats].map((c) => (
                  <button
                    key={c.category ?? "all"}
                    type="button"
                    aria-pressed={cat === c.category}
                    onClick={() => setPicked(cat === c.category ? null : c.category)}
                    className={clsx("min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition", cat === c.category ? "bg-brand" : "bg-canvas hover:bg-line/60")}
                  >
                    {c.category ?? "ทั้งหมด"}
                    {c.category && <span className="tabular ml-1 font-normal">{money(c.total).replace(/\.00$/, "")}</span>}
                  </button>
                ))}
              </div>
            )}
            {days.map(({ on, items }) => (
              <div key={on} className="receipt-day">
                <h3 className="flex justify-between gap-3 px-4 pt-2.5 text-[13px] sm:px-5">
                  <b>{thDateShort(on)}</b>
                  {items.length > 1 && <span className="tabular text-muted">รวม {baht(total(items))}</span>}
                </h3>
                <ul>
                  {items.map((e) => (
                    <HideIfDeleting key={e.id} id={e.id}>
                      <li>
                        <ExpenseRow ctx={ctx} expense={e}>
                          <span className="flex items-center gap-3">
                            <CategoryIcon category={e.category} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 font-semibold">
                                <span className="min-w-0 [overflow-wrap:anywhere]">{e.category}</span>
                                {e.plan_id && <Repeat className="size-3.5 shrink-0 text-muted" aria-label="รายจ่ายประจำ" />}
                              </span>
                              <span className="line-clamp-2 text-[12.5px] text-muted">{[places[e.id], e.note, EXPENSE_METHOD_LABEL[e.method]].filter(Boolean).join(" · ")}</span>
                            </span>
                            <span className="tabular shrink-0 font-semibold">{money(e.amount)}</span>
                          </span>
                        </ExpenseRow>
                      </li>
                    </HideIfDeleting>
                  ))}
                </ul>
              </div>
            ))}
            <p className="tabular mx-4 mt-2 flex justify-between gap-3 border-t-2 border-dashed border-ink pt-3 text-lg font-bold sm:mx-5">
              <span>รวม{cat && ` ${cat}`}</span>
              {baht(total(list))}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
