import "server-only";
import { fetchAll } from "./data";
import { daysBetween, money, thDate, todayTH } from "./format";
import { createClient } from "./supabase/server";
import type { BillingDue, ContractView, InvoiceView } from "./types";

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
};
export type TaskGroup = { key: "overdue" | "due" | "expiring"; title: string; href: string; tone: TaskTone; count: number; items: TaskItem[] };

/** รอบบิลแบบสั้น: 1 ธ.ค. – 31 ธ.ค. 2569 (ปีเดียวกันแสดงปีครั้งเดียว) */
function periodText(start: string, end: string) {
  const a = thDate(start);
  return `${start.slice(0, 4) === end.slice(0, 4) ? a.replace(/\s\d{4}$/, "") : a} – ${thDate(end)}`;
}

export async function getOpenTasks(limit = 6): Promise<TaskGroup[]> {
  const supabase = await createClient();
  const today = todayTH();
  const [unpaid, due, expiring] = await Promise.all([
    fetchAll<InvoiceView>((a, b) =>
      supabase.from("v_invoices").select("*").in("status", ["unpaid", "partial"]).eq("is_overdue", true).order("due_date").order("id").range(a, b),
    ),
    fetchAll<BillingDue>((a, b) =>
      supabase.from("v_billing_due").select("*").eq("is_due", true).order("period_start").order("contract_id").range(a, b),
    ),
    fetchAll<ContractView>((a, b) =>
      supabase.from("v_contracts").select("*").eq("status", "active").eq("is_expiring", true).order("end_date").range(a, b),
    ),
  ]);
  const overdue = unpaid.sort((a, b) => b.days_overdue - a.days_overdue);

  return [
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
      })),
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
        };
      }),
    },
  ];
}
