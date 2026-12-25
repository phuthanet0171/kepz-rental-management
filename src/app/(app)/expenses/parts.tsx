/** ส่วนแสดงผลรายจ่ายที่ใช้ทั้งหน้า "รายจ่าย" และหน้าสาขา */
import clsx from "clsx";
import { CalendarClock, Repeat } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui";
import { HideIfDeleting } from "@/components/ui/toast";
import { byCategory, EXPENSE_METHOD_LABEL, type Expense, type ExpensePlan } from "@/lib/expenses";
import { baht, money, thDate } from "@/lib/format";
import { AddPlanButton, EditPlanButton, ExpenseRow, PayPlanButton, PlanActiveSwitch, type ExpenseFormCtx } from "./expense-forms";

type Names = { branch: Map<string, string>; unit: Map<string, string> };

/** ที่อยู่ของรายจ่าย: "สาขา · ห้อง" หรือ "ทั้งสาขา" */
function place(names: Names, r: { branch_id: string; unit_id: string | null }, showBranch: boolean) {
  const unit = r.unit_id ? (names.unit.get(r.unit_id) ?? "ห้องที่ลบแล้ว") : "ทั้งสาขา";
  return showBranch ? `${names.branch.get(r.branch_id) ?? "-"} · ${unit}` : unit;
}

