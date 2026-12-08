import "server-only";
import { fetchAll, getBranches } from "./data";
import { categoryChoices, monthRange, type Expense, type ExpensePlan, type ExpenseUnit } from "./expenses";
import { depositShares, getPaymentsInRange } from "./reports";
import { createClient } from "./supabase/server";

type PgErr = { code?: string; message?: string } | null;

/** ตารางรายจ่ายยังไม่มี (ยังไม่ได้รัน 0027) */
export function expensesMissing(err: PgErr) {
  return Boolean(err && (err.code === "42P01" || err.code === "PGRST205" || (/expense/.test(err.message ?? "") && /does not exist|schema cache/.test(err.message ?? ""))));
}

export const EXPENSES_MISSING_MSG = "ยังบันทึกรายจ่ายไม่ได้ กรุณารันไฟล์ 0027_expenses.sql ใน Supabase > SQL Editor ก่อน";

/** โหลดทั้งหมดแบบแบ่งหน้า แต่คืน error แทนการโยน (ตารางยังไม่มี = missing) */
async function loadAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: PgErr }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) return { rows: out, error };
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) return { rows: out, error: null };
  }
}

/** รายจ่ายที่จ่ายในช่วงวันที่ (สาขาเดียว หรือทุกสาขา) */
export async function getExpenses({ from, to, branchId, unitId }: { from: string; to: string; branchId?: string | null; unitId?: string | null }) {
  const supabase = await createClient();
  const res = await loadAll<Expense>((a, b) => {
    let q = supabase.from("expenses").select("*").gte("paid_on", from).lt("paid_on", to);
    if (branchId) q = q.eq("branch_id", branchId);
    if (unitId) q = q.eq("unit_id", unitId);
    return q.order("paid_on", { ascending: false }).order("created_at", { ascending: false }).range(a, b);
  });
  return { rows: res.rows, missing: expensesMissing(res.error), error: res.error };
}

/** รายจ่ายประจำของเดือนหนึ่งที่จ่ายแล้ว (ไม่ว่าจะจ่ายวันไหน) */
export async function getPaidForPeriod(ym: string) {
  const supabase = await createClient();
  const res = await loadAll<Pick<Expense, "plan_id" | "period">>((a, b) =>
    supabase.from("expenses").select("plan_id, period").eq("period", `${ym}-01`).order("id").range(a, b),
  );
  return res.rows;
}

export async function getExpensePlans(branchId?: string | null) {
  const supabase = await createClient();
  const res = await loadAll<ExpensePlan>((a, b) => {
    let q = supabase.from("expense_plans").select("*");
    if (branchId) q = q.eq("branch_id", branchId);
    return q.order("day_of_month").order("created_at").range(a, b);
  });
  return { rows: res.rows, missing: expensesMissing(res.error) };
}

/** หมวดที่กิจการนี้เคยใช้ (ล่าสุดก่อน) */
export async function getUsedCategories() {
  const supabase = await createClient();
  const [{ data: ex }, { data: pl }] = await Promise.all([
    supabase.from("expenses").select("category").order("created_at", { ascending: false }).limit(300),
    supabase.from("expense_plans").select("category").limit(300),
  ]);
  return [...new Set([...(ex ?? []), ...(pl ?? [])].map((r) => (r as { category: string }).category))];
}

/**
 * รายรับต่อสาขาในช่วงวันที่ (คีย์ = branch_id)
 * - บิลรายเดือน: เงินที่รับตามใบเสร็จ (วันที่รับเงิน) ไม่รวมเงินประกัน (ต้องคืนผู้เช่า)
 * - การจองรายวัน/ชั่วโมง: นับตามวันเริ่มเช่า · ยังไม่คืนของ = รับแล้วหักมัดจำ · คืนแล้ว/ยกเลิก = รับทั้งหมดหักที่คืนลูกค้า
 */
export async function getIncomeByBranch(from: string, to: string) {
  const supabase = await createClient();
  const startTs = new Date(`${from}T00:00:00+07:00`).toISOString();
  const endTs = new Date(`${to}T00:00:00+07:00`).toISOString();
  const [payments, bookings] = await Promise.all([
    getPaymentsInRange(from, to),
    loadAll<{ branch_id: string; status: string; received_amount: number; extra_received: number; refund_amount: number; deposit_amount: number }>(
      (a, b) =>
        supabase
          .from("v_bookings")
          .select("branch_id, status, received_amount, extra_received, refund_amount, deposit_amount")
          .gte("start_at", startTs)
          .lt("start_at", endTs)
          .order("id")
          .range(a, b),
    ),
  ]);
  const active = payments.filter((p) => !p.is_void);
  const dep = await depositShares(active);
  const out = new Map<string, number>();
  const add = (id: string, n: number) => out.set(id, (out.get(id) ?? 0) + n);
  for (const p of active) add(p.invoices.contracts.units.branch_id, Number(p.amount) - (dep.get(p.id) ?? 0));
  // ยังไม่ได้รัน 0020 (ไม่มีการจอง) = นับเฉพาะบิล
  if (!bookings.error) {
    for (const k of bookings.rows) {
      const received = Number(k.received_amount) + Number(k.extra_received ?? 0) - Number(k.refund_amount ?? 0);
      const held = k.status === "reserved" || k.status === "out" ? Number(k.deposit_amount) : 0;
      add(k.branch_id, Math.max(0, received - held));
    }
  }
  return out;
}

/** สรุปเดือนของสาขาเดียว (หรือทุกสาขาเมื่อไม่ระบุ): รายรับ รายจ่าย คงเหลือ */
export async function getMonthSummary(ym: string, branchId?: string | null) {
  const { from, to } = monthRange(ym);
  const [income, expenses] = await Promise.all([getIncomeByBranch(from, to), getExpenses({ from, to, branchId })]);
  const inc = branchId ? (income.get(branchId) ?? 0) : [...income.values()].reduce((a, n) => a + n, 0);
  const out = expenses.rows.reduce((a, e) => a + Number(e.amount), 0);
  return { income: inc, expense: out, net: inc - out, expenses: expenses.rows, missing: expensesMissing(expenses.error) };
}


/** ข้อมูลสำหรับฟอร์มรายจ่าย: สาขาที่เปิดอยู่ ห้อง/ของทุกชิ้น หมวดที่ให้เลือก */
export async function getExpenseFormData() {
  const supabase = await createClient();
  const [branches, units, used] = await Promise.all([
    getBranches(),
    fetchAll<ExpenseUnit & { status: string }>((a, b) =>
      supabase.from("v_units").select("id, code, branch_id, unit_type_name, type_sort, status").order("type_sort").order("code").range(a, b),
    ),
    getUsedCategories(),
  ]);
  return { branches, units, categories: categoryChoices(used) };
}
