import "server-only";
import { cache } from "react";
import { fetchAll, getBranches } from "./data";
import { categoryChoices, monthRange, type Expense, type ExpensePlan, type ExpenseUnit } from "./expenses";
import { addMonths, dateOfTH, todayTH } from "./format";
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
export const getPaidForPeriod = cache(async (ym: string) => {
  const supabase = await createClient();
  const res = await loadAll<Pick<Expense, "plan_id" | "period">>((a, b) =>
    supabase.from("expenses").select("plan_id, period").eq("period", `${ym}-01`).order("id").range(a, b),
  );
  return res.rows;
});

export const getExpensePlans = cache(async (branchId?: string | null) => {
  const supabase = await createClient();
  const res = await loadAll<ExpensePlan>((a, b) => {
    let q = supabase.from("expense_plans").select("*");
    if (branchId) q = q.eq("branch_id", branchId);
    return q.order("day_of_month").order("created_at").range(a, b);
  });
  return { rows: res.rows, missing: expensesMissing(res.error) };
});

/** รายจ่ายทั้งเดือน (ใช้ร่วมกันในคำขอเดียว: หน้ารายจ่ายกับเส้นทางเงิน) */
export const getMonthExpenses = cache((ym: string, branchId: string | null) => getExpenses({ ...monthRange(ym), branchId }));

/** รายรับของเดือน ทุกสาขา (สูตรเดียวกับหน้าภาพรวมและรายงาน) */
export const getMonthIncome = cache((ym: string) => getIncomeRows(`${ym}-01`, addMonths(`${ym}-01`, 1)));

/** หมวดที่กิจการนี้เคยใช้ (ล่าสุดก่อน) */
export async function getUsedCategories() {
  const supabase = await createClient();
  const [{ data: ex }, { data: pl }] = await Promise.all([
    supabase.from("expenses").select("category").order("created_at", { ascending: false }).limit(300),
    supabase.from("expense_plans").select("category").limit(300),
  ]);
  return [...new Set([...(ex ?? []), ...(pl ?? [])].map((r) => (r as { category: string }).category))];
}

/** รายรับหนึ่งรายการ (หักเงินประกันแล้ว) · on = วันที่นับเป็นรายรับ (YYYY-MM-DD เวลาไทย) */
/** source: receipt = ใบเสร็จค่าเช่า (หักส่วนเงินประกันแล้ว) · booking = เงินจากการจองสิ่งของ · daily = ค่าเช่ารายวันของสถานที่ */
export type IncomeRow = { branch_id: string; unit_id: string; amount: number; on: string; source: "receipt" | "booking" | "daily" };

/** ยอดเงินจากการจองที่นับเป็นรายได้ ต้องมีคอลัมน์เหล่านี้ */
export type BookingMoney = { status: string; received_amount: number; extra_received?: number | null; refund_amount?: number | null; deposit_amount: number };

/**
 * รายได้จากการจอง 1 รายการ = เงินที่รับ + เก็บเพิ่มตอนคืน − เงินที่คืนลูกค้า
 * การจองที่ยังไม่ปิด หักมัดจำที่ยังถือไว้ (ต้องคืนตอนคืนของ) · นับเข้าเดือนที่เริ่มเช่า
 */
export function bookingIncome(k: BookingMoney) {
  const received = Number(k.received_amount) + Number(k.extra_received ?? 0) - Number(k.refund_amount ?? 0);
  const held = k.status === "reserved" || k.status === "out" ? Number(k.deposit_amount) : 0;
  return Math.max(0, received - held);
}

/**
 * รายรับในช่วงวันที่ ทีละรายการ (ทุกห้อง หรือเฉพาะห้องเดียวเมื่อระบุ unitId)
 * - บิลรายเดือน: เงินที่รับตามใบเสร็จ (วันที่รับเงิน) ไม่รวมเงินประกัน (ต้องคืนผู้เช่า)
 * - การจองรายวัน: นับตามวันเริ่มเช่า · ยังไม่คืนของ = รับแล้วหักมัดจำ · คืนแล้ว/ยกเลิก = รับทั้งหมดหักที่คืนลูกค้า
 * - ค่าเช่ารายวันของสถานที่ (0032): นับตามวันที่เช่า ไม่รวมใบที่ยกเลิก
 */
