/**
 * รายจ่าย (เงินออก): ชนิดข้อมูล ค่าคงที่ และการคำนวณที่ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
 * ข้อมูลรายจ่ายเป็นของแต่ละกิจการ (แยกด้วยกฎในฐานข้อมูล 0027) ที่นี่ไม่มีข้อมูลของใครเลย
 */

export type ExpenseMethod = "cash" | "transfer" | "credit_card" | "other";

export interface Expense {
  id: string;
  branch_id: string;
  /** null = ค่าใช้จ่ายรวมของสาขา */
  unit_id: string | null;
  category: string;
  amount: number;
  paid_on: string;
  method: ExpenseMethod;
  note: string | null;
  plan_id: string | null;
  /** เดือนของรายจ่ายประจำ (YYYY-MM-01) */
  period: string | null;
  created_at: string;
}

export interface ExpensePlan {
  id: string;
  branch_id: string;
  unit_id: string | null;
  category: string;
  amount: number;
  day_of_month: number;
  /** YYYY-MM-01 */
  start_month: string;
  end_month: string | null;
  is_active: boolean;
  note: string | null;
}

/** ห้อง/ของที่เลือกในฟอร์มรายจ่าย */
export type ExpenseUnit = { id: string; code: string; branch_id: string; unit_type_name: string };

export const EXPENSE_METHOD_LABEL: Record<ExpenseMethod, string> = {
  cash: "เงินสด",
  transfer: "โอน",
  credit_card: "บัตรเครดิต",
  other: "อื่นๆ",
};

export const EXPENSE_METHODS = Object.keys(EXPENSE_METHOD_LABEL) as ExpenseMethod[];

/** หมวดแนะนำ (กิจการพิมพ์หมวดของตัวเองเพิ่มได้ หมวดที่เคยใช้จะขึ้นให้เลือกครั้งต่อไป) */
export const SUGGESTED_CATEGORIES = [
  "ค่าเช่า",
  "ค่าดูแล",
  "ค่าไฟ",
  "ค่าน้ำ",
  "ค่าซ่อม",
  "ค่าทำความสะอาด",
  "ค่าจ้าง",
  "ค่าอินเทอร์เน็ต",
  "ภาษี/ค่าธรรมเนียม",
];

export const CATEGORY_HINT: Record<string, string> = {
  ค่าเช่า: "ค่าเช่าที่/อาคารที่จ่ายให้เจ้าของ",
  ค่าดูแล: "ค่าส่วนกลาง ค่าดูแลรักษา",
};

/** หมวดที่ให้เลือก: หมวดแนะนำก่อน ตามด้วยหมวดที่กิจการนี้เคยใช้ */
export function categoryChoices(used: Iterable<string>) {
  const out = [...SUGGESTED_CATEGORIES];
  for (const c of used) if (c && !out.includes(c)) out.push(c);
  return out;
}

/** "2026-12" → { from: "2026-12-01", to: "2027-01-01" } (to ไม่รวม) */
export function monthRange(ym: string) {
  return { from: `${ym}-01`, to: `${shiftMonth(ym, 1)}-01` };
}

/** เลื่อนเดือน "2026-12" + 1 → "2027-01" */
export function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export function isMonth(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

/** วันที่ต้องจ่ายของรายจ่ายประจำในเดือนนั้น (เดือนที่สั้นกว่า = วันสุดท้ายของเดือน) */
export function planDueOn(plan: Pick<ExpensePlan, "day_of_month">, ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(plan.day_of_month, last)).padStart(2, "0")}`;
}

/** รายจ่ายประจำนี้ต้องจ่ายในเดือนนั้นไหม */
export function planRunsIn(plan: Pick<ExpensePlan, "is_active" | "start_month" | "end_month">, ym: string) {
  const first = `${ym}-01`;
  return plan.is_active && plan.start_month <= first && (!plan.end_month || plan.end_month >= first);
}

/** รายจ่ายประจำที่ยังไม่ได้จ่ายของเดือนนั้น (paid = รายจ่ายที่มี period ตรงเดือนนั้น) */
export function duePlans(plans: ExpensePlan[], paid: Pick<Expense, "plan_id" | "period">[], ym: string) {
  const done = new Set(paid.filter((e) => e.period === `${ym}-01`).map((e) => e.plan_id));
  return plans
    .filter((p) => planRunsIn(p, ym) && !done.has(p.id))
    .map((p) => ({ plan: p, dueOn: planDueOn(p, ym) }))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** รวมยอดตามหมวด มากไปน้อย */
export function byCategory(rows: Pick<Expense, "category" | "amount">[]) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.category, (m.get(r.category) ?? 0) + Number(r.amount));
  return [...m.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}
