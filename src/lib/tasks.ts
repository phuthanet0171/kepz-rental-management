import "server-only";
import { cache } from "react";
import { isOwner } from "./auth";
import { getBranchScope } from "./branch-scope";
import { isoToLocal, type BookingView } from "./bookings";
import { fetchAll, getBranches } from "./data";
import { duePlans } from "./expenses";
import { getExpensePlans, getPaidForPeriod } from "./expenses-server";
import { baht, daysBetween, money, thDate, todayTH } from "./format";
import { createClient } from "./supabase/server";
import type { BillingDue, ContractView, InvoiceView } from "./types";
import { getPendingNotices } from "./payment-notices";

/** งานที่ต้องจัดการ (ใช้ในกระดิ่งแจ้งเตือน) เรียงตามความเร่ง */
export type TaskTone = "bad" | "warn" | "brand";
export type TaskItem = {
  key: string;
  href: string;
  code: string;
  title: string;
  sub: string;
  amount?: string;
  pill: string;
  tone: TaskTone;
  /** ปุ่มโทรหาผู้เช่า */
  phone?: string;
  /** ปุ่มรับเงิน (เปิดกล่องรับชำระของบิลนั้นทันที) */
  payHref?: string;
};
export type TaskGroup = {
  key: "notices" | "overdue" | "bookings" | "due" | "expenses" | "expiring";
  title: string;
  href: string;
  tone: TaskTone;
  count: number;
  items: TaskItem[];
};

/** รอบบิลแบบสั้น: 1 ธ.ค. – 31 ธ.ค. 2569 (ปีเดียวกันแสดงปีครั้งเดียว) */
function periodText(start: string, end: string) {
  const a = thDate(start);
  return `${start.slice(0, 4) === end.slice(0, 4) ? a.replace(/\s\d{4}$/, "") : a} – ${thDate(end)}`;
}

/** การจองที่ต้องทำวันนี้: คืนช้า (เร่งสุด) · ต้องส่งของ · ต้องรับคืน · ยังไม่ได้รัน 0020 = ไม่มี */
async function bookingTasks(today: string, branch: string | null): Promise<TaskItem[]> {
  const supabase = await createClient();
  const open = (
    await fetchAll<BookingView>((a, b) =>
      supabase.from("v_bookings").select("*").in("status", ["reserved", "out"]).order("start_at").order("id").range(a, b),
    ).catch(() => [] as BookingView[])
  ).filter((b) => !branch || b.branch_id === branch);
  const dateOf = (iso: string) => isoToLocal(iso).slice(0, 10);
  const item = (b: BookingView, pill: string, tone: TaskTone): TaskItem => ({
    key: b.id,
    href: `/bookings/${b.id}`,
    code: b.unit_code,
    title: b.tenant_name,
    sub: `${b.branch_name} · ${b.booking_no}`,
    amount: Number(b.due_amount) > 0 ? `ค้างรับ ${baht(b.due_amount)}` : undefined,
    pill,
    tone,
    phone: b.tenant_phone || undefined,
  });
  const late = open
    .filter((b) => b.is_overdue)
    .map((b) => item(b, `คืนช้า ${Math.max(1, daysBetween(dateOf(b.end_at), today))} วัน`, "bad"));
  const handOut = open.filter((b) => b.status === "reserved" && dateOf(b.start_at) <= today).map((b) => item(b, "ส่งของวันนี้", "warn"));
  const takeBack = open
    .filter((b) => b.status === "out" && !b.is_overdue && dateOf(b.end_at) <= today)
    .map((b) => item(b, "รับคืนวันนี้", "warn"));
  return [...late, ...handOut, ...takeBack];
}

/** รายจ่ายประจำเดือนนี้ที่ถึงกำหนดแล้วแต่ยังไม่ได้จ่าย (เฉพาะเจ้าของ · ยังไม่ได้รัน 0027 = ไม่มี) */
async function expenseTasks(today: string, branch: string | null): Promise<TaskItem[]> {
  const ym = today.slice(0, 7);
  const [plans, paid, branches] = await Promise.all([getExpensePlans(), getPaidForPeriod(ym), getBranches()]);
  if (plans.missing) return [];
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  return duePlans(plans.rows, paid, ym)
    .filter((d) => d.dueOn <= today && (!branch || d.plan.branch_id === branch))
    .map(({ plan, dueOn }) => {
      const late = daysBetween(dueOn, today);
      return {
        key: plan.id,
        href: `/expenses?month=${ym}`,
        code: plan.category.slice(0, 8),
        title: plan.note || plan.category,
        sub: `${branchName.get(plan.branch_id) ?? ""} · ครบกำหนด ${thDate(dueOn)}`,
        amount: money(plan.amount),
        pill: late > 0 ? `เลย ${late} วัน` : "วันนี้",
        tone: late > 0 ? "bad" : "warn",
      };
    });
}

