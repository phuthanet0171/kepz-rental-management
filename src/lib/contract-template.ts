/**
 * แม่แบบสัญญาเช่า: ข้อความที่ Owner แก้เองได้ในหน้าตั้งค่า พร้อมช่องข้อมูล {ชื่อช่อง}
 * ที่ระบบเติมจากสัญญาจริงตอนพิมพ์
 *
 * รูปแบบที่รองรับ (ต่อบรรทัด)
 *   # ข้อความ        หัวเรื่องกลางหน้า
 *   ## ข้อความ       หัวข้อ (ตัวหนา)
 *   **ข้อความ**      ตัวหนาบางส่วน
 *   (ก) / - / 1)     ข้อย่อย (ย่อหน้าเยื้อง)
 *   บรรทัดว่าง        เว้นระยะ
 * ไฟล์นี้ไม่มีโค้ดฝั่งเซิร์ฟเวอร์ ใช้ได้ทั้งหน้าพิมพ์และหน้าแก้แม่แบบ
 */
import { bahtText } from "./baht-text";
import { type Category, categoryInfo } from "./categories";
import { composeContract, type ContractPeriod, defaultDoc, parseDoc } from "./contract-clauses";
import { isRetiredDefault } from "./contract-retired";
import { addDays, addMonths, BILLING_CYCLE_LABEL, BILLING_CYCLE_MONTHS, thDateLong } from "./format";
import type { BillingCycle, Branch, Settings } from "./types";

export type ContractTerms = {
  lessor_name: string | null;
  bank_account: string | null;
  rent_due_day: number;
  late_fee_per_day: number;
  reclaim_day: number;
  overstay_fee_per_day: number;
};

/** ค่ากลางจากตั้งค่า ทับด้วยค่าเฉพาะสาขา (ถ้ากรอกไว้) */
export function resolveContractTerms(
  s: Settings,
  b?: Partial<Pick<Branch, keyof ContractTerms>> | null,
): ContractTerms {
  const pick = <T,>(v: T | null | undefined, fallback: T) => (v === null || v === undefined || v === "" ? fallback : v);
  return {
    lessor_name: pick(b?.lessor_name, s.lessor_name),
    bank_account: pick(b?.bank_account, s.bank_account),
    rent_due_day: Number(pick(b?.rent_due_day, s.rent_due_day)),
    late_fee_per_day: Number(pick(b?.late_fee_per_day, s.late_fee_per_day)),
    reclaim_day: Number(pick(b?.reclaim_day, s.reclaim_day)),
    overstay_fee_per_day: Number(pick(b?.overstay_fee_per_day, s.overstay_fee_per_day)),
  };
}

export type ContractTemplateInput = {
  contract_no: string;
  signed_on: string;
  start_date: string;
  end_date: string;
  billing_cycle: BillingCycle;
  monthly_rent: number;
  deposit_amount: number;
  purpose: string | null;
  note: string | null;
  business_name: string;
  branch_name: string;
  branch_address: string | null;
  unit_code: string;
  unit_type_name: string;
  size_label: string | null;
  /** หมวดของสิ่งที่เช่า (ห้องพัก ที่จอดรถ ...) ใช้เติม {สิ่งที่เช่า} */
  category?: Category;
  tenant: {
    full_name: string;
    phone: string;
    address: string | null;
    id_number: string | null;
    line_id: string | null;
  };
  terms: ContractTerms;
};

/** 1,600 หรือ 1,600.50 (ไม่ใส่ .00 ให้อ่านง่ายแบบสัญญากระดาษ) */
export function amountText(n: number) {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(n);
}

/** ระยะเวลาเช่า เช่น "6 เดือน", "1 ปี", "1 ปี 3 เดือน", "2 เดือน 10 วัน" */
export function durationText(start: string, end: string) {
  const after = addDays(end, 1);
  let months = 0;
  while (months < 1200 && addMonths(start, months + 1) <= after) months++;
  const from = addMonths(start, months);
  const days = Math.round((Date.parse(after) - Date.parse(from)) / 86_400_000);
  const parts: string[] = [];
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y) parts.push(`${y} ปี`);
  if (m) parts.push(`${m} เดือน`);
  if (days) parts.push(`${days} วัน`);
  return parts.join(" ") || "0 วัน";
}

