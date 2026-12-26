/**
 * ข้อมูลสมมติของโหมดทดลอง (ชื่อคน เบอร์ ที่อยู่ ไม่ใช่ของจริง)
 * สร้างใหม่ตามวันที่วันนี้ทุกครั้ง: มีบิลค้าง เลยกำหนด ถึงวันวางบิล และสัญญาใกล้หมด ให้เห็นทุกสถานะ
 * ตาราง (tables) เหมือนในฐานข้อมูล และมุมมอง (v_*) คำนวณจากตารางแบบเดียวกับ SQL view
 */
import { DEMO_USER } from "./mode";

type Row = Record<string, unknown>;

/* ===== วันที่ (YYYY-MM-DD ตามเวลาไทย) ===== */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => {
  const x = d(s);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
};
const addMonths = (s: string, n: number) => {
  const x = d(s);
  const day = x.getUTCDate();
  const t = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return iso(t);
};
const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / 86400000);
const ts = (s: string) => `${s}T09:00:00+07:00`;
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** "2026-03-08" → "8 มี.ค. 2569" */
const thd = (s: string) => `${Number(s.slice(8, 10))} ${TH_MONTHS[Number(s.slice(5, 7)) - 1]} ${Number(s.slice(0, 4)) + 543}`;

/* ===== ตัวเลขสุ่มแบบคงที่ (ทุกครั้งได้ข้อมูลชุดเดิม) ===== */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const uid = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** เลขบัตรสมมติของโหมดทดลอง: ขึ้นต้น 0 จึงไม่ใช่เลขบัตรของบุคคลจริง แต่หลักตรวจสอบถูกต้อง */
const demoThaiId = (n: number) => {
  const s = `0${String(100000000000 + n * 7919).slice(-11)}`;
  const sum = [...s].reduce((a, c, i) => a + Number(c) * (13 - i), 0);
  return s + ((11 - (sum % 11)) % 10);
};

const FIRST = ["สมชาย", "วิไล", "ประเสริฐ", "มาลี", "อนุชา", "กนกวรรณ", "ธนพล", "สุดารัตน์", "ณัฐพล", "พิมพ์ชนก", "ชยพล", "อรุณี", "วีระ", "จันทร์เพ็ญ", "ศักดิ์ชัย", "ปวีณา", "กิตติ", "รัตนา", "ภานุ", "นงลักษณ์", "สุรเชษฐ์", "ศิริพร", "เอกชัย", "ดวงใจ", "วรวุฒิ"];
const LAST = ["ใจดี", "มีสุข", "ทองดี", "ศรีสวัสดิ์", "บุญมา", "แสงทอง", "รุ่งเรือง", "สายใจ", "พูลผล", "วงศ์ดี"];
const COMPANIES = ["บริษัท ตัวอย่างโลจิสติกส์ จำกัด", "ร้านเครื่องเขียนตัวอย่าง", "บริษัท ทดลองการค้า จำกัด"];

export type DemoDb = Record<string, Row[]>;

let cache: { day: string; db: DemoDb } | null = null;

/** ข้อมูลทั้งหมด (สร้างครั้งเดียวต่อวัน) */
export function demoDb(): DemoDb {
  const t = today();
  if (cache?.day === t) return cache.db;
  cache = { day: t, db: build(t) };
  return cache.db;
}

