import { getBranchScope, pageBranch } from "@/lib/branch-scope";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, PageHeader } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { duePlans, isMonth, shiftMonth } from "@/lib/expenses";
import { getExpenseFormData, getExpensePlans, getMonthSummary, getPaidForPeriod } from "@/lib/expenses-server";
import { baht, thMonthLong, todayTH } from "@/lib/format";
import { wordsOf } from "@/lib/nav";
import { getNavContext } from "@/lib/nav-context";
import { isDemo } from "@/lib/demo/mode";
import type { Employee } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import { PayrollCard } from "./payroll-card";
import { AddExpenseButton, type ExpenseFormCtx } from "./expense-forms";
import { UnitFilter } from "./unit-filter";
import { CategoryBreakdown, DueList, ExpenseList, PlanList, type Names } from "./parts";

export const metadata: Metadata = { title: "รายจ่าย" };

/** พนักงานของกิจการ (โหมดทดลอง = null ให้หน้าเว็บอ่านจากเครื่อง) · ยังไม่มีตาราง/โหลดไม่ได้ = ไม่แสดงส่วนค่าจ้าง */
async function getStaff(): Promise<Employee[] | null> {
  if (isDemo) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_members").select("data").order("created_at");
  return error ? [] : (data ?? []).map((r) => r.data as Employee);
}

/** รายจ่าย (เงินออก) รายเดือน แยกสาขา: สรุปรายรับ-รายจ่าย ถึงกำหนดจ่าย แยกหมวด รายการ และรายจ่ายประจำ */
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

  return (
    <>
      <PageHeader
        title={title}
        subtitle={`เงินที่จ่ายออก แยกตามสาขาและ${w.unitsShort}`}
        actions={<AddExpenseButton ctx={ctx} branchId={branchId ?? undefined} unitId={unitId ?? undefined} />}
      />

      {/* เดือน + สาขา */}
      <div className="mb-4 space-y-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-1">
          <Link href={href({ month: shiftMonth(month, -1) })} className="btn btn-ghost size-10 min-h-0 p-0" aria-label="เดือนก่อน">
            <ChevronLeft className="size-5" />
          </Link>
          <div className="text-center">
            <div className="font-semibold">{thMonthLong(month)}</div>
            {month !== thisMonth && (
              <Link href={href({ month: thisMonth })} className="text-xs text-muted underline underline-offset-2">
                กลับเดือนนี้
              </Link>
            )}
          </div>
          <Link href={href({ month: shiftMonth(month, 1) })} className="btn btn-ghost size-10 min-h-0 p-0" aria-label="เดือนถัดไป">
            <ChevronRight className="size-5" />
          </Link>
        </div>
        {form.branches.length > 1 && !scopeId && (
          <nav className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="เลือกสาขา">
            {[{ id: null as string | null, name: "ทุกสาขา" }, ...activeBranches].map((b) => (
              <Link
                key={b.id ?? "all"}
                href={href({ branch: b.id })}
                className={clsx(
                  "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap transition",
                  branchId === b.id ? "border-ink bg-ink font-semibold text-white" : "border-line bg-surface text-ink-2 hover:border-ink/30",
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

      {/* หน้านี้แสดงเฉพาะรายจ่าย · รายรับหักรายจ่ายดูที่หน้าภาพรวม / หน้าสาขา */}
      <Card className="mb-4 p-4">
        <div className="text-xs text-muted">
          รายจ่าย{thMonthLong(month)} · {unit ? `${w.unitsShort} ${unit.code}` : (branchName ?? "ทุกสาขา")}
        </div>
        <div className="tabular mt-0.5 text-3xl font-bold tracking-tight text-bad">{baht(summary.expense)}</div>
        <div className="mt-1 text-xs text-muted">
          จ่ายแล้ว {summary.expenses.length} รายการ
          {due.length > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-warn">ถึงกำหนดอีก {baht(due.reduce((a, d) => a + Number(d.plan.amount), 0))}</span>
            </>
          )}
        </div>
      </Card>

      <DueList ctx={ctx} due={due} names={names} month={month} today={today} showBranch={showBranch} />
      {/* ค่าจ้างเป็นของทั้งสาขา: ดูเฉพาะห้อง/ของชิ้นเดียว = ไม่แสดง */}
      {!unitId && (
        <PayrollCard
          key={`${month}:${branchId ?? "all"}`}
          initial={staff}
          month={month}
          branchId={branchId}
          branches={form.branches.map((b) => ({ id: b.id, name: b.name }))}
        />
      )}
      <CategoryBreakdown rows={summary.expenses} />
      <ExpenseList
        ctx={ctx}
        rows={summary.expenses}
        names={names}
        showBranch={showBranch}
        title={`รายจ่าย${thMonthLong(month)}${unit ? ` · ${unit.code}` : ""}`}
        empty="เดือนนี้ยังไม่มีรายจ่าย"
      />
      <PlanList ctx={ctx} plans={plans.rows} names={names} month={month} branchId={branchId ?? undefined} showBranch={showBranch} />
    </>
  );
}