export async function getIncomeRows(from: string, to: string, unitId?: string | null): Promise<IncomeRow[]> {
  const supabase = await createClient();
  const startTs = new Date(`${from}T00:00:00+07:00`).toISOString();
  const endTs = new Date(`${to}T00:00:00+07:00`).toISOString();
  type Pay = { id: string; invoice_id: string; amount: number; paid_on: string; is_void: boolean; branch_id: string; unit_id: string };
  const paymentsOf = async (): Promise<Pay[]> => {
    if (!unitId) {
      const rows = await getPaymentsInRange(from, to);
      return rows.map((p) => ({ ...p, branch_id: p.invoices.contracts.units.branch_id, unit_id: p.invoices.contracts.unit_id }));
    }
    // ห้องเดียว: ดึงเฉพาะใบเสร็จของสัญญาห้องนั้น
    const rows = await fetchAll<Omit<Pay, "branch_id" | "unit_id"> & { invoices: { contracts: { unit_id: string; units: { branch_id: string } } } }>(
      (a, b) =>
        supabase
          .from("payments")
          .select("id, invoice_id, amount, paid_on, is_void, invoices!inner(contracts!inner(unit_id, units!inner(branch_id)))")
          .eq("invoices.contracts.unit_id", unitId)
          .gte("paid_on", from)
          .lt("paid_on", to)
          .order("id")
          .range(a, b),
    );
    return rows.map((p) => ({ ...p, branch_id: p.invoices.contracts.units.branch_id, unit_id: p.invoices.contracts.unit_id }));
  };
  type Book = { branch_id: string; unit_id: string; start_at: string; status: string; received_amount: number; extra_received: number; refund_amount: number; deposit_amount: number };
  const [payments, bookings, daily] = await Promise.all([
    paymentsOf(),
    loadAll<Book>((a, b) => {
      let q = supabase
        .from("v_bookings")
        .select("branch_id, unit_id, start_at, status, received_amount, extra_received, refund_amount, deposit_amount")
        .gte("start_at", startTs)
        .lt("start_at", endTs);
      if (unitId) q = q.eq("unit_id", unitId);
      return q.order("id").range(a, b);
    }),
    // ยังไม่ได้รัน 0032 = ไม่มีตาราง (ข้าม)
    loadAll<{ branch_id: string | null; unit_id: string; amount: number; fee_date: string }>((a, b) => {
      let q = supabase.from("daily_fees").select("branch_id, unit_id, amount, fee_date").eq("is_void", false).gte("fee_date", from).lt("fee_date", to);
      if (unitId) q = q.eq("unit_id", unitId);
      return q.order("id").range(a, b);
    }),
  ]);
  const active = payments.filter((p) => !p.is_void);
  const dep = await depositShares(active);
  const out: IncomeRow[] = active.map((p) => ({
    branch_id: p.branch_id,
    unit_id: p.unit_id,
    amount: Number(p.amount) - (dep.get(p.id) ?? 0),
    on: p.paid_on,
    source: "receipt" as const,
  }));
  // ยังไม่ได้รัน 0020 (ไม่มีการจอง) = นับเฉพาะบิล
  if (!bookings.error) {
    for (const k of bookings.rows) {
      out.push({ branch_id: k.branch_id, unit_id: k.unit_id, amount: bookingIncome(k), on: dateOfTH(k.start_at), source: "booking" });
    }
  }
  if (!daily.error) {
    for (const d of daily.rows) {
      out.push({ branch_id: d.branch_id ?? "", unit_id: d.unit_id, amount: Number(d.amount), on: d.fee_date, source: "daily" });
    }
  }
  return out;
}

/** รวมยอดตามคีย์ (สาขา หรือห้อง) */
export function sumBy<T>(rows: T[], key: (r: T) => string, amount: (r: T) => number) {
  const out = new Map<string, number>();
  for (const r of rows) out.set(key(r), (out.get(key(r)) ?? 0) + amount(r));
  return out;
}

/** รายรับต่อสาขาในช่วงวันที่ (คีย์ = branch_id) */
export async function getIncomeByBranch(from: string, to: string) {
  return sumBy(await getIncomeRows(from, to), (r) => r.branch_id, (r) => r.amount);
}

/** สรุปเดือนของสาขาเดียว ห้องเดียว (หรือทุกสาขาเมื่อไม่ระบุ): รายรับ รายจ่าย คงเหลือ */
export async function getMonthSummary(ym: string, branchId?: string | null, unitId?: string | null) {
  const { from, to } = monthRange(ym);
  const [income, expenses] = await Promise.all(
    unitId ? [getIncomeRows(from, to, unitId), getExpenses({ from, to, branchId, unitId })] : [getMonthIncome(ym), getMonthExpenses(ym, branchId ?? null)],
  );
  const inc = income.filter((r) => !branchId || r.branch_id === branchId).reduce((a, r) => a + r.amount, 0);
  const out = expenses.rows.reduce((a, e) => a + Number(e.amount), 0);
  return { income: inc, expense: out, net: inc - out, expenses: expenses.rows, missing: expensesMissing(expenses.error) };
}

/** รายรับ-รายจ่ายของห้องเดียว: เดือนนี้ และทั้งปีนี้ (ปีปฏิทิน) พร้อมรายจ่ายล่าสุด */
export async function getUnitMoney(unitId: string) {
  const today = todayTH();
  const ym = today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const [income, expenses] = await Promise.all([getIncomeRows(from, to, unitId), getExpenses({ from, to, unitId })]);
  const inMonth = (d: string) => d.startsWith(ym);
  const sum = <T,>(rows: T[], n: (r: T) => number) => rows.reduce((a, r) => a + n(r), 0);
  const month = {
    income: sum(income.filter((r) => inMonth(r.on)), (r) => r.amount),
    expense: sum(expenses.rows.filter((e) => inMonth(e.paid_on)), (e) => Number(e.amount)),
  };
  const yearSum = { income: sum(income, (r) => r.amount), expense: sum(expenses.rows, (e) => Number(e.amount)) };
  return { ym, year, month, yearSum, recent: expenses.rows.slice(0, 5), count: expenses.rows.length, missing: expensesMissing(expenses.error) };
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
