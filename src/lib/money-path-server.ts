import "server-only";
import { cache } from "react";
import { extrasFor, extrasTotal } from "./bill-extras";
import { fetchAll, getSettings } from "./data";
import { dueAmount, type DueExtra } from "./due-bill";
import { duePlans } from "./expenses";
import { getExpensePlans, getMonthExpenses, getMonthIncome, getPaidForPeriod } from "./expenses-server";
import { addDays, money, todayTH } from "./format";
import { getNavContext } from "./nav-context";
import { createClient } from "./supabase/server";
import { defaultTax, type TaxChoice } from "./tax";
import type { BillingDue, InvoiceView } from "./types";

const inBranch = <T extends { branch_id: string }>(rows: T[], branch: string | null) => (branch ? rows.filter((r) => r.branch_id === branch) : rows);
const chunks = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / 150) }, (_, k) => xs.slice(k * 150, k * 150 + 150));

/** บิลที่ออกแล้วแต่ยังรับเงินไม่ครบ · เลยกำหนดนานสุดก่อน */
export const getUnpaid = cache(async (branch: string | null) => {
  const supabase = await createClient();
  const rows = await fetchAll<InvoiceView>((a, b) =>
    supabase.from("v_invoices").select("*").in("status", ["unpaid", "partial"]).order("due_date").order("id").range(a, b),
  );
  return inBranch(rows, branch);
});

/** สัญญาที่ถึงเวลาออกบิล พร้อมยอดที่บิลจะได้จริง (ค่าเช่า + ค่าน้ำไฟ/ค่าปรับ + ภาษี) */
export const getDueBills = cache(async (branch: string | null) => {
  const supabase = await createClient();
  const [all, settings] = await Promise.all([
    fetchAll<BillingDue>((a, b) => supabase.from("v_billing_due").select("*").eq("is_due", true).order("period_start").order("contract_id").range(a, b)),
    getSettings(),
  ]);
  const rows = inBranch(all, branch);
  const extras: Record<string, DueExtra> = {};
  const taxes: Record<string, TaxChoice> = {};
  if (rows.length === 0) return { rows, extras, taxes, sum: 0 };

  const [ex, taxRows] = await Promise.all([
    // ค่าน้ำไฟจากมิเตอร์ + ค่าปรับจ่ายช้า (ต้องรัน 0028 · ยังไม่รัน = ไม่มี unit_id)
    rows.every((d) => d.unit_id)
      ? extrasFor(
          supabase,
          rows.map((d) => ({ contract_id: d.contract_id, unit_id: d.unit_id!, branch_id: d.branch_id, start_date: d.start_date })),
          todayTH(),
        )
      : null,
    // ภาษีที่บิลรอบนี้จะได้ = ตามบิลล่าสุด (ไม่ยกเลิก) ของสัญญานั้น เหมือน create_invoice · ดูย้อนหลัง 400 วันพอ (รอบยาวสุด 1 ปี)
    Promise.all(
      chunks(rows.map((d) => d.contract_id)).map((ids) =>
        fetchAll<{ contract_id: string; vat_rate: number; vat_inclusive: boolean; wht_rate: number | null }>((a, b) =>
          supabase
            .from("invoices")
            .select("contract_id, vat_rate, vat_inclusive, wht_rate")
            .in("contract_id", ids)
            .neq("status", "void")
            .gte("issue_date", addDays(todayTH(), -400))
            .order("created_at", { ascending: false })
            .range(a, b),
        ),
      ),
    ),
  ]);
  for (const [id, e] of ex ?? []) {
    const amount = extrasTotal(e);
    if (!amount) continue;
    const util = e.utilities.reduce((a, u) => a + (u.item ? u.amount : 0), 0);
    const late = e.late.reduce((a, f) => a + f.amount, 0);
    extras[id] = { amount, text: [util && `ค่าน้ำไฟ ${money(util)}`, late && `ค่าปรับจ่ายช้า ${money(late)}`].filter(Boolean).join(" · ") };
  }
  // แต่ละสัญญาอยู่ชุดเดียว (แบ่งชุดตามสัญญา) แถวแรกของสัญญา = บิลล่าสุด
  for (const r of taxRows.flat()) taxes[r.contract_id] ??= { vat: Number(r.vat_rate) > 0, inclusive: r.vat_inclusive, wht: Number(r.wht_rate) > 0 };
  // สัญญาที่ยังไม่มีบิล: ภาษีตามหน้าตั้งค่า (ตรงกับ createInvoicesBulk)
  for (const d of rows) taxes[d.contract_id] ??= defaultTax(settings);
  return { rows, extras, taxes, sum: rows.reduce((a, r) => a + dueAmount(r, extras[r.contract_id], taxes[r.contract_id]), 0) };
});

/** รายจ่ายของเดือน: ยอดที่จ่ายแล้ว + จำนวนรายจ่ายประจำที่ถึงกำหนดแต่ยังไม่จ่าย (นับแบบเดียวกับกระดิ่ง) */
async function getMonthOut(month: string, branch: string | null) {
  const [spent, plans, paid] = await Promise.all([getMonthExpenses(month, branch), getExpensePlans(branch), getPaidForPeriod(month)]);
  const today = todayTH();
  return { n: duePlans(plans.rows, paid, month).filter((d) => d.dueOn <= today).length, sum: spent.rows.reduce((a, e) => a + Number(e.amount), 0) };
}

/** ตัวเลขบนเส้นทางเงิน 4 จุด · due = null เมื่อไม่มีเช่ารายเดือนและไม่มีบิลค้าง · got, out = null สำหรับพนักงาน */
export async function getMoneyPath({ branch, owner, month }: { branch: string | null; owner: boolean; month: string }) {
  const [nav, due, unpaid, income, out] = await Promise.all([getNavContext(), getDueBills(branch), getUnpaid(branch), owner ? getMonthIncome(month) : null, owner ? getMonthOut(month, branch) : null]);
  const bills = (nav.flows?.month ?? true) || !owner || due.rows.length > 0 || unpaid.length > 0;
  return {
    due: bills ? { n: due.rows.length, sum: due.sum } : null,
    owe: { n: unpaid.length, sum: unpaid.reduce((a, i) => a + Number(i.outstanding), 0) },
    got: income && income.filter((r) => !branch || r.branch_id === branch).reduce((a, r) => a + r.amount, 0),
    out,
    month: month === todayTH().slice(0, 7) ? null : month,
  };
}
