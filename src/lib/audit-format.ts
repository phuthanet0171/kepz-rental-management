/**
 * แปลงประวัติการแก้ไข (audit_logs) ให้เจ้าของอ่านเข้าใจ
 * ไม่แสดงชื่อตาราง ชื่อช่องภาษาอังกฤษ รหัสยาวๆ หรือสถานะภาษาอังกฤษ
 */
import { BOOKING_STATUS_LABEL, RATE_PERIOD_LABEL } from "./bookings";
import { EXPENSE_METHOD_LABEL } from "./expenses";
import {
  BILLING_CYCLE_LABEL,
  CONTRACT_STATUS_LABEL,
  DEPOSIT_TXN_LABEL,
  INVOICE_STATUS_LABEL,
  ITEM_TYPE_LABEL,
  money,
  num,
  PAYMENT_METHOD_LABEL,
  thDate,
  thDateTime,
} from "./format";

export type AuditLog = {
  id: number;
  table_name: string;
  record_id: string | null;
  action: "insert" | "update" | "delete";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  changed_by: string | null;
  changed_at: string;
};

/** ชื่อเรื่องของแต่ละตาราง */
export const AUDIT_TABLE_LABEL: Record<string, string> = {
  invoices: "ใบวางบิล",
  invoice_items: "รายการในบิล",
  payments: "ใบเสร็จ",
  deposit_transactions: "เงินประกัน",
  contracts: "สัญญา",
  contract_renewals: "ต่อสัญญา",
  contract_templates: "แบบสัญญา",
  tenants: "ผู้เช่า",
  units: "ห้อง / รายการเช่า",
  branches: "สาขา",
  branch_unit_types: "ราคาของสาขา",
  unit_types: "ประเภทห้อง / รายการเช่า",
  floor_plans: "ผังสถานที่",
  meter_readings: "จดมิเตอร์",
  bookings: "การจอง",
  expenses: "รายจ่าย",
  expense_plans: "รายจ่ายประจำ",
  staff_members: "พนักงาน",
  settings: "ตั้งค่า",
  app_users: "ผู้ใช้งาน",
};

/** กลุ่มตัวกรองบนหน้าประวัติ */
export const AUDIT_GROUPS: { key: string; label: string; tables: string[] }[] = [
  { key: "all", label: "ทั้งหมด", tables: [] },
  { key: "money", label: "บิลและใบเสร็จ", tables: ["invoices", "invoice_items", "payments", "deposit_transactions", "meter_readings"] },
  { key: "contracts", label: "สัญญาและการจอง", tables: ["contracts", "contract_renewals", "bookings"] },
  { key: "tenants", label: "ผู้เช่า", tables: ["tenants"] },
  { key: "expenses", label: "รายจ่ายและพนักงาน", tables: ["expenses", "expense_plans", "staff_members"] },
  {
    key: "units",
    label: "ห้องและสาขา",
    tables: ["units", "branches", "branch_unit_types", "unit_types", "floor_plans"],
  },
  { key: "system", label: "ตั้งค่าและผู้ใช้", tables: ["settings", "app_users", "contract_templates"] },
];

type FieldKind = "money" | "number" | "date" | "datetime" | "text" | "bool" | "ref" | "enum" | "percent";

