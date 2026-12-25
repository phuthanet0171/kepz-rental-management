"use client";

import clsx from "clsx";
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { saveStaffMember } from "@/app/(app)/staff/actions";
import { Money } from "@/components/overview-parts";
import { Badge } from "@/components/ui";
import { toast } from "@/components/ui/toast";
import { safeAction } from "@/lib/client-errors";
import { isDemo } from "@/lib/demo/mode";
import type { ExpensePlan } from "@/lib/expenses";
import { baht, daysBetween, money, thDate, thMonthLong } from "@/lib/format";
import { fullName, loadStaff, saveStaff, teamPayroll, withPaid, type Employee } from "@/lib/staff";
import { CategoryIcon } from "./category-icon";
import { PayPlanButton, type ExpenseFormCtx } from "./expense-forms";

const saveRemote = safeAction(saveStaffMember, "บันทึกการจ่ายค่าจ้างไม่สำเร็จ");
/** ประทับตรา + ปลิวออก (ตรงกับ .bill.is-paid ใน overview.css) */
const LEAVE_MS = 1300;
const PAY_BUTTON = "btn btn-brand mt-auto w-full";

export type DueBill = { plan: ExpensePlan; dueOn: string; /** "" = ดูอยู่สาขาเดียว ไม่ต้องบอก */ place: string };

/**
 * การ์ดดำบนสุดของหน้ารายจ่าย: ยอดที่ยังต้องจ่าย/จ่ายแล้ว และบิลที่หนีบไว้บนราว (รายจ่ายประจำที่ถึงรอบ + ค่าจ้างพนักงาน)
 * จ่ายแล้วบิลอยู่ต่ออีกครู่เพื่อประทับตราแล้วปลิวออก ถึงข้อมูลใหม่จากเซิร์ฟเวอร์จะไม่มีบิลนั้นแล้ว
 * staff = null คือโหมดทดลอง (ข้อมูลพนักงานอยู่ในเครื่อง) · undefined = ไม่แสดงค่าจ้าง (ดูเฉพาะห้อง)
 */
