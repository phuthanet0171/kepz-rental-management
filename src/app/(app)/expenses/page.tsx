import { getBranchScope, pageBranch } from "@/lib/branch-scope";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { duePlans, isMonth, shiftMonth } from "@/lib/expenses";
import { getExpenseFormData, getExpensePlans, getMonthSummary, getPaidForPeriod } from "@/lib/expenses-server";
import { thMonthLong, todayTH } from "@/lib/format";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { isDemo } from "@/lib/demo/mode";
import type { Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import { BillBoard } from "./bill-board";
import { AddExpenseButton, type ExpenseFormCtx } from "./expense-forms";
import { UnitFilter } from "./unit-filter";
import { place, PlanList, type Names } from "./parts";
import { Receipt } from "./receipt";

export const metadata: Metadata = { title: "รายจ่าย" };

/** พนักงานของกิจการ (โหมดทดลอง = null ให้หน้าเว็บอ่านจากเครื่อง) · ยังไม่มีตาราง/โหลดไม่ได้ = ไม่แสดงส่วนค่าจ้าง */
async function getStaff(): Promise<Employee[] | null> {
  if (isDemo) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_members").select("data").order("created_at");
  return error ? [] : (data ?? []).map((r) => r.data as Employee);
}

/** รายจ่าย (เงินออก) รายเดือน (เจ้าของเลือกแบบ "บิลหนีบราว" 26 ธ.ค. 2569): บิลที่ต้องจ่ายหนีบไว้บนสุด ที่จ่ายแล้วเป็นใบเสร็จใบยาว */
export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  await requireOwner();
  const sp = await searchParams;
  const today = todayTH();
  const thisMonth = today.slice(0, 7);
  const month = isMonth(sp.month) ? sp.month : thisMonth;

  const [form, nav] = await Promise.all([getExpenseFormData(), getNavContext()]);
  // ?unit= ดูเฉพาะห้อง/ของชิ้นเดียว (สาขาตามห้องนั้น) · ?branch= ทั้งสาขา
  const unit = typeof sp.unit === "string" ? form.units.find((u) => u.id === sp.unit) : undefined;
  const unitId = unit?.id ?? null;
  // ไม่ระบุ = สาขาที่เลือกไว้ด้านบน
  const [picked, { id: scopeId }] = await Promise.all([pageBranch(sp.branch), getBranchScope()]);
  const branchId = unit ? unit.branch_id : picked && form.branches.some((b) => b.id === picked) ? picked : null;
  const [summary, allPlans, paid, staff] = await Promise.all([
    getMonthSummary(month, branchId, unitId),
    getExpensePlans(branchId),
    getPaidForPeriod(month),
    getStaff(),
  ]);
  const plans = { ...allPlans, rows: unitId ? allPlans.rows.filter((p) => p.unit_id === unitId) : allPlans.rows };

  const w = wordsOf(nav);
  // เมนู "รายจ่าย" ของตัวเอง (ทุกแบบกิจการ) · เงินเดือนพนักงานที่กดจ่ายแล้วลงเป็นหมวด "ค่าจ้าง" ของสาขาพนักงาน
  const title = "รายจ่าย";
  if (summary.missing || plans.missing) {
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="warn">
          <p className="font-semibold">ฐานข้อมูลยังไม่มีตารางรายจ่าย</p>
          <p className="mt-1">เปิด Supabase &gt; SQL Editor แล้วรันไฟล์ 0027_expenses.sql จากนั้นรีเฟรชหน้านี้</p>
        </Alert>
      </>
    );
  }

  const activeBranches = form.branches.filter((b) => b.is_active || b.id === branchId);
  const ctx: ExpenseFormCtx = {
    branches: activeBranches.map((b) => ({ id: b.id, name: b.name })),
    units: form.units.filter((u) => u.status !== "inactive"),
    categories: form.categories,
    today,
    unitWord: w.unitsShort,
  };
  const names: Names = {
    branch: new Map(form.branches.map((b) => [b.id, b.name])),
    unit: new Map(form.units.map((u) => [u.id, u.code])),
  };
  const due = duePlans(plans.rows, paid, month);
  const showBranch = !branchId && form.branches.length > 1;
  // บอกเฉพาะที่ไม่รู้อยู่แล้ว: ดูสาขาเดียว = บอกแค่ห้อง (ของทั้งสาขา = ไม่บอก)
  const whereOf = (r: { branch_id: string; unit_id: string | null }) => (showBranch || r.unit_id ? place(names, r, showBranch).replace(/ · ทั้งสาขา$/, "") : "");
  const branchName = branchId ? names.branch.get(branchId) : null;

  // เปลี่ยนเดือน = ห้องเดิม · เปลี่ยนสาขา = ล้างห้อง
  const href = (p: { month?: string; branch?: string | null; unit?: string | null }) => {
    const q = new URLSearchParams();
    const m = p.month ?? month;
    const u = p.unit === undefined ? (p.branch === undefined ? unitId : null) : p.unit;
    const b = p.branch === undefined ? branchId : p.branch;
    if (m !== thisMonth) q.set("month", m);
    if (u) q.set("unit", u);
    else if (b) q.set("branch", b);
    const s = q.toString();
    return s ? `/expenses?${s}` : "/expenses";
  };
  // ห้อง/ของในสาขาที่เลือก (รวมที่ปิดใช้แล้วถ้ากำลังดูอยู่)
  const branchUnits = branchId ? form.units.filter((u) => u.branch_id === branchId && (u.status !== "inactive" || u.id === unitId)) : [];

  const showAll = form.branches.length > 1 && !scopeId;

  return (
    <div className="overview">
      <header className="mb-3 flex items-center justify-between gap-3 lg:mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
        <AddExpenseButton ctx={ctx} branchId={branchId ?? undefined} unitId={unitId ?? undefined} triggerClassName="btn btn-brand shrink-0" />
      </header>

      {/* เดือน + สาขา/ห้อง */}
      <div className="mb-3.5 flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between lg:mb-4.5">
        <div className="flex items-center justify-between gap-3">
          <Link href={href({ month: shiftMonth(month, -1) })} className="btn size-11 min-h-0 bg-surface p-0" aria-label="เดือนก่อน">
            <ChevronLeft className="size-5" />
          </Link>
          <div className="text-center md:min-w-36">
            <div className="text-[17px] font-bold">{thMonthLong(month)}</div>
            {month !== thisMonth && (
              <Link href={href({ month: thisMonth })} className="-my-1.5 inline-flex min-h-10 items-center px-3 text-xs text-muted underline underline-offset-2">
                กลับเดือนนี้
              </Link>
            )}
          </div>
          <Link href={href({ month: shiftMonth(month, 1) })} className="btn size-11 min-h-0 bg-surface p-0" aria-label="เดือนถัดไป">
            <ChevronRight className="size-5" />
          </Link>
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center">
          {showAll && (
            <nav className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" aria-label="เลือกสาขา">
              {[{ id: null as string | null, name: "ทุกสาขา" }, ...activeBranches].map((b) => (
                <Link
                  key={b.id ?? "all"}
                  href={href({ branch: b.id })}
                  aria-current={branchId === b.id ? "true" : undefined}
                  className={clsx(
                    "inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
                    branchId === b.id ? "bg-ink text-white" : "bg-surface hover:bg-line/60",
                  )}
                >
                  {b.name}
                </Link>
              ))}
            </nav>
          )}
          {branchUnits.length > 0 && (
            <UnitFilter
              value={unitId ?? ""}
              label={`เลือก${w.unitsShort}`}
              allLabel={`ทุก${w.unitsShort}ใน${branchName ?? "สาขานี้"}`}
              options={branchUnits.map((u) => ({ id: u.id, label: `${u.code} · ${u.unit_type_name}` }))}
              links={Object.fromEntries([["", href({ unit: null })], ...branchUnits.map((u) => [u.id, href({ unit: u.id })])])}
            />
          )}
        </div>
      </div>

      {/* หน้านี้แสดงเฉพาะรายจ่าย · รายรับหักรายจ่ายดูที่หน้าภาพรวม / หน้าสาขา */}
      <div className="expense-grid">
        <div className="expense-side">
          <BillBoard
            key={`${month}:${branchId ?? "all"}:${unitId ?? ""}`}
            ctx={ctx}
            due={due.map((d) => ({ ...d, place: whereOf(d.plan) }))}
            paidPlans={paid.flatMap((e) => (e.plan_id && e.period === `${month}-01` ? [e.plan_id] : []))}
            spent={summary.expense}
            // ค่าจ้างเป็นของทั้งสาขา: ดูเฉพาะห้อง/ของชิ้นเดียว = ไม่แสดง
            staff={unitId ? undefined : staff}
            month={month}
            branchId={branchId}
            branches={form.branches.map((b) => ({ id: b.id, name: b.name }))}
            hasPlans={plans.rows.length > 0}
          />
          <PlanList ctx={ctx} plans={plans.rows} names={names} month={month} branchId={branchId ?? undefined} showBranch={showBranch} />
        </div>
        <Receipt
          key={`${month}:${branchId ?? "all"}:${unitId ?? ""}`}
          ctx={ctx}
          rows={summary.expenses}
          places={Object.fromEntries(summary.expenses.map((e) => [e.id, whereOf(e)]))}
        />
      </div>
    </div>
  );
}