/** รายรับ / รายจ่าย / คงเหลือ ของเดือน */
export function MoneySummary({ income, expense, className }: { income: number; expense: number; className?: string }) {
  const net = income - expense;
  const items = [
    { label: "รายรับ", value: baht(income), cls: "text-ok" },
    { label: "รายจ่าย", value: baht(expense), cls: "text-bad" },
    { label: "คงเหลือ", value: `${net < 0 ? "−" : ""}${baht(Math.abs(net))}`, cls: net < 0 ? "text-bad" : "text-ink" },
  ];
  return (
    <div className={clsx("grid grid-cols-3 gap-2 sm:gap-3", className)}>
      {items.map((it, i) => (
        <div key={it.label} className={clsx("min-w-0 rounded-xl px-2.5 py-2.5 sm:px-4 sm:py-3", i === 2 ? "bg-brand-soft" : "bg-canvas")}>
          <div className="text-xs text-muted">{it.label}</div>
          <div className={clsx("tabular mt-0.5 text-[13px] leading-tight font-bold tracking-tight [overflow-wrap:anywhere] min-[400px]:text-sm sm:text-xl", it.cls)}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

/** รายจ่ายประจำที่ยังไม่ได้จ่ายของเดือน */
export function DueList({
  ctx,
  due,
  names,
  month,
  today,
  showBranch,
}: {
  ctx: ExpenseFormCtx;
  due: { plan: ExpensePlan; dueOn: string }[];
  names: Names;
  month: string;
  today: string;
  showBranch: boolean;
}) {
  if (due.length === 0) return null;
  const total = due.reduce((a, d) => a + Number(d.plan.amount), 0);
  return (
    <Card className="mb-4 overflow-hidden border-warn/40">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <CalendarClock className="size-4 text-warn" /> ถึงกำหนดจ่าย
          </span>
        }
        description={`รายจ่ายประจำที่ยังไม่ได้บันทึกว่าจ่าย · รวม ${money(total)} บาท`}
      />
      <ul className="divide-y divide-line">
        {due.map(({ plan, dueOn }) => {
          const late = dueOn < today;
          return (
            <HideIfDeleting key={plan.id} id={`due:${plan.id}`}>
            <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{plan.category}</span>
                  {late ? <Badge tone="bad">เลยกำหนด</Badge> : <Badge tone="warn">จ่ายวันที่ {thDate(dueOn)}</Badge>}
                </div>
                {/* ขึ้นได้ 2 บรรทัด: ข้างขวามียอด + ปุ่มจ่าย ที่ว่างบนมือถือแคบ ตัดเหลือ "ค่าเช่าที่ดิน จ่า…" */}
                <div className="mt-0.5 line-clamp-2 text-xs text-muted">
                  {place(names, plan, showBranch)}
                  {plan.note && ` · ${plan.note}`}
                </div>
              </div>
              <span className="tabular shrink-0 font-semibold">{money(plan.amount)}</span>
              <PayPlanButton ctx={ctx} plan={plan} period={month} dueOn={dueOn} />
            </li>
            </HideIfDeleting>
          );
        })}
      </ul>
    </Card>
  );
}

/** รายจ่ายถึงกำหนดแบบแถวสั้น อยู่ในการ์ดเงินพื้นดำของหน้าแรกสาขา */
export function DueRows({ ctx, due, names, month, today }: { ctx: ExpenseFormCtx; due: { plan: ExpensePlan; dueOn: string }[]; names: Names; month: string; today: string }) {
  if (due.length === 0) return null;
  return (
    <ul className="mt-2.5 space-y-2">
      {due.map(({ plan, dueOn }) => (
        <HideIfDeleting key={plan.id} id={`due:${plan.id}`}>
          <li className="flex items-center gap-3 rounded-2xl bg-white/6 px-3.5 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2 font-semibold">
                {plan.category} <span className="tabular">{baht(plan.amount)}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 text-xs text-muted">
                <span className={dueOn < today ? "font-semibold text-bad" : "text-warn"}>{dueOn < today ? "เลยกำหนด" : `จ่ายวันที่ ${thDate(dueOn)}`}</span> · {place(names, plan, false)}
                {plan.note && ` · ${plan.note}`}
              </span>
            </span>
            <PayPlanButton ctx={ctx} plan={plan} period={month} dueOn={dueOn} triggerClassName="min-h-11 shrink-0 rounded-xl bg-brand px-4 text-sm font-bold text-[#111]" />
          </li>
        </HideIfDeleting>
      ))}
    </ul>
  );
}

/** ยอดรายจ่ายแยกตามหมวด (แท่งยาวตามสัดส่วน) */
export function CategoryBreakdown({ rows }: { rows: Pick<Expense, "category" | "amount">[] }) {
  const cats = byCategory(rows);
  if (cats.length === 0) return null;
  const max = cats[0].total;
  const sum = cats.reduce((a, c) => a + c.total, 0);
  return (
    <Card className="mb-4">
      <CardHeader title="แยกตามหมวด" />
      <ul className="space-y-3 px-4 py-4 sm:px-5">
        {cats.map((c) => (
          <li key={c.category}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium">{c.category}</span>
              <span className="tabular shrink-0">
                {money(c.total)} <span className="text-xs text-muted">({Math.round((c.total / sum) * 100)}%)</span>
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-line/60">
              <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(2, (c.total / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** รายการรายจ่าย ล่าสุดก่อน · แตะเพื่อแก้ */
export function ExpenseList({
  ctx,
  rows,
  names,
  showBranch,
  title = "รายการ",
  action,
  empty,
}: {
  ctx: ExpenseFormCtx;
  rows: Expense[];
  names: Names;
  showBranch: boolean;
  title?: string;
  action?: ReactNode;
  empty?: string;
}) {
  return (
    <Card className="mb-4 overflow-hidden">
      <CardHeader title={title} description={rows.length ? `${rows.length} รายการ · แตะเพื่อแก้ไข` : undefined} action={action} />
      {rows.length === 0 ? (
        <EmptyState scene="paid" title={empty ?? "ยังไม่มีรายจ่าย"} description="กด “เพิ่มรายจ่าย” เพื่อบันทึกเงินที่จ่ายออก" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((e) => (
            <HideIfDeleting key={e.id} id={e.id}>
            <li>
              <ExpenseRow ctx={ctx} expense={e}>
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span className="font-semibold">{e.category}</span>
                      {e.plan_id && <Repeat className="size-3.5 text-muted" aria-label="รายจ่ายประจำ" />}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {place(names, e, showBranch)}
                      {e.note && ` · ${e.note}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block font-semibold">{money(e.amount)}</span>
                    <span className="block text-xs text-muted">
                      {thDate(e.paid_on)} · {EXPENSE_METHOD_LABEL[e.method]}
                    </span>
                  </span>
                </span>
              </ExpenseRow>
            </li>
            </HideIfDeleting>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** รายจ่ายประจำทั้งหมด (ที่ปิดแล้วแสดงจางๆ) */
export function PlanList({
  ctx,
  plans,
  names,
  month,
  branchId,
  showBranch,
}: {
  ctx: ExpenseFormCtx;
  plans: ExpensePlan[];
  names: Names;
  month: string;
  branchId?: string;
  showBranch: boolean;
}) {
  const perMonth = plans.filter((p) => p.is_active).reduce((a, p) => a + Number(p.amount), 0);
  return (
    <Card className="mb-4 overflow-hidden">
      <CardHeader
        title="รายจ่ายประจำ"
        description={plans.length ? `จ่ายทุกเดือน รวม ${money(perMonth)} บาท/เดือน` : "เช่น ค่าเช่าที่ ค่าดูแล ที่ต้องจ่ายทุกเดือน ระบบจะเตือนเมื่อถึงกำหนด"}
        action={<AddPlanButton ctx={ctx} branchId={branchId} month={month} />}
      />
      {plans.length > 0 && (
        <ul className="divide-y divide-line">
          {plans.map((p) => (
            <HideIfDeleting key={p.id} id={p.id}>
            <li className={clsx("flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-5", !p.is_active && "[&>*:not([role=switch])]:opacity-55")}>
              <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-xl bg-canvas leading-none">
                <span className="text-xs text-muted">วันที่</span>
                <span className="tabular mt-0.5 text-sm font-bold">{p.day_of_month}</span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="font-semibold">{p.category}</span>
                  {!p.is_active && <Badge>หยุดแล้ว</Badge>}
                </div>
                <div className="mt-0.5 line-clamp-2 text-xs text-muted">
                  {place(names, p, showBranch)}
                  {p.end_month && ` · ถึง ${thDate(p.end_month).replace(/^1 /, "")}`}
                  {p.note && ` · ${p.note}`}
                </div>
              </div>
              <span className="tabular shrink-0 font-semibold">{money(p.amount)}</span>
              <PlanActiveSwitch plan={p} />
              <EditPlanButton ctx={ctx} plan={p} month={month} />
            </li>
            </HideIfDeleting>
          ))}
        </ul>
      )}
    </Card>
  );
}

export type { Names };