function build(t: string): DemoDb {
  const r = rng(20261130);
  const settings: Row = {
    id: 1,
    business_name: "Kepz ตัวอย่าง (โหมดทดลอง)",
    business_address: "99/9 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพฯ 10000",
    business_phone: "02-000-0000",
    business_email: null,
    tax_id: null,
    vat_enabled: false,
    vat_rate: 7,
    vat_inclusive: false,
    invoice_prefix: "INV",
    receipt_prefix: "RC",
    contract_prefix: "CT",
    payment_instructions: "ธนาคารตัวอย่าง 000-0-00000-0 ชื่อบัญชี Kepz ตัวอย่าง",
    contract_terms: null,
    due_soon_days: 5,
    expiring_soon_days: 30,
    lessor_name: "Kepz ตัวอย่าง",
    bank_account: "ธนาคารตัวอย่าง 000-0-00000-0\nชื่อบัญชี Kepz ตัวอย่าง\nพร้อมเพย์ 000-000-0000",
    rent_due_day: 5,
    late_fee_per_day: 50,
    reclaim_day: 15,
    overstay_fee_per_day: 100,
    contract_template_storage: null,
    contract_template_parking: null,
    deposit_months: 1,
    // 0028: ตัดรอบตามวันเริ่มสัญญา · จ่ายภายในวันที่ 5 · ห้องเก็บของไม่คิดค่าน้ำไฟ
    bill_cycle_day: null,
    payment_due_days: null,
    water_rate: null,
    water_min: null,
    electric_rate: null,
    electric_min: null,
  };

  const unit_types: Row[] = [
    { code: "S", name: "ห้องเก็บของเล็ก", kind: "storage", size_label: "1.5 × 1 ม.", code_prefix: "S", default_monthly_price: 1600, sort_order: 1 },
    { code: "M", name: "ห้องเก็บของกลาง", kind: "storage", size_label: "2 × 2 ม.", code_prefix: "M", default_monthly_price: 2500, sort_order: 2 },
    { code: "L", name: "ห้องเก็บของใหญ่", kind: "storage", size_label: "3 × 3 ม.", code_prefix: "L", default_monthly_price: 3900, sort_order: 3 },
    { code: "PARKING", name: "ที่จอดรถ", kind: "parking", size_label: null, code_prefix: "P", default_monthly_price: 1500, sort_order: 4 },
    // เช่าระยะสั้น (สาขาแรกเท่านั้น)
    { code: "DRESS", name: "ชุดราตรี", kind: "storage", size_label: null, code_prefix: "D", default_monthly_price: 800, sort_order: 5, rate_period: "day", default_deposit: 1500, late_fee: 300 },
    { code: "CAM", name: "กล้องถ่ายรูป", kind: "storage", size_label: null, code_prefix: "C", default_monthly_price: 300, sort_order: 6, rate_period: "day", default_deposit: 3000, late_fee: 200 },
    // สถานที่รายวัน: แผงตลาด เก็บค่าเช่ารายวัน (สาขาแรกเท่านั้น)
    { code: "STALL", name: "แผงขายของ", kind: "storage", size_label: "2 × 2 ม.", code_prefix: "K", default_monthly_price: 250, sort_order: 7, rate_period: "day", category: "market" },
    // รถ: ต้องแนบใบขับขี่ (รายวัน = จอง · รายเดือน = สัญญา)
    { code: "MOTO", name: "มอเตอร์ไซค์ 125", kind: "storage", size_label: null, code_prefix: "B", default_monthly_price: 250, sort_order: 8, rate_period: "day", default_deposit: 2000, late_fee: 250, category: "vehicle" },
    { code: "CAR", name: "รถเก๋ง", kind: "storage", size_label: null, code_prefix: "V", default_monthly_price: 12000, sort_order: 9, category: "vehicle" },
    // หมวดอื่นๆ: ไม่ใช่ทั้งสถานที่และสิ่งของ ใช้งานเหมือนสิ่งของ (จอง)
    { code: "BOOTH", name: "ตู้ถ่ายรูป", kind: "storage", size_label: null, code_prefix: "X", default_monthly_price: 1500, sort_order: 10, rate_period: "day", default_deposit: 2000, late_fee: 300, category: "misc" },
  ];
  const CAT: Record<string, string> = { PARKING: "parking", DRESS: "clothing", CAM: "equipment" };
  for (const ut of unit_types) {
    ut.category ??= CAT[ut.code as string] ?? "storage";
    ut.rate_period ??= "month";
    ut.default_deposit ??= 0;
    ut.late_fee ??= 0;
  }
  const typeOf = (code: string) => unit_types.find((x) => x.code === code)!;

  const branchNames = ["สาขาพระราม 2", "สาขาบางนา", "สาขารังสิต"];
  const branches: Row[] = branchNames.map((name, i) => ({
    id: uid("b0000001", i + 1),
    name,
    address: `${10 + i}/1 ถนนตัวอย่าง ${name.replace("สาขา", "")} กรุงเทพฯ`,
    phone: `02-000-00${10 + i}`,
    note: null,
    is_active: true,
    created_at: ts(addMonths(t, -18)),
    lessor_name: null,
    bank_account: null,
    rent_due_day: null,
    late_fee_per_day: null,
    reclaim_day: null,
    overstay_fee_per_day: null,
    photo_path: null,
  }));

  // ห้องต่อสาขา: S 8 · M 6 · L 3 · ที่จอด 6
  const units: Row[] = [];
  const layout: [string, number][] = [
    ["S", 8],
    ["M", 6],
    ["L", 3],
    ["PARKING", 6],
  ];
  let un = 0;
  branches.forEach((b, bi) => {
    for (const [code, n] of layout) {
      for (let k = 1; k <= n; k++) {
        un++;
        units.push({
          id: uid("u0000001", un),
          branch_id: b.id,
          unit_type_code: code,
          code: `${typeOf(code).code_prefix}${String(k).padStart(2, "0")}`,
          monthly_price: null,
          deposit: null,
          late_fee: null,
          is_maintenance: bi === 1 && code === "M" && k === 6,
          is_active: true,
          note: null,
          created_at: ts(addMonths(t, -18)),
        });
      }
    }
  });

  // ลูกค้าจริงตั้งรหัสเป็นข้อความยาวได้ (รุ่น + ทะเบียน): มีตัวอย่างไว้ตรวจว่าหน้าจอไม่ล้น
  const LONG_CODE: Record<string, string> = { C02: "CAM-02", B03: "BIKE ทะเบียน กข1234", V02: "VIOS ทะเบียน กก5678" };
  const plain = (code: string, k: number) => `${typeOf(code).code_prefix}${String(k).padStart(2, "0")}`;
  // รายการเช่ารายวันในสาขาแรก
  for (const [code, n] of [["DRESS", 6], ["CAM", 3], ["STALL", 12], ["MOTO", 3], ["CAR", 3], ["BOOTH", 2]] as [string, number][]) {
    for (let k = 1; k <= n; k++) {
      un++;
      units.push({
        id: uid("u0000001", un),
        branch_id: branches[0].id,
        unit_type_code: code,
        code: LONG_CODE[plain(code, k)] ?? plain(code, k),
        monthly_price: null,
        // ชิ้นหนึ่งตั้งมัดจำและค่าปรับเอง ที่เหลือใช้ของแบบ (0045)
        deposit: code === "MOTO" && k === 3 ? 3000 : null,
        late_fee: code === "MOTO" && k === 3 ? 400 : null,
        is_maintenance: false,
        is_active: true,
        note: null,
        created_at: ts(addMonths(t, -2)),
      });
    }
  }

  const tenants: Row[] = [];
  const contracts: Row[] = [];
  const invoices: Row[] = [];
  const invoice_items: Row[] = [];
  const payments: Row[] = [];
  let tn = 0;
  let cn = 0;
  let inv = 0;
  let pay = 0;
  let item = 0;

  const newTenant = (branchId: string) => {
    tn++;
    const company = tn % 11 === 0;
    const name = company ? COMPANIES[tn % COMPANIES.length] : `คุณ${FIRST[(tn * 7) % FIRST.length]} ${LAST[(tn * 3) % LAST.length]}`;
    const row = {
      id: uid("t0000001", tn),
      tenant_type: company ? "company" : "individual",
      full_name: name,
      phone: `08${(tn % 9) + 1}-000-${String(1000 + tn).slice(-4)}`,
      email: null,
      line_id: tn % 3 === 0 ? `demo.tenant${tn}` : null,
      // เลขสมมติ (ขึ้นต้น 0 = ไม่ใช่เลขบัตรของบุคคลจริง) · บางรายยังไม่ได้กรอก แบบผู้เช่าเก่า
      id_number: tn % 5 === 0 ? null : demoThaiId(tn),
      id_card_path: tn % 5 === 0 || tn % 5 === 3 ? null : `demo/${tn}.jpg`,
      // ใบขับขี่: บางรายมี บางรายหมดอายุแล้ว
      license_path: tn % 4 === 1 || tn % 4 === 2 ? `demo/license-${tn}.jpg` : null,
      license_expires_on: tn % 4 === 1 ? addMonths(t, 20) : tn % 4 === 2 ? addMonths(t, -2) : null,
      address: `${tn}/${(tn % 9) + 1} หมู่บ้านตัวอย่าง ถนนตัวอย่าง`,
      emergency_contact_name: tn % 3 === 0 ? `คุณ${FIRST[(tn * 5) % FIRST.length]}` : null,
      emergency_contact_phone: tn % 3 === 0 ? `08${(tn % 9) + 1}-000-${String(5000 + tn).slice(-4)}` : null,
      note: null,
      created_at: ts(addMonths(t, -14)),
      branch_id: branchId,
    };
    tenants.push(row);
    return row;
  };

  // ห้องที่มีผู้เช่า ~75% · บางสัญญาใกล้หมด บางห้องค้างจ่าย บางห้องถึงวันวางบิล
  units.forEach((u, i) => {
    if (u.is_maintenance) return;
    // ของเช่ารายวันใช้การจอง ไม่มีสัญญารายเดือน
    if (typeOf(u.unit_type_code as string).rate_period === "day") return;
    const roll = r();
    // V03 ว่างเสมอ: ลองทำสัญญาเช่ารถได้
    if (roll > 0.76 || u.code === "V03") return;
    const tenant = newTenant(u.branch_id as string);
    cn++;
    const ageMonths = 2 + Math.floor(r() * 8); // เริ่มเช่ามาแล้ว 2–9 เดือน
    const start = addMonths(addDays(t, -Math.floor(r() * 25)), -ageMonths);
    const expiringSoon = i % 16 === 4;
    const end = expiringSoon ? addDays(t, 6 + (i % 20)) : addDays(addMonths(start, 12), -1);
    const type = typeOf(u.unit_type_code as string);
    const rent = Number(type.default_monthly_price) + (i % 4 === 0 ? 100 : 0);
    const c = {
      id: uid("c0000001", cn),
      contract_no: `CT2569-${String(cn).padStart(4, "0")}`,
      unit_id: u.id,
      tenant_id: tenant.id,
      start_date: start,
      end_date: end,
      billing_cycle: "monthly",
      monthly_rent: rent,
      deposit_amount: rent,
      status: "active",
      ended_on: null,
      end_reason: null,
      note: null,
      purpose: type.kind === "parking" ? `กข ${1000 + cn} กรุงเทพมหานคร` : type.category === "vehicle" ? "ใช้งานส่วนตัว" : "เฟอร์นิเจอร์และของใช้ในบ้าน",
      bill_date: null,
      cycle_day: null,
      created_at: ts(start),
    };
    contracts.push(c);

    // ใบวางบิลรายเดือนตั้งแต่เริ่มสัญญาจนถึงรอบปัจจุบัน
    const skipCurrent = i % 11 === 2; // ยังไม่ออกบิลรอบนี้ = ถึงวันวางบิล
    const overdue = i % 12 === 3; // รอบที่แล้วยังไม่จ่าย = ค้างชำระเกินกำหนด
    const pendingNow = i % 5 === 1; // รอบนี้ออกแล้ว ยังไม่ถึงกำหนด
    let ps = start;
    let k = 0;
    while (ps <= t && ps <= end) {
      const pe = addDays(addMonths(ps, 1), -1);
      const isCurrent = addMonths(ps, 1) > t;
      if (isCurrent && skipCurrent) break;
      inv++;
      k++;
      const issue = addDays(ps, -3);
      const due = addDays(ps, 5);
      const items = [{ type: "rent", desc: `ค่าเช่า ${u.code} (${thd(ps)} – ${thd(pe)})`, amt: rent }];
      if (k === 1) items.push({ type: "deposit", desc: "เงินประกัน", amt: rent });
      const total = items.reduce((a, x) => a + x.amt, 0);
      const invRow = {
        id: uid("i0000001", inv),
        invoice_no: `INV2569-${String(inv).padStart(4, "0")}`,
        contract_id: c.id,
        period_start: ps,
        period_end: pe,
        issue_date: issue,
        due_date: due,
        subtotal: total,
        vat_rate: 0,
        vat_inclusive: false,
        vat_amount: 0,
        wht_rate: 0,
        wht_amount: 0,
        total,
        status: "unpaid",
        note: k === 1 ? "ค่าเช่าล่วงหน้างวดแรกและเงินประกัน" : null,
        void_reason: null,
        voided_at: null,
        created_at: ts(issue),
      };
      invoices.push(invRow);
      items.forEach((x, j) => {
        item++;
        invoice_items.push({
          id: uid("x0000001", item),
          invoice_id: invRow.id,
          sort_order: j,
          item_type: x.type,
          description: x.desc,
          quantity: 1,
          unit_price: x.amt,
          amount: x.amt,
        });
      });
      const lastPeriod = addMonths(ps, 2) > t;
      const leaveUnpaid = (isCurrent && (pendingNow || due >= t)) || (lastPeriod && !isCurrent && overdue);
      if (!leaveUnpaid && due <= addDays(t, 30)) {
        pay++;
        const paidOn = addDays(ps, Math.floor(r() * 6));
        payments.push({
          id: uid("p0000001", pay),
          receipt_no: `RC2569-${String(pay).padStart(4, "0")}`,
          invoice_id: invRow.id,
          paid_on: paidOn > t ? t : paidOn,
          amount: total,
          method: "transfer",
          reference: null,
          slip_path: null,
          note: null,
          is_void: false,
          void_reason: null,
          voided_at: null,
          created_at: ts(paidOn > t ? t : paidOn),
        });
      }
      ps = addMonths(ps, 1);
    }
  });

  // สัญญาที่สิ้นสุดไปแล้ว (มีประวัติ)
  for (let k = 0; k < 4; k++) {
    const u = units[(k * 17 + 5) % units.length];
    const tenant = newTenant(u.branch_id as string);
    cn++;
    const start = addMonths(t, -16 + k);
    contracts.push({
      id: uid("c0000001", cn),
      contract_no: `CT2569-${String(cn).padStart(4, "0")}`,
      unit_id: u.id,
      tenant_id: tenant.id,
      start_date: start,
      end_date: addDays(addMonths(start, 6), -1),
      billing_cycle: "monthly",
      monthly_rent: Number(typeOf(u.unit_type_code as string).default_monthly_price),
      deposit_amount: 0,
      status: "ended",
      ended_on: addDays(addMonths(start, 6), -1),
      end_reason: "ครบสัญญา",
      note: null,
      purpose: null,
      bill_date: null,
      cycle_day: null,
      created_at: ts(start),
    });
  }

  // ผังสถานที่ (ผังเป็นของสาขา หมวดเป็นตัวกรอง): สาขาแรก = ห้องเก็บของ + ที่จอดรถ อยู่ในผัง "ชั้น 1" เดียวกัน
  // สาขาอื่น = ที่จอดอยู่ผัง "ลานจอดรถ" แยก (ผังเดิมที่เคยแยกตามหมวดก็ยังใช้ได้ เป็นอีกโซนของสาขา)
  const floor_plans: Row[] = [];
  const unit_placements: Row[] = [];
  const plan_objects: Row[] = [];
  branches.forEach((b, bi) => {
    const mixed = bi === 0;
    const fp = { id: uid("f0000001", bi + 1), branch_id: b.id, name: "ชั้น 1", cols: 30, rows: 14, sort_order: 0, category: mixed ? null : "storage", created_at: ts(addMonths(t, -12)) };
    const pk = { id: uid("f0000002", bi + 1), branch_id: b.id, name: "ลานจอดรถ", cols: 12, rows: 14, sort_order: 1, category: "parking", created_at: ts(addMonths(t, -12)) };
    floor_plans.push(...(mixed ? [fp] : [fp, pk]));
    const bu = units.filter((u) => u.branch_id === b.id);
    let maxX = 0;
    const place = (u: Row, x: number, y: number, w: number, h: number) => {
      const parking = u.unit_type_code === "PARKING";
      if (!parking) maxX = Math.max(maxX, x + w);
      unit_placements.push({ unit_id: u.id, floor_plan_id: parking && !mixed ? pk.id : fp.id, x, y, w, h, shape: "rect", color: null });
    };
    let x = 1;
    for (const u of bu.filter((u) => u.unit_type_code === "S")) {
      place(u, x, 1, 3, 3);
      x += 3;
    }
    x = 1;
    for (const u of bu.filter((u) => u.unit_type_code === "M")) {
      place(u, x, 7, 4, 4);
      x += 4;
    }
    for (const u of bu.filter((u) => u.unit_type_code === "L")) {
      place(u, x, 7, 5, 4);
      x += 5;
    }
    // ที่จอด: ผังรวม = แถวช่องจอดถัดจากห้อง (เว้นทางรถ 2 ช่อง) · ผังแยก = เรียงจากซ้าย
    const px = mixed ? maxX + 2 : 1;
    if (mixed) fp.cols = Math.max(fp.cols, px + 4);
    let y = 1;
    for (const u of bu.filter((u) => u.unit_type_code === "PARKING")) {
      place(u, px, y, 3, 2);
      y += 2;
    }
    plan_objects.push(
      { id: uid("o0000001", bi * 2 + 1), floor_plan_id: fp.id, label: "ทางเดิน", shape: "rect", color: "none", x: 1, y: 4, w: 24, h: 3 },
      { id: uid("o0000001", bi * 2 + 2), floor_plan_id: fp.id, label: "ทางเข้า", shape: "rect", color: "yellow", x: 1, y: 12, w: 4, h: 2 },
    );
  });

  const app_users: Row[] = [
    { user_id: DEMO_USER.id, email: DEMO_USER.email, display_name: DEMO_USER.display_name, role: "owner", is_active: true, created_at: ts(addMonths(t, -18)) },
    { user_id: uid("a0000001", 2), email: "staff@demo.kepz", display_name: "พนักงาน (ทดลอง)", role: "staff", is_active: true, created_at: ts(addMonths(t, -6)) },
  ];

  const bookings = demoBookings(units, tenants);
  const booking_payments = demoBookingPayments(bookings);
  const { expense_plans, expenses } = demoExpenses(t, branches, units);

  // ค่าเช่ารายวันของแผงตลาด: วันนี้เก็บไปแล้วบางแผง · ย้อนหลัง 20 วัน
  const VENDORS = ["ป้าแดง ขายผลไม้", "ลุงชัย ขายผัก", "พี่นก ขนมไทย", "น้องเมย์ เสื้อผ้ามือสอง", "เจ๊หมวย ลูกชิ้นทอด", "พี่ต้น น้ำปั่น", "ยายบุญ ดอกไม้", "พี่โอ๋ ของเล่น"];
  const stalls = units.filter((u) => u.unit_type_code === "STALL");
  const daily_fees: Row[] = [];
  let dn = 0;
  for (let back = 20; back >= 0; back--) {
    const day = addDays(t, -back);
    stalls.forEach((u, i) => {
      // วันนี้: เก็บไปแล้ว 5 แผงแรก · วันก่อน: มีคนเช่าราว 70%
      if (back === 0 ? i >= 5 : r() > 0.7) return;
      dn++;
      daily_fees.push({
        id: uid("d0000001", dn),
        receipt_no: `RC2569-${String(5000 + dn).padStart(4, "0")}`,
        unit_id: u.id,
        branch_id: u.branch_id,
        fee_date: day,
        payer_name: VENDORS[(i + back) % VENDORS.length],
        payer_phone: null,
        amount: 250,
        method: (i + back) % 3 === 0 ? "transfer" : "cash",
        note: null,
        is_void: false,
        void_reason: null,
        voided_at: null,
        created_at: `${day}T07:${String(10 + (i % 40)).padStart(2, "0")}:00+07:00`,
      });
    });
  }

  // มิเตอร์: คิดค่าน้ำไฟเฉพาะสาขารังสิต (อีก 2 สาขาไม่คิด) · 2 ห้องมีเลขที่ออกบิลไปแล้วเดือนก่อน
  Object.assign(branches[2], { water_rate: 18, water_min: 0, electric_rate: 8, electric_min: 0 });
  const v_meter_readings: Row[] = [58, 52].flatMap((n) =>
    (["water", "electric"] as const).map((kind, i) => ({
      id: uid("r0000001", n * 10 + i),
      unit_id: uid("u0000001", n),
      kind,
      read_on: addDays(t, -30),
      value: kind === "water" ? 118 : 2340,
      invoice_id: null,
      billed: true,
    })),
  );

  const db: DemoDb = {
    daily_fees,
    bookings,
    booking_payments,
    expense_plans,
    expenses,
    settings: [settings],
    contract_templates: [],
    late_fee_charges: [],
    doc_watermark: [{ id: 1, image: null, enabled: false, opacity: 10, size: 60, pos_x: 50, pos_y: 50, show_header: false }],
    unit_types,
    branches,
    branch_unit_types: [],
    units,
    tenants,
    contracts,
    contract_renewals: [],
    v_meter_readings,
    deposit_transactions: [],
    invoices,
    invoice_items,
    payments,
    floor_plans,
    unit_placements,
    plan_objects,
    app_users,
    audit_logs: [],
  };
  addViews(db, t, settings);
  return db;
}