const oneLine = (s: string | null | undefined) => (s ?? "").replace(/\s*\n\s*/g, " ").trim();

export function buildContractFields(d: ContractTemplateInput): Record<string, string> {
  const rent = Number(d.monthly_rent);
  const deposit = Number(d.deposit_amount);
  const months = BILLING_CYCLE_MONTHS[d.billing_cycle];
  // ค่าเช่าล่วงหน้า = ค่าเช่างวดแรก (ถ้าสัญญาสั้นกว่า 1 งวด คิดตามจำนวนเดือนจริงของสัญญา)
  const firstPeriodEnd = addDays(addMonths(d.start_date, months), -1);
  const advanceMonths = firstPeriodEnd > d.end_date ? Math.max(1, monthsCovered(d.start_date, d.end_date)) : months;
  const advance = rent * advanceMonths;
  const moveIn = deposit + advance;
  const depositMonths = rent > 0 && deposit > 0 && Math.abs(deposit / rent - Math.round(deposit / rent)) < 0.001
    ? String(Math.round(deposit / rent))
    : "";

  return {
    เลขที่สัญญา: d.contract_no,
    วันที่ทำสัญญา: thDateLong(d.signed_on),
    ชื่อกิจการ: d.business_name,
    ชื่อสาขา: d.branch_name,
    ที่อยู่สาขา: oneLine(d.branch_address),
    ชื่อผู้ให้เช่า: d.terms.lessor_name ?? "",
    บัญชีธนาคาร: oneLine(d.terms.bank_account),

    ชื่อผู้เช่า: d.tenant.full_name,
    เบอร์ผู้เช่า: d.tenant.phone,
    ที่อยู่ผู้เช่า: oneLine(d.tenant.address),
    เลขบัตรผู้เช่า: d.tenant.id_number ?? "",
    ไลน์ผู้เช่า: d.tenant.line_id ?? "",

    จำนวนห้อง: "1",
    สิ่งที่เช่า: categoryInfo(d.category ?? "storage").thing,
    เลขห้อง: d.unit_code,
    ประเภทห้อง: d.unit_type_name,
    ขนาดห้อง: d.size_label ?? "",
    สิ่งของที่เก็บ: d.purpose ?? "",
    ทะเบียนรถ: d.purpose ?? "",
    ใช้เพื่อ: d.purpose ?? "",

    วันเริ่มสัญญา: thDateLong(d.start_date),
    วันสิ้นสุดสัญญา: thDateLong(d.end_date),
    ระยะเวลาเช่า: durationText(d.start_date, d.end_date),
    รอบชำระ: BILLING_CYCLE_LABEL[d.billing_cycle],
    เดือนต่องวด: String(months),

    ค่าเช่า: amountText(rent),
    ค่าเช่าตัวอักษร: bahtText(rent),
    ค่าเช่าต่องวด: amountText(rent * months),
    ค่าเช่าต่องวดตัวอักษร: bahtText(rent * months),
    เงินประกัน: amountText(deposit),
    เงินประกันตัวอักษร: deposit > 0 ? bahtText(deposit) : "ไม่มีเงินประกัน",
    เงินประกันกี่เดือน: depositMonths,
    เดือนล่วงหน้า: String(advanceMonths),
    ค่าเช่าล่วงหน้า: amountText(advance),
    ค่าเช่าล่วงหน้าตัวอักษร: bahtText(advance),
    ชำระแรกเข้ารวม: amountText(moveIn),
    ชำระแรกเข้ารวมตัวอักษร: bahtText(moveIn),

    ชำระภายในวันที่: String(d.terms.rent_due_day),
    ค่าปรับชำระล่าช้า: amountText(d.terms.late_fee_per_day),
    ยึดคืนหลังวันที่: String(d.terms.reclaim_day),
    ค่าปรับหลังหมดสัญญา: amountText(d.terms.overstay_fee_per_day),

    หมายเหตุ: oneLine(d.note),
  };
}