export function BillBoard({
  ctx,
  due,
  paidPlans,
  spent,
  staff,
  month,
  branchId,
  branches,
  hasPlans,
}: {
  ctx: ExpenseFormCtx;
  due: DueBill[];
  /** รายจ่ายประจำที่จ่ายรอบนี้แล้ว: แยกบิลที่หายเพราะจ่าย ออกจากที่หายเพราะลบหรือหยุดเตือน */
  paidPlans: string[];
  spent: number;
  staff: Employee[] | null | undefined;
  month: string;
  /** null = ทุกสาขา */
  branchId: string | null;
  branches: { id: string; name: string }[];
  hasPlans: boolean;
}) {
  const router = useRouter();
  const local = staff === null;
  const [list, setList] = useState<Employee[]>(staff ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [shown, setShown] = useState(due);
  const [gone, setGone] = useState<DueBill[]>([]);
  const [paidStaff, setPaidStaff] = useState<string[]>([]);

  if (shown !== due) {
    setShown(due);
    const paid = shown.filter((b) => paidPlans.includes(b.plan.id) && !due.some((d) => d.plan.id === b.plan.id));
    if (paid.length) setGone([...gone.filter((g) => !paid.some((b) => b.plan.id === g.plan.id)), ...paid]);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- อ่านข้อมูลในเครื่องได้หลัง mount เท่านั้น
    if (local) setList(loadStaff({ demo: isDemo }));
  }, [local]);
  useEffect(() => {
    if (!gone.length && !paidStaff.length) return;
    const t = setTimeout(() => (setGone([]), setPaidStaff([])), LEAVE_MS);
    return () => clearTimeout(t);
  }, [gone, paidStaff]);

  const team = teamPayroll(branchId ? list.filter((e) => e.branchId === branchId) : list, month);
  const showBranch = !branchId && branches.length > 1;
  const branchName = (e: Employee) => branches.find((b) => b.id === e.branchId)?.name;

  const setPaid = async (e: Employee, paid: boolean) => {
    const next = withPaid(e, month, paid);
    const name = fullName(e) || "พนักงาน";
    const undo = () => void setPaid(next, !paid);
    const apply = () => {
      const swap = (l: Employee[]) => l.map((x) => (x.id === e.id ? next : x));
      setList(swap);
      if (paid) setPaidStaff((s) => [...s, e.id]);
      if (local) saveStaff(swap(loadStaff({ demo: isDemo })));
    };
    if (local) {
      apply();
      toast(paid ? `บันทึกว่าจ่ายค่าจ้าง ${name} แล้ว (โหมดทดลองไม่ลงรายจ่าย)` : `ยกเลิกการจ่ายของ ${name} แล้ว`, { undo });
      return;
    }
    setBusy(e.id);
    const res = await saveRemote(next);
    setBusy(null);
    if (res?.error) {
      toast(res.error, { tone: "bad" });
      return;
    }
    apply();
    // ข้อความจากเซิร์ฟเวอร์ = ลงรายจ่ายไม่ได้ (เช่น ยังไม่ระบุสาขา) แจ้งให้รู้
    if (res?.message) toast(res.message, { tone: "info", ms: 8000 });
    else {
      const cost = teamPayroll([e], month).cost;
      toast(paid ? `จ่ายค่าจ้าง ${name} แล้ว · ลงรายจ่าย ${money(cost)} บาท` : `ยกเลิกการจ่ายของ ${name} แล้ว`, { undo });
    }
    router.refresh();
  };

  const plans = [...due.map((b) => ({ ...b, paid: false })), ...gone.filter((g) => !due.some((d) => d.plan.id === g.plan.id)).map((b) => ({ ...b, paid: true }))].sort(
    (a, b) => a.dueOn.localeCompare(b.dueOn) || a.plan.id.localeCompare(b.plan.id),
  );
  const wages = team.rows.filter((r) => !r.p.paid || paidStaff.includes(r.e.id));
  const count = plans.length + wages.length;
  const left = due.reduce((a, b) => a + Number(b.plan.amount), 0) + team.dueNet;
  const total = left + spent;

  return (
    <>
      <section className="card-dark rounded-card bg-coal p-4 text-white lg:p-5.5" aria-label="บิลที่ต้องจ่าย">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {[
            { label: "ยังต้องจ่าย", value: left, cls: "text-brand" },
            { label: "จ่ายไปแล้ว", value: spent, cls: "" },
          ].map((m) => (
            <div key={m.label} className="min-w-max flex-1">
              <div className="text-[13px] text-white/75">{m.label}</div>
              <div className={clsx("tabular text-[22px] leading-tight font-bold tracking-tight whitespace-nowrap xl:text-[28px]", m.cls)}>
                <Money value={m.value} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/16" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${total > 0 ? (spent / total) * 100 : 0}%` }} />
        </div>

        {count > 0 ? (
          <ul className={clsx("bill-line no-scrollbar", count > 2 && "is-many")}>
            {plans.map(({ plan, dueOn, place, paid }, i) => (
              <Bill
                key={plan.id}
                index={i}
                paid={paid}
                category={plan.category}
                title={plan.category}
                sub={[place, plan.note].filter(Boolean).join(" · ")}
                amount={Number(plan.amount)}
                tag={dueTag(dueOn, ctx.today)}
              >
                <PayPlanButton ctx={ctx} plan={plan} period={month} dueOn={dueOn} triggerClassName={PAY_BUTTON} />
              </Bill>
            ))}
            {wages.map(({ e, p }, i) => (
              <Bill
                key={e.id}
                index={plans.length + i}
                paid={p.paid}
                category="ค่าจ้าง"
                title={`ค่าจ้าง ${e.firstName || "พนักงาน"}`}
                sub={
                  <>
                    {[showBranch && branchName(e), e.position].filter(Boolean).join(" · ")}
                    {!branchName(e) && branches.length > 0 && <span className="block text-warn">ยังไม่ระบุสาขา</span>}
                  </>
                }
                amount={p.net}
                tag={{ text: p.advances > 0 ? `เต็ม ${money(p.cost)} หักเบิก ${money(p.advances)}` : p.otHours > 0 ? `รวม OT ${p.otHours} ชม.` : thMonthLong(month) }}
              >
                <button type="button" onClick={() => setPaid(e, true)} disabled={busy === e.id || p.paid} className={PAY_BUTTON}>
                  จ่าย
                </button>
              </Bill>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-2xl bg-white/8 px-4 py-5 text-center">
            <p className="text-lg font-bold">ไม่มีบิลค้างจ่าย</p>
            {!hasPlans && <p className="mt-0.5 text-[13px] text-white/75">ตั้งรายจ่ายประจำไว้ แล้วบิลจะขึ้นตรงนี้ทุกเดือน</p>}
          </div>
        )}
      </section>

      {team.n > 0 && (
        <details className="card expense-more group overflow-hidden">
          <MoreSummary title="ค่าจ้างพนักงาน" sub={team.paidN === team.n ? `จ่ายครบแล้ว ${team.n} คน` : `จ่ายแล้ว ${team.paidN} จาก ${team.n} คน`} />
          <ul className="divide-y divide-line border-t border-line">
            {team.rows.map(({ e, p }) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand font-bold text-ink">
                  {e.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photo} alt="" className="size-full object-cover" />
                  ) : (
                    e.firstName.charAt(0) || "?"
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{fullName(e) || "ยังไม่ใส่ชื่อ"}</span>
                  <span className="tabular block text-xs text-muted">{baht(p.net)}</span>
                </span>
                {p.paid ? (
                  <button type="button" onClick={() => setPaid(e, false)} disabled={busy === e.id} title="กดเพื่อยกเลิกการจ่าย" className="min-h-10 shrink-0">
                    <Badge tone="ok" className="py-1">
                      <Check className="size-3.5" strokeWidth={3} /> จ่ายแล้ว
                    </Badge>
                  </button>
                ) : (
                  <button type="button" onClick={() => setPaid(e, true)} disabled={busy === e.id} className="btn btn-brand btn-sm min-h-10 shrink-0">
                    จ่าย
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Link href="/staff" className="flex min-h-12 items-center justify-between gap-3 border-t border-line px-4 text-sm font-semibold sm:px-5">
            บันทึก OT และเบิกเงินที่หน้าพนักงาน <ChevronRight className="size-4 shrink-0 text-muted" />
          </Link>
        </details>
      )}
    </>
  );
}

type Tag = { text: string; late?: boolean };

function dueTag(dueOn: string, today: string): Tag {
  const late = daysBetween(dueOn, today);
  return late > 0 ? { text: `เลยกำหนด ${late} วัน`, late: true } : { text: late === 0 ? "ครบกำหนดวันนี้" : `จ่ายวันที่ ${thDate(dueOn)}` };
}

function Bill({
  index,
  paid,
  category,
  title,
  sub,
  amount,
  tag,
  children,
}: {
  index: number;
  paid: boolean;
  category: string;
  title: string;
  sub: ReactNode;
  amount: number;
  tag: Tag;
  children: ReactNode;
}) {
  return (
    <li className={clsx("bill", paid && "is-paid")} style={{ "--k": index % 4 } as CSSProperties} inert={paid}>
      <span className="bill-clip" aria-hidden />
      <div className="bill-paper">
        <CategoryIcon category={category} />
        <h2 className="mt-2 line-clamp-2 text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{title}</h2>
        <p className="line-clamp-2 text-[12.5px] text-muted">{sub}</p>
        {/* บิลแคบ: ยอดยาวใช้ตัวเล็กลง ไม่ให้ตัดกลางตัวเลข */}
        <p className={clsx("tabular mt-2 leading-tight font-bold tracking-tight whitespace-nowrap xl:text-[22px]", amount >= 1e6 ? "text-base" : amount >= 1e5 ? "text-lg" : "text-[22px]")}>
          <Money value={baht(amount)} />
        </p>
        <p className={clsx("mb-2.5 text-[13px]", tag.late ? "font-semibold text-bad" : "text-muted")}>{tag.text}</p>
        {children}
      </div>
      {paid && <span className="bill-stamp">จ่ายแล้ว</span>}
    </li>
  );
}

/** หัวของแถวที่ย่อไว้ แตะเพื่อกางดู */
export function MoreSummary({ title, sub }: { title: string; sub: string }) {
  return (
    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 sm:px-5 [&::-webkit-details-marker]:hidden">
      <span>
        <span className="block font-bold">{title}</span>
        <span className="tabular block text-[13px] text-muted">{sub}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted transition group-open:rotate-90" />
    </summary>
  );
}