/* ===== มุมมอง (คำนวณแบบเดียวกับ SQL view) ===== */
function addViews(db: DemoDb, t: string, settings: Row) {
  const by = <T extends Row>(rows: T[], key = "id") => new Map(rows.map((x) => [x[key] as string, x]));
  const branches = by(db.branches);
  const types = by(db.unit_types, "code");
  const units = by(db.units);
  const tenants = by(db.tenants);
  const expDays = Number(settings.expiring_soon_days);

  const paidBy = new Map<string, number>();
  for (const p of db.payments) if (!p.is_void) paidBy.set(p.invoice_id as string, (paidBy.get(p.invoice_id as string) ?? 0) + Number(p.amount));
  for (const i of db.invoices) {
    const paid = paidBy.get(i.id as string) ?? 0;
    i.status = i.status === "void" ? "void" : paid >= Number(i.total) ? "paid" : paid > 0 ? "partial" : "unpaid";
  }

  db.v_contracts = db.contracts.map((c) => {
    const u = units.get(c.unit_id as string)!;
    const ty = types.get(u.unit_type_code as string)!;
    const b = branches.get(u.branch_id as string)!;
    const tn = tenants.get(c.tenant_id as string)!;
    const invs = db.invoices.filter((i) => i.contract_id === c.id && i.status !== "void");
    const outstanding = invs.reduce((a, i) => a + Number(i.total) - (paidBy.get(i.id as string) ?? 0), 0);
    const depositPaid = invs.some((i) => i.status === "paid" && db.invoice_items.some((x) => x.invoice_id === i.id && x.item_type === "deposit"));
    return {
      ...c,
      unit_code: u.code,
      unit_type_code: u.unit_type_code,
      unit_type_name: ty.name,
      branch_id: b.id,
      branch_name: b.name,
      tenant_name: tn.full_name,
      tenant_phone: tn.phone,
      deposit_balance: c.status === "active" && depositPaid ? Number(c.deposit_amount) : 0,
      is_expiring: c.status === "active" && daysBetween(t, c.end_date as string) <= expDays,
      outstanding,
    };
  });
  const contracts = by(db.v_contracts);

  db.v_invoices = db.invoices.map((i) => {
    const c = contracts.get(i.contract_id as string)!;
    const paid = paidBy.get(i.id as string) ?? 0;
    const open = i.status === "unpaid" || i.status === "partial";
    const late = open && (i.due_date as string) < t;
    return {
      ...i,
      paid_amount: paid,
      outstanding: i.status === "void" ? 0 : Number(i.total) - paid,
      is_overdue: late,
      days_overdue: late ? daysBetween(i.due_date as string, t) : 0,
      contract_no: c.contract_no,
      unit_id: c.unit_id,
      unit_code: c.unit_code,
      branch_id: c.branch_id,
      branch_name: c.branch_name,
      tenant_id: c.tenant_id,
      tenant_name: c.tenant_name,
      tenant_phone: c.tenant_phone,
    };
  });

  // ค่าปรับจ่ายช้าที่ยังไม่ได้คิด (แบบเดียวกับ v_late_fee_pending ใน 0028)
  db.v_late_fee_pending = db.v_invoices.flatMap((i) => {
    const active = contracts.get(i.contract_id as string)?.status === "active";
    if (!active || i.status === "void" || !db.invoice_items.some((x) => x.invoice_id === i.id && x.item_type === "rent")) return [];
    const paidOn = db.payments.filter((p) => p.invoice_id === i.id && !p.is_void).map((p) => p.paid_on as string).sort().at(-1);
    const late_until = i.status === "paid" ? (paidOn ?? t) : t;
    return late_until > (i.due_date as string)
      ? [{ invoice_id: i.id, invoice_no: i.invoice_no, contract_id: i.contract_id, due_date: i.due_date, status: i.status, late_from: i.due_date, late_until }]
      : [];
  });

  db.v_units = db.units.map((u) => {
    const ty = types.get(u.unit_type_code as string)!;
    const b = branches.get(u.branch_id as string)!;
    const c = db.v_contracts.find((x) => x.unit_id === u.id && x.status === "active");
    const status = !u.is_active ? "inactive" : c ? "occupied" : u.is_maintenance ? "maintenance" : "available";
    return {
      ...u,
      branch_name: b.name,
      unit_type_name: ty.name,
      kind: ty.kind,
      type_sort: ty.sort_order,
      effective_price: Number(u.monthly_price ?? ty.default_monthly_price),
      contract_id: c?.id ?? null,
      contract_no: c?.contract_no ?? null,
      contract_end_date: c?.end_date ?? null,
      contract_rent: c?.monthly_rent ?? null,
      tenant_id: c?.tenant_id ?? null,
      tenant_name: c?.tenant_name ?? null,
      tenant_phone: c?.tenant_phone ?? null,
      status,
      is_expiring: Boolean(c?.is_expiring),
    };
  });

  const now = Date.now();
  db.v_bookings = db.bookings.map((k) => {
    const u = units.get(k.unit_id as string)!;
    const tn = tenants.get(k.tenant_id as string)!;
    return {
      ...k,
      unit_code: u.code,
      branch_id: u.branch_id,
      branch_name: branches.get(u.branch_id as string)!.name,
      unit_type_name: types.get(u.unit_type_code as string)!.name,
      tenant_name: tn.full_name,
      tenant_phone: tn.phone,
      due_amount: Math.max(Number(k.rent_amount) + Number(k.deposit_amount) - Number(k.received_amount), 0),
      is_overdue: k.status === "out" && Date.parse(k.end_at as string) < now,
      is_late_pickup: k.status === "reserved" && Date.parse(k.start_at as string) < now,
    };
  });

  db.v_billing_due = db.v_contracts
    .filter((c) => c.status === "active")
    .flatMap((c) => {
      const p = nextBillingPeriod(db, c.id as string, t);
      if (!p) return [];
      return [
        {
          contract_id: c.id,
          contract_no: c.contract_no,
          unit_code: c.unit_code,
          branch_id: c.branch_id,
          branch_name: c.branch_name,
          tenant_name: c.tenant_name,
          tenant_phone: c.tenant_phone,
          billing_cycle: c.billing_cycle,
          monthly_rent: c.monthly_rent,
          end_date: c.end_date,
          ...p,
          is_due: p.period_start <= addDays(t, Number(settings.due_soon_days)),
          next_bill_date: null,
          cycle_day: null,
          start_date: c.start_date,
          unit_id: c.unit_id,
        },
      ];
    });
}