/** ช่องที่แสดงได้: ชื่อภาษาไทย + ชนิดข้อมูล (ช่องที่ไม่อยู่ในนี้ = ข้อมูลระบบ ไม่แสดง) */
const FIELDS: Record<string, { label: string; kind: FieldKind }> = {
  status: { label: "สถานะ", kind: "enum" },
  total: { label: "ยอดรวม", kind: "money" },
  subtotal: { label: "ยอดก่อนภาษี", kind: "money" },
  paid_amount: { label: "ชำระแล้ว", kind: "money" },
  amount: { label: "จำนวนเงิน", kind: "money" },
  vat_amount: { label: "ภาษีมูลค่าเพิ่ม", kind: "money" },
  wht_amount: { label: "หัก ณ ที่จ่าย", kind: "money" },
  vat_rate: { label: "VAT", kind: "percent" },
  wht_rate: { label: "หัก ณ ที่จ่าย", kind: "percent" },
  vat_inclusive: { label: "ราคารวม VAT แล้ว", kind: "bool" },
  due_date: { label: "ครบกำหนด", kind: "date" },
  issue_date: { label: "วันที่ออก", kind: "date" },
  period_start: { label: "รอบเริ่ม", kind: "date" },
  period_end: { label: "รอบสิ้นสุด", kind: "date" },
  void_reason: { label: "เหตุผลยกเลิก", kind: "text" },
  is_void: { label: "ยกเลิก", kind: "bool" },
  paid_on: { label: "วันที่ชำระ", kind: "date" },
  method: { label: "ช่องทาง", kind: "enum" },
  reference: { label: "เลขอ้างอิง", kind: "text" },
  monthly_rent: { label: "ค่าเช่าต่อเดือน", kind: "money" },
  deposit_amount: { label: "เงินประกัน", kind: "money" },
  start_date: { label: "วันเริ่ม", kind: "date" },
  end_date: { label: "วันสิ้นสุด", kind: "date" },
  ended_on: { label: "วันที่ย้ายออก/สิ้นสุดจริง", kind: "date" },
  end_reason: { label: "เหตุผลที่สิ้นสุด", kind: "text" },
  bill_date: { label: "วันวางบิล", kind: "date" },
  cycle_day: { label: "วันตัดรอบ", kind: "number" },
  billing_cycle: { label: "รอบชำระ", kind: "enum" },
  unit_id: { label: "ห้อง", kind: "ref" },
  tenant_id: { label: "ผู้เช่า", kind: "ref" },
  invoice_id: { label: "ใบวางบิล", kind: "ref" },
  contract_id: { label: "สัญญา", kind: "ref" },
  branch_id: { label: "สาขา", kind: "ref" },
  full_name: { label: "ชื่อ", kind: "text" },
  phone: { label: "โทร", kind: "text" },
  email: { label: "อีเมล", kind: "text" },
  line_id: { label: "LINE", kind: "text" },
  address: { label: "ที่อยู่", kind: "text" },
  id_number: { label: "เลขบัตร/เลขผู้เสียภาษี", kind: "text" },
  id_card_path: { label: "ไฟล์รูปบัตร", kind: "text" },
  license_path: { label: "ไฟล์รูปใบขับขี่", kind: "text" },
  license_expires_on: { label: "ใบขับขี่หมดอายุ", kind: "date" },
  emergency_contact_name: { label: "ผู้ติดต่อฉุกเฉิน", kind: "text" },
  emergency_contact_phone: { label: "โทรผู้ติดต่อฉุกเฉิน", kind: "text" },
  code: { label: "รหัส", kind: "text" },
  name: { label: "ชื่อ", kind: "text" },
  monthly_price: { label: "ราคา", kind: "money" },
  deposit: { label: "มัดจำ", kind: "money" },
  default_monthly_price: { label: "ราคาตั้งต้น", kind: "money" },
  default_deposit: { label: "เงินประกันตั้งต้น", kind: "money" },
  is_maintenance: { label: "ปิดปรับปรุง", kind: "bool" },
  is_active: { label: "เปิดใช้งาน", kind: "bool" },
  note: { label: "หมายเหตุ", kind: "text" },
  purpose: { label: "รายละเอียดการใช้", kind: "text" },
  role: { label: "สิทธิ์", kind: "enum" },
  display_name: { label: "ชื่อที่แสดง", kind: "text" },
  description: { label: "รายละเอียด", kind: "text" },
  quantity: { label: "จำนวน", kind: "number" },
  unit_price: { label: "ราคาต่อหน่วย", kind: "money" },
  item_type: { label: "ประเภท", kind: "enum" },
  txn_type: { label: "ประเภท", kind: "enum" },
  txn_date: { label: "วันที่", kind: "date" },
  new_end_date: { label: "วันสิ้นสุดใหม่", kind: "date" },
  new_rent: { label: "ค่าเช่าใหม่", kind: "money" },
  // มิเตอร์
  kind: { label: "ชนิด", kind: "enum" },
  value: { label: "เลขมิเตอร์", kind: "number" },
  read_on: { label: "วันที่จด", kind: "date" },
  // การจอง
  start_at: { label: "เริ่ม", kind: "datetime" },
  end_at: { label: "คืน", kind: "datetime" },
  picked_up_at: { label: "มารับของ", kind: "datetime" },
  returned_at: { label: "คืนของ", kind: "datetime" },
  rent_amount: { label: "ค่าเช่า", kind: "money" },
  discount: { label: "ส่วนลด", kind: "money" },
  rate: { label: "ราคา", kind: "money" },
  rate_period: { label: "คิดราคา", kind: "enum" },
  late_fee: { label: "ค่าปรับคืนช้า", kind: "money" },
  late_fee_rate: { label: "ค่าปรับคืนช้าต่อหน่วย", kind: "money" },
  damage_fee: { label: "ค่าเสียหาย", kind: "money" },
  refund_amount: { label: "คืนเงิน", kind: "money" },
  received_amount: { label: "รับเงิน", kind: "money" },
  extra_received: { label: "รับเพิ่ม", kind: "money" },
  cancel_reason: { label: "เหตุผลยกเลิก", kind: "text" },
  out_condition: { label: "สภาพตอนส่ง", kind: "text" },
  in_condition: { label: "สภาพตอนคืน", kind: "text" },
  // รายจ่าย
  category: { label: "หมวด", kind: "text" },
  // ตั้งค่า / สาขา
  business_name: { label: "ชื่อกิจการ", kind: "text" },
  business_phone: { label: "โทรกิจการ", kind: "text" },
  business_address: { label: "ที่อยู่กิจการ", kind: "text" },
  business_email: { label: "อีเมลกิจการ", kind: "text" },
  tax_id: { label: "เลขผู้เสียภาษี", kind: "text" },
  lessor_name: { label: "ชื่อผู้ให้เช่า", kind: "text" },
  bank_account: { label: "บัญชีรับเงิน", kind: "text" },
  payment_instructions: { label: "ช่องทางชำระเงิน", kind: "text" },
  vat_enabled: { label: "ใช้ VAT", kind: "bool" },
  late_fee_per_day: { label: "ค่าปรับจ่ายช้าต่อวัน", kind: "money" },
  overstay_fee_per_day: { label: "ค่าปรับอยู่เกินต่อวัน", kind: "money" },
  rent_due_day: { label: "ชำระภายในวันที่", kind: "number" },
  reclaim_day: { label: "วันที่ยึดคืน", kind: "number" },
  bill_cycle_day: { label: "วันวางบิลประจำเดือน", kind: "number" },
  payment_due_days: { label: "ชำระภายใน (วัน)", kind: "number" },
  deposit_months: { label: "เงินประกัน (เดือน)", kind: "number" },
  due_soon_days: { label: "เตือนก่อนครบกำหนด (วัน)", kind: "number" },
  expiring_soon_days: { label: "เตือนสัญญาใกล้หมด (วัน)", kind: "number" },
  water_rate: { label: "ค่าน้ำต่อหน่วย", kind: "money" },
  water_min: { label: "ค่าน้ำขั้นต่ำ", kind: "money" },
  electric_rate: { label: "ค่าไฟต่อหน่วย", kind: "money" },
  electric_min: { label: "ค่าไฟขั้นต่ำ", kind: "money" },
  invoice_prefix: { label: "ตัวย่อเลขบิล", kind: "text" },
  receipt_prefix: { label: "ตัวย่อเลขใบเสร็จ", kind: "text" },
  contract_prefix: { label: "ตัวย่อเลขสัญญา", kind: "text" },
  booking_prefix: { label: "ตัวย่อเลขการจอง", kind: "text" },
  size_label: { label: "ขนาด", kind: "text" },
};

