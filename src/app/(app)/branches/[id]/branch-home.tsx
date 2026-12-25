import { ChevronRight, MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { MoneyFlowCard } from "@/components/money-flow-card";
import { Badge } from "@/components/ui";
import { shortMonth } from "@/lib/format";
import { formatPhone } from "@/lib/thai-validate";
import { AddExpenseButton } from "../../expenses/expense-forms";
import { DueRows } from "../../expenses/parts";
import { TodayWork } from "../../today-work";
import { EditBranchButton } from "./branch-actions";
import { flowByCode, loadBranch } from "./branch-data";
import { BranchDoors } from "./branch-doors";

/**
 * หน้าแรกเมื่อเลือกสาขานี้ไว้ด้านบน = งานวันนี้ (การ์ดดำ) · ประตูที่ให้เช่า · เงินเดือนนี้พร้อมรายจ่ายถึงกำหนด
 * ตั้งค่าของสาขา (ราคา พนักงาน รูป ลบสาขา) อยู่หน้าจัดการสาขา (branch-manage.tsx)
 */
export async function BranchHome({ id }: { id: string }) {
  const { nav, today, month, branch: b, units, unitTypes, typeCats, summary, expensesReady, due, ctx, names } = await loadBranch(id);
  const flow = flowByCode(typeCats);

  return (
    <div className="overview">
      {/* หัวกะทัดรัด: ชื่อ + ปุ่มแก้ไขบรรทัดเดียว ที่อยู่/เบอร์อีกบรรทัด (งานวันนี้ขึ้นมาเห็นเร็ว) */}
      <header className="mb-4 sm:mb-5">
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-bold tracking-tight sm:text-[1.75rem]">
            {b.name} {!b.is_active && <Badge>ปิดใช้งาน</Badge>}
          </h1>
          <EditBranchButton branch={b} unitTypes={unitTypes} />
        </div>
        {(b.address || b.phone) && (
          <p className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted sm:text-sm">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{[b.address, b.phone && formatPhone(b.phone)].filter(Boolean).join(" · ")}</span>
          </p>
        )}
      </header>
      <div className="branch-home">
        <TodayWork mode={nav.mode} hasDaily={units.some((u) => flow(u.unit_type_code) === "daily")} />
        <BranchDoors branchId={b.id} units={units} types={typeCats} />
        <section className="branch-money card card-dark p-4 sm:p-5" aria-label="รายรับ รายจ่าย คงเหลือ">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold">รายรับ − รายจ่าย <span className="whitespace-nowrap">· {shortMonth(month)}</span></h2>
            {expensesReady && (
              <AddExpenseButton
                ctx={ctx}
                branchId={b.id}
                triggerClassName="-my-2 inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-white/10 px-3.5 text-[13px] font-semibold hover:bg-white/16"
              >
                <Plus className="size-4" /> รายจ่าย
              </AddExpenseButton>
            )}
          </div>
          <MoneyFlowCard income={summary.income} expense={summary.expense} />
          {expensesReady && <DueRows ctx={ctx} due={due} names={names} month={month} today={today} />}
          <Link href="/expenses" className="mt-2 -mb-2 inline-flex min-h-10 items-center gap-0.5 text-[13px] text-muted hover:text-ink">
            ดูรายจ่ายทั้งหมด <ChevronRight className="size-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}