/** รอบบิลถัดไป (แบบเดียวกับฟังก์ชัน next_billing_period ในฐานข้อมูล แบบรายเดือน) */
export function nextBillingPeriod(db: DemoDb, contractId: string, t = today()) {
  const c = db.contracts.find((x) => x.id === contractId);
  if (!c) return null;
  const rentInv = db.invoices.filter(
    (i) => i.contract_id === c.id && i.status !== "void" && db.invoice_items.some((x) => x.invoice_id === i.id && x.item_type === "rent"),
  );
  const lastEnd = rentInv.map((i) => i.period_end as string).sort().pop();
  const start = lastEnd ? addDays(lastEnd, 1) : (c.start_date as string);
  if (start > (c.end_date as string)) return null;
  const end = addDays(addMonths(start, 1), -1);
  const period_end = end > (c.end_date as string) ? (c.end_date as string) : end;
  void t;
  return { period_start: start, period_end, months: 1, is_partial: period_end !== end };
}

/* ===== การรับ/คืนเงินของการจองทีละครั้ง (สลับโอน/เงินสด ให้เห็นการแยกวิธีรับเงิน) ===== */
function demoBookingPayments(bookings: Row[]): Row[] {
  const day = (iso: unknown) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso as string));
  const out: Row[] = [];
  let receipt = 0;
  const add = (k: Row, kind: string, amount: number, method: string, at: unknown) => {
    if (!(amount > 0)) return;
    // เลขใบเสร็จชุดเดียวกับใบเสร็จค่าเช่า (0035) · คืนเงินไม่มีใบเสร็จ
    const receipt_no = kind === "refund" ? null : `RC2569-${String(9000 + ++receipt).padStart(4, "0")}`;
    out.push({ id: uid("q0000001", out.length + 1), booking_id: k.id, kind, amount, method, paid_on: day(at), created_at: at, receipt_no });
  };
  bookings.forEach((k, i) => {
    add(k, "receive", Number(k.received_amount), i % 2 ? "cash" : "transfer", k.created_at);
    add(k, "extra", Number(k.extra_received), "cash", k.returned_at ?? k.updated_at);
    add(k, "refund", Number(k.refund_amount), "transfer", k.returned_at ?? k.cancelled_at ?? k.updated_at);
  });
  return out;
}