/** ค่าสถานะ/ประเภท เป็นภาษาไทย ตามตาราง */
function enumText(table: string, key: string, v: string): string {
  const pick = (m: Record<string, string>) => m[v] ?? v;
  if (key === "status") {
    if (table === "invoices") return pick(INVOICE_STATUS_LABEL);
    if (table === "contracts") return pick(CONTRACT_STATUS_LABEL);
    if (table === "bookings") return pick(BOOKING_STATUS_LABEL);
  }
  if (key === "method") return table === "expenses" ? pick(EXPENSE_METHOD_LABEL) : pick(PAYMENT_METHOD_LABEL);
  if (key === "item_type") return pick(ITEM_TYPE_LABEL);
  if (key === "txn_type") return pick(DEPOSIT_TXN_LABEL);
  if (key === "billing_cycle") return pick(BILLING_CYCLE_LABEL);
  if (key === "rate_period") return pick({ ...RATE_PERIOD_LABEL, hour: "ต่อชั่วโมง (เลิกใช้แล้ว)" });
  if (key === "kind") return pick({ water: "น้ำ", electric: "ไฟ", parking: "ที่จอดรถ", storage: "ห้องเก็บของ", room: "ห้อง" });
  if (key === "role") return pick({ owner: "เจ้าของ", staff: "พนักงาน" });
  return v;
}

