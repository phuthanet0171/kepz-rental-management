import { spanOf } from "./date-span";
import { addDays, addMonths, daysBetween, thDate } from "./format";
import type { BillingCycle } from "./types";
import { roundMoney } from "./money";

/**
 * วันครบกำหนดชำระค่าเช่า: "ชำระภายในวันที่ N ของเดือน" (ตั้งค่า → สัญญาเช่า หรือเฉพาะสาขา)
 * = วันที่ N แรกที่ไม่ก่อนวันเริ่มรอบบิล เช่น N = 5, รอบเริ่ม 1 ธ.ค. → 5 ธ.ค. · รอบเริ่ม 19 ธ.ค. → 5 ม.ค.
 * และไม่ก่อนวันที่ออกบิล (ออกบิลย้อนหลัง = ครบกำหนดวันที่ออก)
 */
export function rentDueDate(periodStart: string, dueDay: number | null | undefined, issueDate: string): string {
  if (!dueDay || dueDay < 1 || dueDay > 31) return periodStart > issueDate ? periodStart : issueDate;
  const [y, m, d] = periodStart.split("-").map(Number);
  const pick = (yy: number, mm: number) => {
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); // วันสุดท้ายของเดือน mm (1–12)
    return { yy, mm, dd: Math.min(dueDay, last) };
  };
  let c = pick(y, m);
  if (c.dd < d) c = m === 12 ? pick(y + 1, 1) : pick(y, m + 1);
  const iso = `${c.yy}-${String(c.mm).padStart(2, "0")}-${String(c.dd).padStart(2, "0")}`;
  return iso > issueDate ? iso : issueDate;
}

/**
 * กติกาวันครบกำหนดของสัญญา
 * day  = ภายในวันที่ … ของเดือน (ค่าเดิม / ค่าเฉพาะสาขา)
 * days = ภายในกี่วันนับจากวันเริ่มรอบบิล (ตั้งตอนเริ่มใช้งาน "ให้ผู้เช่าจ่ายภายใน … วัน")
 */
export type DueRule = { kind: "day"; day: number } | { kind: "days"; days: number } | null;

/** วันครบกำหนดของบิล: นับจากวันเริ่มรอบ หรือวันออกบิลถ้าออกช้ากว่าวันเริ่มรอบ */
export function dueDateFor(rule: DueRule | undefined, periodStart: string, issueDate: string): string {
  if (rule?.kind === "days") return addDays(periodStart > issueDate ? periodStart : issueDate, rule.days);
  return rentDueDate(periodStart, rule?.kind === "day" ? rule.day : null, issueDate);
}

/**
 * เลขวันที่ที่พิมพ์ในสัญญา "ชำระภายในวันที่ … ของเดือนที่ถึงกำหนด"
 * แบบนับวัน: วันตัดรอบ + จำนวนวัน (เกินสิ้นเดือน = ต้นเดือนถัดไป ปัดให้ไม่เร็วกว่าในบิล)
 */
export function contractDueDay(rule: DueRule | undefined, anchorDay: number, fallback: number): number {
  if (rule?.kind === "day") return rule.day;
  if (rule?.kind === "days") {
    let d = anchorDay + rule.days;
    while (d > 31) d -= 31;
    return Math.max(1, d);
  }
  return fallback;
}

const dayOf = (iso: string) => Number(iso.slice(8, 10));

/** จำนวนวันของรอบเดือนที่วันนี้อยู่ เมื่อตัดรอบทุกวันที่ anchorDay (วันเกินสิ้นเดือน = วันสุดท้ายของเดือน) */
export function cycleDays(date: string, anchorDay: number): number {
  const [y, m, d] = date.split("-").map(Number);
  const dim = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const at = (yy: number, mm: number) => Math.min(anchorDay, dim(yy, mm));
  let ay = y;
  let am = m;
  if (d < at(y, m)) {
    am = m === 1 ? 12 : m - 1;
    ay = m === 1 ? y - 1 : y;
  }
  const ny = am === 12 ? ay + 1 : ay;
  const nm = am === 12 ? 1 : am + 1;
  return Math.round((Date.UTC(ny, nm - 1, at(ny, nm)) - Date.UTC(ay, am - 1, at(ay, am))) / 86_400_000);
}

const round2 = roundMoney;

export type RentPeriod = {
  unit_code: string;
  period_start: string;
  period_end: string;
  months: number;
  is_partial: boolean;
  billing_cycle: BillingCycle;
  monthly_rent: number;
  cycle_day?: number | null;
  start_date?: string | null;
};

export type RentLine = { description: string; quantity: number; unit_price: number; amount: number; perDay: boolean };

/**
 * รายการค่าเช่าของรอบบิล
 * รอบเต็ม = ค่าเช่าต่อเดือน × จำนวนเดือน
 * รายเดือนที่ไม่เต็มรอบ (รอบแรกก่อนวันตัดรอบ / รอบสุดท้ายก่อนหมดสัญญา) = คิดตามจำนวนวัน
 * รายครึ่งปี/รายปีที่ไม่เต็มรอบ = null (ให้ผู้ใช้ตรวจยอดเองทีละใบ)
 */
export function rentLine(p: RentPeriod): RentLine | null {
  const rent = Number(p.monthly_rent);
  const range = `${thDate(p.period_start)} – ${thDate(p.period_end)}`;
  if (!p.is_partial) {
    return {
      description: `ค่าเช่า ${p.unit_code} (${range})`,
      quantity: p.months,
      unit_price: rent,
      amount: round2(rent * p.months),
      perDay: false,
    };
  }
  if (p.billing_cycle !== "monthly") return null;
  const anchor = p.cycle_day ?? dayOf(p.start_date ?? p.period_start);
  const len = cycleDays(p.period_start, anchor);
  const days = daysBetween(p.period_start, p.period_end) + 1;
  if (days >= len) {
    return { description: `ค่าเช่า ${p.unit_code} (${range})`, quantity: 1, unit_price: rent, amount: rent, perDay: false };
  }
  const perDay = round2(rent / len);
  return {
    description: `ค่าเช่า ${p.unit_code} (${range}) คิด ${days} วัน`,
    quantity: days,
    unit_price: perDay,
    amount: round2(days * perDay),
    perDay: true,
  };
}

/**
 * ค่าเช่าของช่วงวันที่ที่ผู้ใช้เลือกเองในบิล: เดือนเต็มคิดเป็นเดือน เศษวันคิดตามจำนวนวันของรอบเดือนนั้น
 * มีทั้งเดือนเต็มและเศษวัน = รวมเป็นรายการเดียว (จำนวน 1) บอกที่มาในรายละเอียด
 */
export function rentForRange(p: { unit_code: string; start: string; end: string; monthly_rent: number }): RentLine | null {
  const s = spanOf(p.start, p.end);
  if (!s) return null;
  const rent = Number(p.monthly_rent);
  const base = `ค่าเช่า ${p.unit_code} (${thDate(p.start)} – ${thDate(p.end)})`;
  if (!s.days) return { description: base, quantity: s.months, unit_price: rent, amount: round2(rent * s.months), perDay: false };
  const from = addMonths(p.start, s.months);
  const perDay = round2(rent / cycleDays(from, dayOf(from)));
  if (!s.months) return { description: `${base} คิด ${s.days} วัน`, quantity: s.days, unit_price: perDay, amount: round2(s.days * perDay), perDay: true };
  const amount = round2(rent * s.months + s.days * perDay);
  return { description: `${base} คิด ${s.months} เดือน ${s.days} วัน`, quantity: 1, unit_price: amount, amount, perDay: false };
}