/* ===== การจองเช่าระยะสั้น: มีทุกสถานะ (คืนช้า ต้องส่งวันนี้ ต้องรับคืนวันนี้ จองล่วงหน้า คืนแล้ว ยกเลิก) ===== */
function demoBookings(units: Row[], tenants: Row[]): Row[] {
  const H = 3_600_000;
  const hourNow = Math.floor(Date.now() / H) * H;
  const at = (hours: number) => new Date(hourNow + hours * H).toISOString();
  const pick = (code: string) => units.find((u) => u.code === code)!.id;
  const base = {
    out_condition: null,
    out_photos: [],
    in_condition: null,
    in_photos: [],
    late_fee: 0,
    damage_fee: 0,
    refund_amount: 0,
    extra_received: 0,
    discount: 0,
    cancelled_at: null,
    cancel_reason: null,
    note: null,
    picked_up_at: null,
    returned_at: null,
  };
  const rows: [string, number, number, number, string, number, number, Partial<Row>][] = [
    // ชิ้น, เริ่ม(ชม.จากตอนนี้), จบ, ผู้เช่า, สถานะ, ค่าเช่า, รับแล้ว, อื่นๆ
    ["D01", -50, -2, 0, "out", 1600, 3100, { picked_up_at: at(-50), out_condition: "ครบชุด สภาพดี" }],
    ["D02", 1, 49, 1, "reserved", 1600, 1500, {}],
    ["D03", -46, 3, 2, "out", 1600, 3100, { picked_up_at: at(-46), out_condition: "ซิปด้านหลังฝืดเล็กน้อย" }],
    ["D04", 72, 120, 3, "reserved", 1440, 0, { discount: 160, note: "ขอไซซ์ M ส่งที่โรงแรม" }],
    ["C01", 26, 74, 4, "reserved", 600, 3600, {}],
    ["D05", -170, -122, 5, "returned", 1600, 3100, {
      picked_up_at: at(-170), returned_at: at(-110), out_condition: "ครบชุด", in_condition: "มีคราบไวน์ที่ชายกระโปรง",
      late_fee: 300, damage_fee: 500, refund_amount: 700,
    }],
    ["CAM-02", 30, 78, 6, "cancelled", 600, 600, { cancelled_at: at(-5), cancel_reason: "ผู้เช่าเลื่อนงาน", refund_amount: 600 }],
    ["B01", 3, 51, 8, "reserved", 500, 2500, {}],
    ["B02", 5, 29, 7, "reserved", 250, 0, {}],
    ["BIKE ทะเบียน กข1234", -170, -98, 9, "out", 750, 2750, { picked_up_at: at(-170), out_condition: "น้ำมันเต็มถัง มีรอยขีดข่วนด้านซ้าย" }],
    ["CAM-02", -300, -276, 4, "returned", 300, 3300, { picked_up_at: at(-300), returned_at: at(-277), in_condition: "ครบชุด", refund_amount: 3000 }],
  ];
  return rows.map(([code, s, e, ti, status, rent, received, extra], i) => {
    const isCam = code.startsWith("C");
    const isMoto = code.startsWith("B");
    return {
      ...base,
      id: uid("k0000001", i + 1),
      booking_no: `BK2569-${String(i + 1).padStart(4, "0")}`,
      unit_id: pick(code),
      tenant_id: tenants[ti].id,
      start_at: at(s),
      end_at: at(e),
      rate_period: "day",
      rate: isMoto ? 250 : isCam ? 300 : 800,
      rent_amount: rent,
      deposit_amount: isMoto ? 2000 : isCam ? 3000 : 1500,
      late_fee_rate: isMoto ? 250 : isCam ? 200 : 300,
      received_amount: received,
      status,
      created_at: at(Math.min(s, 0) - 24),
      updated_at: at(-1),
      ...extra,
    };
  });
}

