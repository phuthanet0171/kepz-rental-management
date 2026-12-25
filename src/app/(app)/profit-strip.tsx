import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getMonthSummary } from "@/lib/expenses-server";
import { shortMonth, todayTH } from "@/lib/format";
import { MoneyFlowCard } from "@/components/money-flow-card";

/**
 * หน้าภาพรวม (เจ้าของ): รายรับ − รายจ่าย = คงเหลือ ของเดือนที่เลือก ทุกสาขา
 * คิดแบบเดียวกับหน้าสาขาและรายงาน: รายรับ = ค่าเช่าที่รับแล้ว (รวมเช่ารายวัน) ไม่รวมเงินประกันที่ต้องคืน
 * ยังไม่มีตารางรายจ่าย (ยังไม่รัน 0027) = ไม่แสดง
 */
export async function ProfitStrip({ month }: { month: string }) {
  const s = await getMonthSummary(month, null);
  if (s.missing) return null;
  const href = month === todayTH().slice(0, 7) ? "/expenses" : `/expenses?month=${month}`;
  return (
    <section className="card card-dark mb-3 p-3 sm:p-4" aria-label="รายรับ รายจ่าย คงเหลือ">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">
          รายรับ − รายจ่าย · {shortMonth(month)}
        </h2>
        <Link href={href} className="inline-flex shrink-0 items-center gap-0.5 text-sm text-muted hover:text-ink">
          ดูรายจ่าย <ChevronRight className="size-4" />
        </Link>
      </div>
      <MoneyFlowCard income={s.income} expense={s.expense} />
      <p className="mt-2.5 text-xs text-muted">รายรับ = ค่าเช่าที่รับแล้ว ไม่รวมเงินประกันที่ต้องคืน</p>
    </section>
  );
}
