/**
 * เช่าระยะสั้น (รายวัน): ชนิดข้อมูล ป้ายสถานะ และการคำนวณเงิน
 * ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์ (ไม่มี import ฝั่งเซิร์ฟเวอร์)
 */
import { roundMoney } from "./money";

/** วิธีคิดราคาของประเภทรายการเช่า: รายเดือน = ทำสัญญา · รายวัน = จอง (ตัดรายชั่วโมงออกแล้วใน 0029) */
export type RatePeriod = "month" | "day";
export type ShortPeriod = Exclude<RatePeriod, "month">;
/**
 * วิธีคิดราคาที่บันทึกในการจอง: การจองใหม่เป็นรายวันเสมอ
 * "hour" = การจองรายชั่วโมงเก่าก่อนตัดออก เก็บไว้เป็นเอกสารการเงิน ใช้แสดงผลเท่านั้น
 */
export type BookingPeriod = ShortPeriod | "hour";
export type BookingStatus = "reserved" | "out" | "returned" | "cancelled";

export interface BookingView {
  id: string;
  booking_no: string;
  unit_id: string;
  tenant_id: string;
  start_at: string;
  end_at: string;
  rate_period: BookingPeriod;
  rate: number;
  rent_amount: number;
  deposit_amount: number;
  late_fee_rate: number;
  received_amount: number;
  status: BookingStatus;
  picked_up_at: string | null;
  out_condition: string | null;
  out_photos: string[];
  returned_at: string | null;
  in_condition: string | null;
  in_photos: string[];
  late_fee: number;
  damage_fee: number;
  refund_amount: number;
  extra_received: number;
  /** ส่วนลด (0045) อ่านแยกด้วย bookingDiscount() */
  discount?: number;
  cancelled_at: string | null;
  cancel_reason: string | null;
  note: string | null;
  created_at: string;
  unit_code: string;
  branch_id: string;
  branch_name: string;
  unit_type_name: string;
  tenant_name: string;
  tenant_phone: string;
  due_amount: number;
  is_overdue: boolean;
  is_late_pickup: boolean;
}

export const RATE_PERIOD_LABEL: Record<RatePeriod, string> = { month: "ต่อเดือน", day: "ต่อวัน" };
/** ป้ายราคาของการจอง (รวมการจองรายชั่วโมงเก่า) */
export const BOOKING_RATE_LABEL: Record<BookingPeriod, string> = { day: "ต่อวัน", hour: "ต่อชั่วโมง" };

/**
 * วิธีคิดราคาจากฐานข้อมูล → ของแอป
 * ไม่มีค่า (ยังไม่ได้รัน 0020) = รายเดือน · "hour" (ยังไม่ได้รัน 0029) = รายวัน เหมือนที่ 0029 แปลงให้
 */
export function toRatePeriod(p: string | null | undefined): RatePeriod {
  return p === "day" || p === "hour" ? "day" : "month";
}

/** ต่อท้ายราคา เช่น ฿800/วัน */
export function periodSuffix(p: string | null | undefined) {
  return toRatePeriod(p) === "day" ? "/วัน" : "/เดือน";
}
export const PERIOD_UNIT: Record<BookingPeriod, string> = { day: "วัน", hour: "ชั่วโมง" };
const PERIOD_MS: Record<BookingPeriod, number> = { day: 86_400_000, hour: 3_600_000 };

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  reserved: "จองไว้",
  out: "กำลังเช่า",
  returned: "คืนแล้ว",
  cancelled: "ยกเลิก",
};

/** ของประเภทนี้ให้เช่าผ่านการจอง (รายวัน) ไม่ใช่สัญญารายเดือน */
export function isShortPeriod(p: string | null | undefined) {
  return toRatePeriod(p) === "day";
}

/** จำนวนวันที่คิดเงิน (เศษปัดขึ้น อย่างน้อย 1) · "hour" ใช้กับการจองรายชั่วโมงเก่าเท่านั้น */
export function billablePeriods(startIso: string, endIso: string, period: BookingPeriod) {
  const ms = Date.parse(endIso) - Date.parse(startIso);
  if (!(ms > 0)) return 0;
  return Math.max(1, Math.ceil(ms / PERIOD_MS[period] - 1e-9));
}

/**
 * คืนช้ากี่วัน (เศษปัดขึ้น)
 * ผ่อนผันให้ 1 ชั่วโมง เพื่อไม่ให้คืนช้าไม่กี่นาทีโดนปรับเต็มวัน (การจองรายชั่วโมงเก่า ผ่อนผัน 15 นาที)
 */
export const LATE_GRACE_MS: Record<BookingPeriod, number> = { day: 3_600_000, hour: 15 * 60_000 };

