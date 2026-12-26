import clsx from "clsx";
import { ChevronRight, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui";
import { getExpenseFormData, getUnitMoney } from "@/lib/expenses-server";
import { baht, money, thDate, thMonthLong, todayTH } from "@/lib/format";
import { AddExpenseButton, ExpenseRow, type ExpenseFormCtx } from "../../expenses/expense-forms";

/**
 * รายรับ-รายจ่ายของห้อง/ของชิ้นเดียว (เฉพาะเจ้าของ): เดือนนี้กับทั้งปี และรายจ่ายล่าสุดของห้องนี้
 * รายรับ = ค่าเช่าที่รับแล้ว ไม่รวมเงินประกันที่ต้องคืน · รายจ่าย = ที่บันทึกโดยเลือกห้องนี้
 */
export async function UnitMoneyCard({
  unitId,
  branchId,
  noun,
  unitWord,
  className,
}: {
  unitId: string;
  branchId: string;
  /** "ห้องนี้" หรือ "ชิ้นนี้" */
  noun: string;
  unitWord: string;
  className?: string;
}) {
  const [m, form] = await Promise.all([getUnitMoney(unitId), getExpenseFormData()]);
  if (m.missing) {
    return (
      <Card className={clsx("p-4 text-sm text-muted sm:p-5", className)}>
        ยังดูรายจ่ายของ{noun}ไม่ได้ กรุณารันไฟล์ 0027_expenses.sql ใน Supabase ก่อน
      </Card>
    );
  }
  const ctx: ExpenseFormCtx = {
    branches: form.branches.filter((b) => b.is_active || b.id === branchId).map((b) => ({ id: b.id, name: b.name })),
    units: form.units.filter((u) => u.status !== "inactive" || u.id === unitId),
    categories: form.categories,
    today: todayTH(),
    unitWord,
  };
  const rows = [
    { label: thMonthLong(m.ym), ...m.month },
    { label: `ทั้งปี ${m.year + 543}`, ...m.yearSum },
  ];
  return (
    <Card className={clsx("overflow-hidden", className)}>
      <CardHeader
        title={`รายรับ–รายจ่าย${noun}`}
        description="รายรับไม่รวมเงินประกันที่ต้องคืน"
        action={
          <AddExpenseButton ctx={ctx} branchId={branchId} unitId={unitId} triggerClassName="btn btn-outline btn-sm min-h-10">
            <Plus className="size-3.5" /> รายจ่าย
          </AddExpenseButton>
        }
      />
      {/* จอแคบ (320px): ชื่อเดือนขึ้นบรรทัดใหม่ได้ และช่องแคบลง ไม่ให้ช่องคงเหลือถูกตัด */}
      <table className="w-full text-[13px] sm:text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="px-3 py-2 text-left font-medium sm:px-5" />
            <th className="px-1.5 py-2 text-right font-medium sm:px-2">รายรับ</th>
            <th className="px-1.5 py-2 text-right font-medium sm:px-2">รายจ่าย</th>
            <th className="px-3 py-2 text-right font-medium sm:px-5">คงเหลือ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {rows.map((r) => {
            const net = r.income - r.expense;
            return (
              <tr key={r.label}>
                <td className="px-3 py-2.5 font-medium sm:px-5 sm:whitespace-nowrap">{r.label}</td>
                <td className="tabular px-1.5 py-2.5 text-right text-ok sm:px-2">{money(r.income)}</td>
                <td className="tabular px-1.5 py-2.5 text-right text-bad sm:px-2">{money(r.expense)}</td>
                <td className={clsx("tabular px-3 py-2.5 text-right font-bold sm:px-5", net < 0 && "text-bad")}>
                  {net < 0 ? "−" : ""}
                  {money(Math.abs(net))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="border-t border-line">
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1 sm:px-5">
          <span className="text-xs font-semibold text-muted">รายจ่ายล่าสุดของ{noun}</span>
          {m.count > 0 && (
            <Link href={`/expenses?unit=${unitId}`} className="inline-flex items-center gap-0.5 text-xs text-muted hover:text-ink">
              ดูทั้งหมด <ChevronRight className="size-3.5" />
            </Link>
          )}
        </div>
        {m.recent.length === 0 ? (
          <p className="flex items-center gap-2 px-4 pt-1 pb-4 text-sm text-muted sm:px-5">
            <Receipt className="size-4" /> ปีนี้ยังไม่มีรายจ่ายที่ระบุ{noun}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {m.recent.map((e) => (
              <li key={e.id}>
                <ExpenseRow ctx={ctx} expense={e}>
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{e.category}</span>
                      <span className="block truncate text-xs text-muted">
                        {thDate(e.paid_on)}
                        {e.note && ` · ${e.note}`}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-semibold">{baht(e.amount)}</span>
                  </span>
                </ExpenseRow>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