/** ชื่อของรหัสอ้างอิง (ห้อง ผู้เช่า บิล สัญญา สาขา) */
export type RefNames = Map<string, string>;

/** รหัสอ้างอิงทั้งหมดในหน้านี้ เพื่อดึงชื่อมาแสดงแทนรหัสยาวๆ */
export function refIds(rows: AuditLog[]): Record<"units" | "tenants" | "invoices" | "contracts" | "branches", string[]> {
  const out = { units: new Set<string>(), tenants: new Set<string>(), invoices: new Set<string>(), contracts: new Set<string>(), branches: new Set<string>() };
  const add = (set: Set<string>, v: unknown) => typeof v === "string" && v && set.add(v);
  for (const l of rows) {
    for (const d of [l.old_data, l.new_data]) {
      if (!d) continue;
      add(out.units, d.unit_id);
      add(out.tenants, d.tenant_id);
      add(out.invoices, d.invoice_id);
      add(out.contracts, d.contract_id);
      add(out.branches, d.branch_id);
    }
    // แถวของตารางนั้นเอง (เช่น ห้องที่ถูกลบ) ใช้ชื่อจากข้อมูลในแถวอยู่แล้ว
  }
  return {
    units: [...out.units],
    tenants: [...out.tenants],
    invoices: [...out.invoices],
    contracts: [...out.contracts],
    branches: [...out.branches],
  };
}

function isNum(v: unknown) {
  return v !== null && v !== "" && !Number.isNaN(Number(v));
}

/** ค่าหนึ่งช่อง → ข้อความภาษาไทย */
export function fieldText(table: string, key: string, v: unknown, refs: RefNames): string {
  if (v === null || v === undefined || v === "") return "–";
  const f = FIELDS[key];
  const kind = f?.kind ?? "text";
  if (typeof v === "boolean" || kind === "bool") return v === true || v === "true" ? "ใช่" : "ไม่";
  switch (kind) {
    case "money":
      return isNum(v) ? `${money(v as number)} บาท` : String(v);
    case "number":
      return isNum(v) ? num(v as number) : String(v);
    case "percent":
      return isNum(v) ? `${num(v as number)}%` : String(v);
    case "date":
      return typeof v === "string" ? thDate(v.slice(0, 10)) : String(v);
    case "datetime":
      return typeof v === "string" ? thDateTime(v) : String(v);
    case "ref":
      return refs.get(String(v)) ?? "(ลบไปแล้ว)";
    case "enum":
      return enumText(table, key, String(v));
    default: {
      const s = typeof v === "object" ? "(ข้อความยาว)" : String(v).replace(/\s+/g, " ");
      return s.length > 60 ? `${s.slice(0, 60)}…` : s;
    }
  }
}