function monthsCovered(start: string, end: string) {
  const after = addDays(end, 1);
  let m = 0;
  while (m < 1200 && addMonths(start, m + 1) <= after) m++;
  return m;
}

/** รายการช่องข้อมูล แบ่งกลุ่มสำหรับปุ่มแทรกในหน้าแก้แม่แบบ */
export const FIELD_GROUPS: { title: string; fields: string[] }[] = [
  { title: "สัญญา", fields: ["เลขที่สัญญา", "วันที่ทำสัญญา", "วันเริ่มสัญญา", "วันสิ้นสุดสัญญา", "ระยะเวลาเช่า", "รอบชำระ", "เดือนต่องวด", "หมายเหตุ"] },
  { title: "ผู้ให้เช่า / สาขา", fields: ["ชื่อผู้ให้เช่า", "ชื่อกิจการ", "ชื่อสาขา", "ที่อยู่สาขา", "บัญชีธนาคาร"] },
  { title: "ผู้เช่า", fields: ["ชื่อผู้เช่า", "เบอร์ผู้เช่า", "ที่อยู่ผู้เช่า", "เลขบัตรผู้เช่า", "ไลน์ผู้เช่า"] },
  { title: "สิ่งที่เช่า", fields: ["สิ่งที่เช่า", "เลขห้อง", "ประเภทห้อง", "ขนาดห้อง", "ใช้เพื่อ", "จำนวนห้อง", "สิ่งของที่เก็บ", "ทะเบียนรถ"] },
  {
    title: "จำนวนเงิน",
    fields: [
      "ค่าเช่า", "ค่าเช่าตัวอักษร", "ค่าเช่าต่องวด", "ค่าเช่าต่องวดตัวอักษร",
      "เงินประกัน", "เงินประกันตัวอักษร", "เงินประกันกี่เดือน",
      "ค่าเช่าล่วงหน้า", "ค่าเช่าล่วงหน้าตัวอักษร", "เดือนล่วงหน้า",
      "ชำระแรกเข้ารวม", "ชำระแรกเข้ารวมตัวอักษร",
    ],
  },
  { title: "กำหนดชำระ / ค่าปรับ", fields: ["ชำระภายในวันที่", "ค่าปรับชำระล่าช้า", "ยึดคืนหลังวันที่", "ค่าปรับหลังหมดสัญญา"] },
];

export const ALL_FIELDS = new Set(FIELD_GROUPS.flatMap((g) => g.fields));
// ช่องของสัญญารายวันที่ไม่มีในสัญญารายเดือน (ประกาศหลัง SHORT_FIELD_GROUPS จึงเติมทีหลัง)
const SHORT_ONLY = ["สภาพตอนรับ", "หน่วยเวลา", "ค่าเช่ารวม", "ค่าเช่ารวมตัวอักษร", "ค่าปรับคืนช้า"];
for (const f of SHORT_ONLY) ALL_FIELDS.add(f);

// ---------------------------------------------------------------------
// เนื้อหาสัญญา: แบบเลือกข้อ (lib/contract-clauses.ts) หรือข้อความที่เขียนเองทั้งฉบับ (แบบเดิม)
// ---------------------------------------------------------------------

export type TemplatePeriod = ContractPeriod;

/** กุญแจของแม่แบบที่บันทึกไว้: หมวด + ชนิดสัญญา */
export const templateKey = (category: Category, period: TemplatePeriod) => `${category}:${period}`;

/** สัญญาตั้งต้นของหมวดและชนิดสัญญานั้น (ข้อความแม่แบบพร้อมพิมพ์) */
export function defaultTemplateFor(category: Category, period: TemplatePeriod) {
  return composeContract(defaultDoc(category, period), category, period);
}

/**
 * ข้อความแม่แบบพร้อมพิมพ์จากสิ่งที่บันทึกไว้
 * แบบเลือกข้อ (JSON) → ประกอบเป็นสัญญา · ข้อความเขียนเองทั้งฉบับ → ใช้ตามนั้น · ไม่มี → สัญญาตั้งต้น
 */