/* ===== รายจ่าย: ค่าเช่าที่/ค่าดูแลรายเดือน (มีทั้งจ่ายแล้ว เลยกำหนด และยังไม่ถึงกำหนด) + ค่าไฟ ค่าน้ำ ค่าซ่อมรายห้อง ===== */
function demoExpenses(t: string, branches: Row[], units: Row[]) {
  const ym = t.slice(0, 7);
  const monthOf = (n: number) => addMonths(`${ym}-01`, n).slice(0, 7);
  const dayIn = (m: string, day: number) => {
    const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
    return `${m}-${String(Math.min(day, last)).padStart(2, "0")}`;
  };
  const [b1, b2, b3] = branches.map((b) => b.id as string);
  const unitOf = (branch: string, code: string) => units.find((u) => u.branch_id === branch && u.code === code)?.id ?? null;

  const plan = (n: number, branch_id: string, category: string, amount: number, day: number, note: string | null): Row => ({
    id: uid("e0000001", n),
    branch_id,
    unit_id: null,
    category,
    amount,
    day_of_month: day,
    start_month: `${monthOf(-12)}-01`,
    end_month: null,
    is_active: true,
    note,
  });
  const expense_plans: Row[] = [
    plan(1, b1, "ค่าเช่า", 25000, 5, "ค่าเช่าที่ดิน จ่ายเจ้าของที่"),
    plan(2, b2, "ค่าเช่า", 18000, 10, "ค่าเช่าอาคาร"),
    plan(3, b3, "ค่าเช่า", 15000, 1, "ค่าเช่าที่ดิน"),
    plan(4, b1, "ค่าดูแล", 3500, 25, "ค่าส่วนกลาง รปภ."),
    plan(5, b2, "ค่าอินเทอร์เน็ต", 899, 15, null),
  ];

  const expenses: Row[] = [];
  let n = 0;
  const add = (paid_on: string, branch_id: string, category: string, amount: number, extra: Partial<Row> = {}) => {
    if (paid_on > t) return;
    n++;
    expenses.push({
      id: uid("e1000001", n),
      branch_id,
      unit_id: null,
      category,
      amount,
      paid_on,
      method: "transfer",
      note: null,
      plan_id: null,
      period: null,
      created_at: ts(paid_on),
      ...extra,
    });
  };

  for (const k of [-3, -2, -1, 0]) {
    const m = monthOf(k);
    for (const p of expense_plans) {
      // เดือนนี้: สาขาแรกยังไม่ได้จ่ายค่าเช่า (เลยกำหนด) ให้เห็นการเตือน
      if (k === 0 && p.id === expense_plans[0].id) continue;
      add(dayIn(m, p.day_of_month as number), p.branch_id as string, p.category as string, p.amount as number, {
        plan_id: p.id,
        period: `${m}-01`,
        note: p.note,
      });
    }
    add(dayIn(m, 20), b1, "ค่าไฟ", 4200 + 150 * (k + 3), { note: "ไฟส่วนกลาง" });
    add(dayIn(m, 20), b2, "ค่าไฟ", 3100 + 120 * (k + 3), { note: "ไฟส่วนกลาง" });
    add(dayIn(m, 20), b3, "ค่าไฟ", 2600 + 90 * (k + 3));
    add(dayIn(m, 22), b1, "ค่าน้ำ", 650, { method: "cash" });
    add(dayIn(m, 2), b2, "ค่าทำความสะอาด", 1200, { method: "cash", note: "แม่บ้านรายเดือน" });
  }
  // ค่าซ่อมของห้องเฉพาะ (ใส่ห้อง)
  add(dayIn(monthOf(0), 3), b1, "ค่าซ่อม", 450, { unit_id: unitOf(b1, "S03"), method: "cash", note: "เปลี่ยนกุญแจ" });
  add(dayIn(monthOf(0), 1), b2, "ค่าซ่อม", 2800, { unit_id: unitOf(b2, "M02"), note: "ซ่อมประตูม้วน" });
  add(dayIn(monthOf(-1), 14), b1, "ค่าซ่อม", 1900, { unit_id: unitOf(b1, "L01"), note: "ทาสีใหม่ก่อนผู้เช่าเข้า" });
  add(dayIn(monthOf(-2), 9), b3, "ค่าดูแล", 800, { unit_id: unitOf(b3, "P02"), method: "cash", note: "ตีเส้นที่จอด" });
  return { expense_plans, expenses };
}
