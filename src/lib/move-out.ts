/** คำนวณตอนย้ายออก · ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ */
import { cycleDays } from "./due-date";
import { addDays, daysBetween, thDate } from "./format";
import { roundMoney } from "./money";

const round2 = roundMoney;
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** วันตัดรอบ (ทุกวันที่ anchorDay) ที่ไม่เกินวันที่ date */
function cycleStart(date: string, anchorDay: number) {
  const [y, m, d] = date.split("-").map(Number);
  const at = (yy: number, mm: number) => Math.min(anchorDay, dim(yy, mm));
  if (d >= at(y, m)) return iso(y, m, at(y, m));
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return iso(py, pm, at(py, pm));
}

export type RentDue = { description: string; amount: number; months: number; days: number; from: string; to: string };

/**
 * ค่าเช่าที่ยังไม่ได้ออกบิลตั้งแต่วันที่ from ถึงวันย้ายออก to (นับทั้งสองวัน)
 * เดือนที่อยู่ครบรอบ = ค่าเช่าเต็มเดือน · รอบที่อยู่ไม่ครบ = คิดตามจำนวนวัน (ค่าเช่า ÷ จำนวนวันของรอบนั้น)
 * แบบเดียวกับบิลรอบไม่เต็มเดือน (rentLine)
 */
export function unbilledRent(p: { from: string; to: string; monthlyRent: number; anchorDay: number; unitCode: string }): RentDue | null {
  const rent = Number(p.monthlyRent);
  if (!(rent > 0) || p.to < p.from) return null;
  let amount = 0;
  let months = 0;
  let days = 0;
  let cs = cycleStart(p.from, p.anchorDay);
  for (let guard = 0; cs <= p.to && guard < 240; guard++) {
    const len = cycleDays(cs, p.anchorDay);
    const ce = addDays(cs, len - 1);
    const segStart = p.from > cs ? p.from : cs;
    const segEnd = p.to < ce ? p.to : ce;
    if (segStart <= segEnd) {
      const n = daysBetween(segStart, segEnd) + 1;
      if (n >= len) {
        amount += rent;
        months++;
      } else {
        amount += round2(n * round2(rent / len));
        days += n;
      }
    }
    cs = addDays(ce, 1);
  }
  amount = round2(amount);
  if (!(amount > 0)) return null;
  const parts = [months && `${months} เดือน`, days && `${days} วัน`].filter(Boolean).join(" ");
  return {
    description: `ค่าเช่า ${p.unitCode} ${thDate(p.from)} – ${thDate(p.to)} (${parts})`,
    amount,
    months,
    days,
    from: p.from,
    to: p.to,
  };
}

/**
 * ค่าเช่าที่ออกบิลเลยวันย้ายออกไปแล้ว (วันถัดจากวันย้ายออก ถึงวันสุดท้ายที่ออกบิล) คิดแบบเดียวกับ unbilledRent
 * ใช้คืนให้ผู้เช่า: เดิมระบบขึ้นข้อความให้เจ้าของคิดเองแล้วคืนรวมกับเงินประกันเอง (เปลี่ยน 21 ธ.ค. 2569)
 */
export function rentCredit(p: { movedOut: string; billedUntil: string; monthlyRent: number; anchorDay: number; unitCode: string }): RentDue | null {
  const r = unbilledRent({ from: addDays(p.movedOut, 1), to: p.billedUntil, monthlyRent: p.monthlyRent, anchorDay: p.anchorDay, unitCode: p.unitCode });
  return r ? { ...r, description: `คืน${r.description}` } : null;
}

/**
 * แบ่งค่าเช่าที่คืน: หักในบิลสุดท้ายได้ไม่เกินค่าใช้จ่ายอื่นในบิล (ยอดบิลติดลบไม่ได้)
 * ส่วนที่เกิน (extra) คืนเป็นเงินให้ผู้เช่าพร้อมเงินประกัน
 */
export function splitRentCredit(credit: number, charges: number) {
  if (!(credit > 0)) return { discount: 0, extra: 0 };
  const discount = round2(Math.max(0, Math.min(credit, charges)));
  return { discount, extra: round2(credit - discount) };
}

/** สรุปย้ายออกที่เก็บไว้พิมพ์ภายหลัง (move_outs.summary) */
export type MoveOutSummary = {
  status: "ended" | "cancelled";
  note: string | null;
  /** บิลค้างก่อนย้ายออก */
  unpaid: { invoice_no: string; outstanding: number }[];
  /** รายการในบิลสุดท้าย */
  items: { description: string; amount: number }[];
  meters: { kind: "water" | "electric"; from: number; to: number; usage: number }[];
  use_deposit: boolean;
  refund_method: "cash" | "transfer" | null;
  refund_reference: string | null;
  /** คืนค่าเช่าที่ออกบิลเลยวันย้ายออก: discount = หักในบิลสุดท้าย · extra = คืนเป็นเงิน (รวมภาษีแล้ว) */
  rent_credit?: { description: string; amount: number; discount: number; extra: number };
};