export function contractText(body: string | null | undefined, category: Category, period: TemplatePeriod) {
  const doc = parseDoc(body);
  if (doc) return composeContract(doc, category, period);
  if (body?.trim()) return body;
  return defaultTemplateFor(category, period);
}

/**
 * เนื้อหาสัญญาที่ใช้จริง:
 * ฉบับที่กิจการนี้บันทึกไว้ (contract_templates) → ฉบับเก่าใน settings (เฉพาะห้องเก็บของ/ที่จอด รายเดือน) → สัญญาตั้งต้น
 */
export function templateFor(saved: Map<string, string> | null, s: Settings, category: Category, period: TemplatePeriod = "month") {
  const own = saved?.get(templateKey(category, period));
  // สัญญาตั้งต้นรุ่นเก่าที่บันทึกไว้โดยไม่ได้แก้ = ใช้สัญญาตั้งต้นปัจจุบัน
  if (own?.trim() && !isRetiredDefault(own)) return contractText(own, category, period);
  if (period === "month") {
    const legacy = category === "parking" ? s.contract_template_parking : category === "storage" ? s.contract_template_storage : null;
    if (legacy?.trim() && !isRetiredDefault(legacy)) return contractText(legacy, category, period);
  }
  return defaultTemplateFor(category, period);
}

/** ข้อมูลของการจองสำหรับเติมสัญญาเช่ารายวัน */
export type BookingTemplateInput = {
  booking_no: string;
  created_at: string;
  start_label: string;
  end_label: string;
  duration: string;
  period_unit: string;
  rate: number;
  rent_amount: number;
  deposit_amount: number;
  late_fee_rate: number;
  out_condition: string | null;
  note: string | null;
  business_name: string;
  branch_name: string;
  branch_address: string | null;
  unit_code: string;
  unit_type_name: string;
  category: Category;
  tenant: ContractTemplateInput["tenant"];
  lessor_name: string | null;
  bank_account: string | null;
};

export function buildBookingFields(d: BookingTemplateInput): Record<string, string> {
  return {
    เลขที่สัญญา: d.booking_no,
    วันที่ทำสัญญา: d.created_at,
    ชื่อกิจการ: d.business_name,
    ชื่อสาขา: d.branch_name,
    ที่อยู่สาขา: oneLine(d.branch_address),
    ชื่อผู้ให้เช่า: d.lessor_name ?? d.business_name,
    บัญชีธนาคาร: oneLine(d.bank_account),
    ชื่อผู้เช่า: d.tenant.full_name,
    เบอร์ผู้เช่า: d.tenant.phone,
    ที่อยู่ผู้เช่า: oneLine(d.tenant.address),
    เลขบัตรผู้เช่า: d.tenant.id_number ?? "",
    ไลน์ผู้เช่า: d.tenant.line_id ?? "",
    สิ่งที่เช่า: categoryInfo(d.category).thing,
    เลขห้อง: d.unit_code,
    ประเภทห้อง: d.unit_type_name,
    จำนวนห้อง: "1",
    สภาพตอนรับ: oneLine(d.out_condition),
    วันเริ่มสัญญา: d.start_label,
    วันสิ้นสุดสัญญา: d.end_label,
    ระยะเวลาเช่า: d.duration,
    หน่วยเวลา: d.period_unit,
    ค่าเช่า: amountText(d.rate),
    ค่าเช่ารวม: amountText(d.rent_amount),
    ค่าเช่ารวมตัวอักษร: bahtText(d.rent_amount),
    เงินประกัน: amountText(d.deposit_amount),
    เงินประกันตัวอักษร: d.deposit_amount > 0 ? bahtText(d.deposit_amount) : "ไม่มีเงินมัดจำ",
    ค่าปรับคืนช้า: amountText(d.late_fee_rate),
    ชำระแรกเข้ารวม: amountText(d.rent_amount + d.deposit_amount),
    ชำระแรกเข้ารวมตัวอักษร: bahtText(d.rent_amount + d.deposit_amount),
    หมายเหตุ: oneLine(d.note),
  };
}