/**
 * cache: กระดิ่งในโครงหน้ากับ "งานวันนี้" บนภาพรวมใช้ชุดเดียวกันในคำขอเดียว (ตัวเลขตรงกัน ไม่โหลดซ้ำ)
 * เลือกสาขาไว้ด้านบน = งานของสาขานั้นเท่านั้น
 */
export const getOpenTasks = cache(async (limit = 6): Promise<TaskGroup[]> => {
  const supabase = await createClient();
  const today = todayTH();
  const [owner, { id: branch }] = await Promise.all([isOwner(), getBranchScope()]);
  const mine = <T extends { branch_id: string }>(rows: T[]) => (branch ? rows.filter((r) => r.branch_id === branch) : rows);
  const [allUnpaid, allDue, allExpiring, bookings, expenses, notices] = await Promise.all([
    fetchAll<InvoiceView>((a, b) =>
      supabase.from("v_invoices").select("*").in("status", ["unpaid", "partial"]).eq("is_overdue", true).order("due_date").order("id").range(a, b),
    ),
    fetchAll<BillingDue>((a, b) =>
      supabase.from("v_billing_due").select("*").eq("is_due", true).order("period_start").order("contract_id").range(a, b),
    ),
    fetchAll<ContractView>((a, b) =>
      supabase.from("v_contracts").select("*").eq("status", "active").eq("is_expiring", true).order("end_date").range(a, b),
    ),
    bookingTasks(today, branch),
    owner ? expenseTasks(today, branch).catch(() => [] as TaskItem[]) : Promise.resolve([] as TaskItem[]),
    getPendingNotices(branch),
  ]);
  const [unpaid, due, expiring] = [mine(allUnpaid), mine(allDue), mine(allExpiring)];
  const overdue = unpaid.sort((a, b) => b.days_overdue - a.days_overdue);

  return [
    // ผู้เช่าแจ้งโอนจากลิงก์บิล: เงินเข้าแล้ว รอแค่ตรวจ (เร็วสุด ได้เงินทันที)
    {
      key: "notices",
      title: "สลิปรอตรวจ",
      href: notices.length ? `/invoices/${notices[0].invoice_id}` : "/invoices",
      tone: "brand",
      count: notices.length,
      items: notices.slice(0, limit).map((n) => ({
        key: n.id,
        href: `/invoices/${n.invoice_id}`,
        code: n.inv.unit_code,
        title: n.inv.tenant_name,
        sub: `${n.inv.branch_name} · ${n.inv.invoice_no}`,
        amount: money(n.amount),
        pill: "ตรวจสลิป",
        tone: "brand",
      })),
    },
    {
      key: "overdue",
      title: "ค้างชำระเกินกำหนด",
      href: "/invoices?tab=unpaid",
      tone: "bad",
      count: overdue.length,
      items: overdue.slice(0, limit).map((i) => ({
        key: i.id,
        href: `/invoices/${i.id}`,
        code: i.unit_code,
        title: i.tenant_name,
        sub: `${i.branch_name} · ${i.invoice_no}`,
        amount: money(i.outstanding),
        pill: `เกิน ${i.days_overdue} วัน`,
        tone: "bad",
        phone: i.tenant_phone || undefined,
        payHref: `/invoices/${i.id}?pay=1`,
      })),
    },
    {
      key: "bookings",
      title: "เช่าของรายวัน: คืนช้า / ส่งของ / รับคืน",
      href: "/bookings",
      tone: bookings.some((b) => b.tone === "bad") ? "bad" : "warn",
      count: bookings.length,
      items: bookings.slice(0, limit),
    },
    {
      key: "due",
      title: "ถึงวันวางบิล",
      href: "/invoices?tab=due",
      tone: "brand",
      count: due.length,
      items: due.slice(0, limit).map((d) => ({
        key: d.contract_id,
        href: `/invoices/new?contract=${d.contract_id}`,
        code: d.unit_code,
        title: d.tenant_name,
        sub: `${d.branch_name} · รอบ ${periodText(d.period_start, d.period_end)}`,
        amount: money(Number(d.monthly_rent) * d.months),
        pill: "ออกบิล",
        tone: "brand",
      })),
    },
    {
      key: "expenses",
      title: "รายจ่ายถึงกำหนด",
      href: "/expenses",
      tone: expenses.some((e) => e.tone === "bad") ? "bad" : "warn",
      count: expenses.length,
      items: expenses.slice(0, limit),
    },
    {
      key: "expiring",
      title: "สัญญาใกล้หมด",
      href: "/contracts?tab=expiring",
      tone: "warn",
      count: expiring.length,
      items: expiring.slice(0, limit).map((c) => {
        const d = daysBetween(today, c.end_date);
        return {
          key: c.id,
          href: `/contracts/${c.id}`,
          code: c.unit_code,
          title: c.tenant_name,
          sub: `${c.branch_name} · สิ้นสุด ${thDate(c.end_date)}`,
          pill: d >= 0 ? `อีก ${d} วัน` : `หมดแล้ว ${-d} วัน`,
          tone: d < 0 ? "bad" : "warn",
          phone: c.tenant_phone || undefined,
        };
      }),
    },
  ];
});