/** ชื่อเรื่องที่อ่านเข้าใจของรายการ เช่น เลขบิล รหัสห้อง ชื่อผู้เช่า */
export function recordName(l: AuditLog, refs: RefNames): string {
  const d = (l.new_data ?? l.old_data ?? {}) as Record<string, unknown>;
  const ref = (k: string) => (typeof d[k] === "string" ? refs.get(d[k] as string) : undefined);
  switch (l.table_name) {
    case "meter_readings": {
      const kind = d.kind === "water" ? "มิเตอร์น้ำ" : d.kind === "electric" ? "มิเตอร์ไฟ" : "มิเตอร์";
      return [ref("unit_id") && `ห้อง ${ref("unit_id")}`, kind].filter(Boolean).join(" · ");
    }
    case "invoice_items":
      return [d.description, ref("invoice_id")].filter(Boolean).join(" · ");
    case "deposit_transactions":
      return [enumText(l.table_name, "txn_type", String(d.txn_type ?? "")), ref("contract_id")].filter(Boolean).join(" · ");
    case "expenses":
      return [d.category, isNum(d.amount) && `${money(d.amount as number)} บาท`].filter(Boolean).join(" · ");
    case "contracts":
      return [d.contract_no, ref("unit_id") && `ห้อง ${ref("unit_id")}`].filter(Boolean).join(" · ");
    case "bookings":
      return [d.booking_no, ref("unit_id")].filter(Boolean).join(" · ");
    case "staff_members": {
      const data = d.data as Record<string, unknown> | null;
      return String(data?.name ?? data?.full_name ?? "");
    }
    case "settings":
      return "";
  }
  const v = d.invoice_no ?? d.receipt_no ?? d.contract_no ?? d.booking_no ?? d.full_name ?? d.display_name ?? d.name ?? d.code;
  return v ? String(v) : "";
}

/** ช่องที่เปลี่ยน (เฉพาะช่องที่มีชื่อภาษาไทย) */
export function auditChanges(l: AuditLog, refs: RefNames) {
  if (l.action !== "update" || !l.old_data || !l.new_data) return { list: [], hidden: 0 };
  const o = l.old_data;
  const n = l.new_data;
  const keys = Object.keys(n).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  const shown = keys.filter((k) => FIELDS[k]);
  return {
    list: shown.map((k) => ({
      key: k,
      label: FIELDS[k].label,
      from: fieldText(l.table_name, k, o[k], refs),
      to: fieldText(l.table_name, k, n[k], refs),
    })),
    // ช่องข้อมูลระบบที่เปลี่ยน (เวลาแก้ไข รหัสภายใน ฯลฯ) ไม่ต้องแสดง
    hidden: keys.length - shown.length,
  };
}

/** สรุปสั้นๆ ตอนเพิ่ม/ลบ เช่น "ไฟ 3,362.8" หรือ "1,978.80 บาท · เงินสด" */
export function auditSummary(l: AuditLog, refs: RefNames): string {
  if (l.action === "update") return "";
  const d = (l.new_data ?? l.old_data ?? {}) as Record<string, unknown>;
  const t = l.table_name;
  const f = (k: string) => (d[k] === null || d[k] === undefined || d[k] === "" ? null : fieldText(t, k, d[k], refs));
  const parts: (string | null)[] = (() => {
    switch (t) {
      case "meter_readings":
        return [f("value") && `เลข ${f("value")}`, f("read_on") && `จดวันที่ ${f("read_on")}`];
      case "payments":
        return [f("amount"), f("method"), f("invoice_id") && `บิล ${f("invoice_id")}`];
      case "invoices":
        return [f("total") && `ยอด ${f("total")}`, f("due_date") && `ครบกำหนด ${f("due_date")}`];
      case "invoice_items":
        return [f("amount")];
      case "deposit_transactions":
        return [f("amount")];
      case "contracts":
        return [f("tenant_id"), f("monthly_rent") && `ค่าเช่า ${f("monthly_rent")}`];
      case "bookings":
        return [f("tenant_id"), f("start_at") && `เริ่ม ${f("start_at")}`];
      case "expenses":
        return [f("paid_on") && `จ่ายวันที่ ${f("paid_on")}`, f("method")];
      case "tenants":
        return [f("phone")];
      case "app_users":
        return [f("role")];
      default:
        return [];
    }
  })();
  return parts.filter(Boolean).join(" · ");
}