export function latePeriods(endIso: string, returnedIso: string, period: BookingPeriod) {
  const late = Date.parse(returnedIso) - Date.parse(endIso);
  if (!(late > LATE_GRACE_MS[period])) return 0;
  return Math.ceil(late / PERIOD_MS[period] - 1e-9);
}

/**
 * ของถูกใช้อยู่ถึงเมื่อไหร่ (ms): ของที่ส่งให้ผู้เช่าแล้วและเลยเวลาคืนแต่ยังไม่บันทึกรับคืน
 * ถือว่ายังไม่กลับมา จึงไม่ว่างจนกว่าจะกดรับคืน (Infinity) ไม่ใช่ว่างตั้งแต่เวลาคืนตามนัด
 */
export function busyUntil(b: { status: string; end_at: string }, nowMs = Date.now()) {
  const end = Date.parse(b.end_at);
  return b.status === "out" && end <= nowMs ? Infinity : end;
}

/** ของที่ส่งไปแล้วเลยเวลาคืน แต่ยังไม่ได้รับคืน */
export function isOverdueOut(b: { status: string; end_at: string }, nowMs = Date.now()) {
  return busyUntil(b, nowMs) === Infinity;
}

/** ปัดเป็นสตางค์ให้ตรงกับฐานข้อมูล */
export const round2 = roundMoney;

/**
 * สรุปเงินตอนรับคืน
 * ผู้เช่าจ่ายมาแล้ว received (ค่าเช่า + มัดจำ) · ต้องจ่ายจริง = ค่าเช่า + ค่าปรับ + ค่าเสียหาย
 * เหลือ = คืนผู้เช่า · ขาด = เก็บเพิ่ม
 */
export function settle({ received, rent, lateFee, damageFee }: { received: number; rent: number; lateFee: number; damageFee: number }) {
  const owed = round2(rent + lateFee + damageFee);
  const diff = round2(received - owed);
  return { owed, refund: Math.max(diff, 0), collect: Math.max(-diff, 0) };
}

type MoneyLine = { label: string; value: number; strong?: boolean };
/** ค่าเช่า (rent = หลังหักส่วนลดแล้ว) · มีส่วนลด = แสดงราคาเต็มแล้วหักให้เห็น */
const rentLines = (rent: number, discount: number): MoneyLine[] =>
  discount > 0
    ? [
        { label: "ค่าเช่า", value: round2(rent + discount) },
        { label: "ส่วนลด", value: -discount },
      ]
    : [{ label: "ค่าเช่า", value: rent }];
/**
 * ยอดบนใบเสร็จของการจอง 1 ครั้ง (เปลี่ยนตามขั้น)
 * - จองไว้/กำลังเช่า: ค่าเช่า + มัดจำ = ยอดรวม · รับแล้ว · ค้าง
 * - คืนแล้ว: ค่าเช่า + ค่าปรับ + ค่าเสียหาย = ค่าเช่าสุทธิ · รับไว้ · เก็บเพิ่ม · คืนมัดจำ (มัดจำหักกลบแล้ว จึงไม่อยู่ในยอด)
 * - ยกเลิก: เงินที่ร้านเก็บไว้ = รับไว้ − คืน
 * paid = เงินที่ร้านได้รับสุทธิ (0 = ไม่มีอะไรให้ออกใบเสร็จ)
 */
export function bookingMoney(b: {
  status: BookingStatus;
  rent_amount: number;
  deposit_amount: number;
  received_amount: number;
  late_fee: number;
  damage_fee: number;
  extra_received: number;
  refund_amount: number;
  /** ส่วนลด (0045) หักจาก rent_amount แล้ว */
  discount?: number;
}) {
  const rent = Number(b.rent_amount);
  const discount = Number(b.discount) || 0;
  const deposit = Number(b.deposit_amount);
  const received = Number(b.received_amount);
  const extra = Number(b.extra_received);
  const refund = Number(b.refund_amount);
  if (b.status === "cancelled") {
    const kept = round2(received - refund);
    return {
      rows: [] as MoneyLine[],
      totalLabel: "เงินที่ร้านเก็บไว้",
      total: kept,
      after: [{ label: "รับไว้", value: received }, ...(refund > 0 ? [{ label: "คืนให้ผู้เช่า", value: -refund }] : [])] as MoneyLine[],
      paid: kept,
      due: 0,
      note: "ยกเลิกการจองแล้ว",
    };
  }
  if (b.status === "returned") {
    const late = Number(b.late_fee);
    const damage = Number(b.damage_fee);
    const total = round2(rent + late + damage);
    const paid = round2(received + extra - refund);
    return {
      rows: [
        ...rentLines(rent, discount),
        ...(late > 0 ? [{ label: "ค่าปรับคืนช้า", value: late }] : []),
        ...(damage > 0 ? [{ label: "ค่าเสียหาย", value: damage }] : []),
      ] as MoneyLine[],
      totalLabel: "ค่าเช่าสุทธิ",
      total,
      after: [
        { label: deposit > 0 ? "รับค่าเช่าและมัดจำ" : "รับค่าเช่า", value: received },
        ...(extra > 0 ? [{ label: "เก็บเพิ่มตอนรับคืน", value: extra }] : []),
        ...(refund > 0 ? [{ label: "คืนเงินมัดจำ", value: -refund }] : []),
        ...(round2(total - paid) > 0 ? [{ label: "คงค้าง", value: round2(total - paid), strong: true }] : []),
      ] as MoneyLine[],
      paid,
      due: Math.max(round2(total - paid), 0),
      note: "คืนของแล้ว",
    };
  }
  const total = round2(rent + deposit);
  const due = Math.max(round2(total - received), 0);
  return {
    rows: [...rentLines(rent, discount), ...(deposit > 0 ? [{ label: "เงินมัดจำ (คืนเมื่อคืนของ)", value: deposit }] : [])] as MoneyLine[],
    totalLabel: "ยอดรวม",
    total,
    after: [{ label: "รับแล้ว", value: received }, ...(due > 0 ? [{ label: "คงค้าง", value: due, strong: true }] : [])] as MoneyLine[],
    paid: received,
    due,
    note: deposit > 0 ? "เงินมัดจำคืนให้เมื่อคืนของครบและสภาพปกติ" : "",
  };
}