/** ช่องข้อมูลของสัญญาเช่ารายวัน (ปุ่ม "ใส่ข้อมูลอัตโนมัติ") */
export const SHORT_FIELD_GROUPS: { title: string; fields: string[] }[] = [
  { title: "การเช่า", fields: ["เลขที่สัญญา", "วันที่ทำสัญญา", "วันเริ่มสัญญา", "วันสิ้นสุดสัญญา", "ระยะเวลาเช่า", "หมายเหตุ"] },
  { title: "ผู้ให้เช่า / สาขา", fields: ["ชื่อผู้ให้เช่า", "ชื่อกิจการ", "ชื่อสาขา", "ที่อยู่สาขา", "บัญชีธนาคาร"] },
  { title: "ผู้เช่า", fields: ["ชื่อผู้เช่า", "เบอร์ผู้เช่า", "ที่อยู่ผู้เช่า", "เลขบัตรผู้เช่า", "ไลน์ผู้เช่า"] },
  { title: "สิ่งที่เช่า", fields: ["สิ่งที่เช่า", "เลขห้อง", "ประเภทห้อง", "สภาพตอนรับ"] },
  {
    title: "จำนวนเงิน",
    fields: ["ค่าเช่า", "หน่วยเวลา", "ค่าเช่ารวม", "ค่าเช่ารวมตัวอักษร", "เงินประกัน", "เงินประกันตัวอักษร", "ค่าปรับคืนช้า", "ชำระแรกเข้ารวม", "ชำระแรกเข้ารวมตัวอักษร"],
  },
];

// ---------------------------------------------------------------------
// แปลงแม่แบบเป็นบล็อกสำหรับแสดงผล
// ---------------------------------------------------------------------

export type Inline =
  | { t: "text"; v: string; bold: boolean }
  | { t: "field"; key: string; v: string | null; bold: boolean };

export type Block =
  | { kind: "title"; parts: Inline[] }
  | { kind: "heading"; parts: Inline[] }
  | { kind: "item"; parts: Inline[] }
  | { kind: "para"; parts: Inline[] }
  | { kind: "gap" };

const FIELD_RE = /\{([^{}\n]{1,40})\}/g;

function parseInline(line: string, fields: Record<string, string>): Inline[] {
  const out: Inline[] = [];
  line.split("**").forEach((seg, i) => {
    const bold = i % 2 === 1;
    let last = 0;
    for (const m of seg.matchAll(FIELD_RE)) {
      if (m.index > last) out.push({ t: "text", v: seg.slice(last, m.index), bold });
      const key = m[1].trim();
      out.push({ t: "field", key, v: key in fields ? fields[key] : null, bold });
      last = m.index + m[0].length;
    }
    if (last < seg.length) out.push({ t: "text", v: seg.slice(last), bold });
  });
  return out;
}

export function parseTemplate(template: string, fields: Record<string, string>): Block[] {
  const blocks: Block[] = [];
  for (const raw of template.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      if (blocks.length && blocks[blocks.length - 1].kind !== "gap") blocks.push({ kind: "gap" });
      continue;
    }
    if (line.startsWith("## ")) blocks.push({ kind: "heading", parts: parseInline(line.slice(3).trim(), fields) });
    else if (line.startsWith("# ")) blocks.push({ kind: "title", parts: parseInline(line.slice(2).trim(), fields) });
    else if (/^(\(.{1,4}\)|-|\d{1,2}[.)])\s/.test(line)) blocks.push({ kind: "item", parts: parseInline(line, fields) });
    else blocks.push({ kind: "para", parts: parseInline(line, fields) });
  }
  return blocks;
}

/** ชื่อช่องที่ระบบไม่รู้จัก (พิมพ์ผิด) เพื่อเตือนในหน้าแก้แม่แบบ */
export function unknownFields(template: string) {
  const bad = new Set<string>();
  for (const m of template.matchAll(FIELD_RE)) {
    const key = m[1].trim();
    if (!ALL_FIELDS.has(key)) bad.add(key);
  }
  return [...bad];
}
