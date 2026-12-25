import type {
  BillingCycle,
  ContractStatus,
  DepositTxnType,
  InvoiceStatus,
  ItemType,
  PaymentMethod,
  UnitStatus,
} from "./types";

const moneyFmt = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShortFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });

/** 1,234.50 */
const numFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });

/** จำนวน/หน่วย: 1,000 · 12.5 (ไม่บังคับทศนิยม 2 ตำแหน่งแบบเงิน) */
export function num(n: number | string | null | undefined) {
  return numFmt.format(Number(n ?? 0));
}

export function money(n: number | string | null | undefined) {
  return moneyFmt.format(Number(n ?? 0));
}

/** ฿1,234.50 · เงินทั้งแอปแสดงทศนิยม 2 ตำแหน่งแบบเดียวกัน (เจ้าของเลือก) */
export function baht(n: number | string | null | undefined) {
  return `฿${moneyFmt.format(Number(n ?? 0))}`;
}

/** ฿1,234 หรือ ฿1,234.50: ตัด .00 ในรายการที่ต้องการให้อ่านเร็ว (หน้าการเงิน การเช่า รายจ่าย) */
export function bahtTrim(n: number | string | null | undefined) {
  return baht(n).replace(/\.00$/, "");
}

/** ฿1,235 (ไม่มีทศนิยม) เฉพาะที่แคบมาก เช่น ตัวเลขบนแท่งกราฟ */
export function bahtShort(n: number | string | null | undefined) {
  return `฿${moneyShortFmt.format(Number(n ?? 0))}`;
}

function parseDate(d: string) {
  // วันที่จากฐานข้อมูลเป็น YYYY-MM-DD ให้ถือเป็นวันที่ตามปฏิทิน ไม่แปลงเขตเวลา
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

const dateFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dateLongFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { month: "short", year: "2-digit", timeZone: "UTC" });
const dateTimeFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});

/** 15 พ.ย. 2569 */
export function thDate(d: string | null | undefined) {
  if (!d) return "-";
  return dateFmt.format(parseDate(d));
}

const dateShortFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

/** 15 พ.ย. 69 (ใช้ในที่แคบ เช่น ช่องห้องบนผัง) */
export function thDateShort(d: string | null | undefined) {
  if (!d) return "-";
  return dateShortFmt.format(parseDate(d));
}

/** ["15", "พ.ย."] วันกับเดือนแยกกัน (ป้ายวันที่หน้าแถว) */
export function shortDay(d: string): [day: string, month: string] {
  const [day, month] = thDateShort(d).split(" ");
  return [day, month];
}

/** 15 พฤศจิกายน 2569 */
export function thDateLong(d: string | null | undefined) {
  if (!d) return "-";
  return dateLongFmt.format(parseDate(d));
}

/** พ.ย. 69 จาก "2026-11" */
export function thMonth(ym: string) {
  return monthFmt.format(parseDate(`${ym}-01`));
}

const monthLongFmt = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { month: "long", year: "numeric", timeZone: "UTC" });

/** พฤศจิกายน 2569 จาก "2026-11" */
export function thMonthLong(ym: string) {
  return monthLongFmt.format(parseDate(`${ym}-01`));
}

/** เดือนแบบสั้น "พ.ย. 2569" → "พ.ย. 69" (ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์) */
export function shortMonth(ym: string) {
  return thMonth(ym).replace(/\s25(\d\d)$/, " $1");
}

export function thDateTime(ts: string | null | undefined) {
  if (!ts) return "-";
  return dateTimeFmt.format(new Date(ts));
}

/** วันนี้ตามเวลาประเทศไทย รูปแบบ YYYY-MM-DD */
export function todayTH() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

/** วันที่ (YYYY-MM-DD) ตามเวลาประเทศไทยของ timestamp */
export function dateOfTH(ts: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(ts));
}

export function addDays(d: string, days: number) {
  const dt = parseDate(d);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** บวกเดือนแบบเดียวกับ PostgreSQL (ถ้าวันเกินสิ้นเดือนให้ใช้วันสุดท้ายของเดือน) */
export function addMonths(d: string, months: number) {
  const dt = parseDate(d);
  const day = dt.getUTCDate();
  const target = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

export const BILLING_CYCLE_LABEL: Record<BillingCycle, string> = {
  monthly: "รายเดือน",
  semiannual: "ราย 6 เดือน",
  annual: "รายปี",
};

export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  monthly: 1,
  semiannual: 6,
  annual: 12,
};

export const UNIT_STATUS_LABEL: Record<UnitStatus, string> = {
  available: "ว่าง",
  occupied: "มีผู้เช่า",
  maintenance: "ปิดปรับปรุง",
  inactive: "ปิดใช้งาน",
};

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  active: "ใช้งานอยู่",
  ended: "สิ้นสุดแล้ว",
  cancelled: "ยกเลิก",
};

/** สรุปจำนวนสัญญาแยกสถานะ: "ใช้งาน 1 · สิ้นสุด 1" (ไม่แสดงสถานะที่เป็น 0) */
export function contractCountText(list: { status: ContractStatus }[]): string {
  const n = (s: ContractStatus) => list.filter((c) => c.status === s).length;
  const parts = [
    n("active") && `ใช้งาน ${n("active")}`,
    n("ended") && `สิ้นสุด ${n("ended")}`,
    n("cancelled") && `ยกเลิก ${n("cancelled")}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "ยังไม่มีสัญญา";
}

/** บิลที่ไม่ใช่รอบค่าเช่า (ค่าน้ำ-ไฟจากหน้าจดมิเตอร์ ค่าปรับ ค่าเสียหาย ฯลฯ) */
export const EXTRA_BILL_LABEL = "ค่าน้ำ-ไฟ และอื่นๆ";

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  unpaid: "รอชำระ",
  partial: "ชำระบางส่วน",
  paid: "ชำระครบ",
  void: "ยกเลิก",
};

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  rent: "ค่าเช่า",
  late_fee: "ค่าปรับ",
  other: "ค่าใช้จ่ายอื่น",
  discount: "ส่วนลด",
  deposit: "เงินประกัน",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  transfer: "โอนเงิน / พร้อมเพย์",
  cash: "เงินสด",
  credit_card: "บัตรเครดิต",
  deposit: "หักจากเงินประกัน",
};

export const DEPOSIT_TXN_LABEL: Record<DepositTxnType, string> = {
  receive: "รับเงินประกัน",
  refund: "คืนเงินประกัน",
  deduct: "หักเงินประกัน",
};

/**
 * ตัวอักษรย่อสำหรับวงกลมชื่อ: ข้ามคำนำหน้า (คุณ นาย นาง บริษัท ร้าน…) และสระหน้า (เ แ โ ใ ไ)
 * "คุณสมชาย" → "ส" · "เอกชัย" → "อ" · "บริษัท ตัวอย่าง จำกัด" → "ต"
 */
export function initialOf(name: string | null | undefined) {
  const n = (name ?? "")
    .trim()
    .replace(/^(คุณ|นางสาว|นาย|นาง|น\.ส\.|บริษัท|บจก\.|ห้างหุ้นส่วนจำกัด|หจก\.|ร้าน)\s*/, "")
    .replace(/^[เแโใไ]/, "");
  return (n.charAt(0) || "?").toUpperCase();
}