/** การรับ/คืนเงินของการจอง 1 ครั้ง (ตาราง booking_payments จาก 0030) */
export type BookingMoneyKind = "receive" | "extra" | "refund";
export type BookingMoneyRow = {
  id: string;
  kind: BookingMoneyKind;
  amount: number;
  method: "transfer" | "cash" | "credit_card";
  paid_on: string;
  created_at?: string;
  /** เลขใบเสร็จ (0035) · คืนเงิน หรือยังไม่ได้รัน 0035 = ไม่มี */
  receipt_no?: string | null;
};
export const BOOKING_MONEY_LABEL: Record<BookingMoneyKind, string> = { receive: "รับเงิน", extra: "เก็บเพิ่มตอนรับคืน", refund: "คืนเงิน" };

/**
 * ยอดบนใบเสร็จของการรับเงิน 1 ครั้ง (1 ใบต่อการรับเงิน 1 ครั้ง)
 * - รับเงิน (receive): แบ่งเข้าค่าเช่าก่อน ที่เหลือเป็นมัดจำ (มัดจำคืนได้ ไม่ใช่รายได้ จึงแยกบรรทัด)
 *   ยังรับไม่ครบ = บอกยอดทั้งหมด รับก่อนหน้า และคงค้าง
 * - เก็บเพิ่มตอนรับคืน (extra): ค่าเช่า + ค่าปรับ + ค่าเสียหาย − เงินที่รับไว้แล้ว = ยอดที่เก็บเพิ่ม
 * log = รายการทั้งหมดของการจองนี้ เรียงตามเวลาบันทึก
 */
export function bookingReceipt(
  b: { rent_amount: number; deposit_amount: number; received_amount: number; late_fee: number; damage_fee: number; discount?: number },
  log: BookingMoneyRow[],
  paymentId: string,
) {
  const idx = log.findIndex((r) => r.id === paymentId);
  const p = log[idx];
  if (!p || p.kind === "refund") return null;
  const amount = Number(p.amount);
  const rent = Number(b.rent_amount);
  const discount = Number(b.discount) || 0;
  const deposit = Number(b.deposit_amount);
  if (p.kind === "extra") {
    const late = Number(b.late_fee);
    const damage = Number(b.damage_fee);
    return {
      payment: p,
      rows: [
        ...rentLines(rent, discount),
        ...(late > 0 ? [{ label: "ค่าปรับคืนช้า", value: late }] : []),
        ...(damage > 0 ? [{ label: "ค่าเสียหาย", value: damage }] : []),
        { label: "หักเงินที่รับไว้แล้ว", value: -Number(b.received_amount) },
      ] as MoneyLine[],
      totalLabel: "เก็บเพิ่มตอนรับคืน",
      total: amount,
      after: [] as MoneyLine[],
      remaining: 0,
    };
  }
  const before = round2(log.slice(0, idx).reduce((a, r) => a + (r.kind === "receive" ? Number(r.amount) : 0), 0));
  const rentPart = Math.min(amount, Math.max(round2(rent - before), 0));
  const depositPart = round2(amount - rentPart);
  const full = round2(rent + deposit);
  const remaining = Math.max(round2(full - before - amount), 0);
  const whole = before === 0 && remaining === 0;
  return {
    payment: p,
    rows: [
      // รับค่าเช่าครบในครั้งนี้ = โชว์ส่วนลด · รับเป็นงวด = บอกว่ายอดทั้งหมดหักส่วนลดแล้ว (ด้านล่าง)
      ...(rentPart > 0 ? rentLines(rentPart, rentPart === rent ? discount : 0) : []),
      ...(depositPart > 0 ? [{ label: "เงินมัดจำ (คืนเมื่อคืนของ)", value: depositPart }] : []),
    ] as MoneyLine[],
    totalLabel: whole ? "รับชำระ" : "รับชำระครั้งนี้",
    total: amount,
    after: whole
      ? ([] as MoneyLine[])
      : ([
          { label: `${deposit > 0 ? "ค่าเช่าและมัดจำทั้งหมด" : "ค่าเช่าทั้งหมด"}${discount > 0 ? " (หักส่วนลดแล้ว)" : ""}`, value: full },
          ...(before > 0 ? [{ label: "รับก่อนหน้า", value: before }] : []),
          { label: remaining > 0 ? "คงค้าง" : "คงค้าง (ชำระครบแล้ว)", value: remaining, strong: remaining > 0 },
        ] as MoneyLine[]),
    remaining,
  };
}

/* ===== เวลา: ช่องกรอก datetime-local ถือเป็นเวลาประเทศไทยเสมอ ===== */

const TH_OFFSET = "+07:00";

/** "2026-12-05T10:00" (เวลาไทย) → ISO พร้อมเขตเวลา */
export function localToIso(v: string) {
  return `${v.length === 16 ? `${v}:00` : v}${TH_OFFSET}`;
}

export function isLocalDateTime(v: string | null): v is string {
  return v !== null && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) && !Number.isNaN(Date.parse(localToIso(v)));
}

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** ISO → "2026-12-05T10:00" ตามเวลาไทย (ใช้เป็นค่าในช่อง datetime-local) */
export function isoToLocal(iso: string | Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * เวลารับของตั้งต้นในหน้าจอง (เวลาไทย): ต้นชั่วโมงถัดไป
 * นอกเวลาร้านเปิดทั่วไป (ก่อน 08:00 / หลัง 20:00) = 09:00 ของวันนี้หรือพรุ่งนี้ ไม่ใช่ตี 5
 */
export function nextHourLocal() {
  const v = isoToLocal(new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000));
  const hour = Number(v.slice(11, 13));
  if (hour >= 8 && hour <= 20) return v;
  const nine = `${v.slice(0, 10)}T09:00`;
  return hour < 8 ? nine : isoToLocal(new Date(Date.parse(localToIso(nine)) + 86_400_000));
}

/** ISO ของเวลาย้อนหลังไป n ชั่วโมง */
export function hoursAgoIso(n: number) {
  return new Date(Date.now() - n * 3_600_000).toISOString();
}

/** บวกเวลาให้ค่า datetime-local */
export function addLocal(v: string, period: BookingPeriod, n: number) {
  return isoToLocal(new Date(Date.parse(localToIso(v)) + n * PERIOD_MS[period]));
}

const timeFmt = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short" });
/** ย่อวันเอง: ของเบราว์เซอร์ได้ "พฤหัส" "อาทิตย์" ยาวจนช่วงวันตกบรรทัดบนมือถือ */
const DOW = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

/** "10:00" */
export function thTime(iso: string) {
  return timeFmt.format(new Date(iso));
}

/** "ศ. 5 ธ.ค." */
export function thDay(iso: string) {
  return `${DOW[new Date(`${isoToLocal(iso).slice(0, 10)}T00:00:00Z`).getUTCDay()]} ${dayFmt.format(new Date(iso))}`;
}

/** ช่วงเวลาแบบอ่านง่าย: วันเดียวกันไม่ซ้ำวันที่ */
export function thRange(startIso: string, endIso: string, { dow = true }: { dow?: boolean } = {}) {
  const sameDay = isoToLocal(startIso).slice(0, 10) === isoToLocal(endIso).slice(0, 10);
  // แถวรายการบนมือถือ: ไม่ใส่ชื่อวัน ให้ช่วงเวลาอยู่ในบรรทัดเดียว
  const dayOf = (iso: string) => (dow ? thDay(iso) : dayFmt.format(new Date(iso)));
  return sameDay
    ? `${dayOf(startIso)} ${thTime(startIso)}–${thTime(endIso)}`
    : `${dayOf(startIso)} ${thTime(startIso)} → ${dayOf(endIso)} ${thTime(endIso)}`;
}

/** ระยะเวลา เช่น "3 วัน" (การจองรายชั่วโมงเก่า "5 ชั่วโมง") */
export function durationText(startIso: string, endIso: string, period: BookingPeriod) {
  return `${billablePeriods(startIso, endIso, period)} ${PERIOD_UNIT[period]}`;
}
