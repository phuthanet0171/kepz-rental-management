import "server-only";
import { daysBetween, money } from "./format";
import { fetchAll } from "./data";
import { thaiError } from "./errors";
import { fmtMeter, METER_LABEL, type MeterKind, type Rates, usesMeter, utilityItem } from "./meter-calc";
import type { createClient } from "./supabase/server";
import { VAT_RATE } from "./tax";
import type { OpenBill } from "./move-out";
import { roundMoney } from "./money";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** ตาราง/คอลัมน์ของ 0028 ยังไม่มี (ยังไม่ได้รันไฟล์) */
export function missing0028(e: { code?: string; message?: string } | null | undefined) {
  return (
    !!e &&
    ["PGRST200", "PGRST202", "PGRST204", "PGRST205", "42703", "42P01", "42883"].includes(e.code ?? "") &&
    /late_fee|meter|move_out|cycle_day|payment_due_days|bill_cycle_day|water_|electric_/.test(e.message ?? "")
  );
}

// ---------------------------------------------------------------------
// ค่าปรับจ่ายช้า
// ---------------------------------------------------------------------

export type LateFee = {
  /** บิลที่จ่ายช้า */
  invoice_id: string;
  invoice_no: string;
  contract_id: string;
  from: string;
  until: string;
  days: number;
  rate: number;
  amount: number;
  /** ยังค้างอยู่ (ค่าปรับยังเดินต่อ) */
  open: boolean;
  /** ตกลงยอดกันไว้ตอนรับเงิน (0045): amount = ยอดนี้ + วันที่ช้าต่อหลังตกลง */
  agreed?: boolean;
};

type PendingRow = {
  invoice_id: string;
  invoice_no: string;
  contract_id: string;
  due_date: string;
  status: string;
  late_from: string;
  late_until: string;
};

/** อัตราค่าปรับต่อวันของแต่ละสัญญา: ค่าสาขา ไม่งั้นค่ากลาง */
async function lateRates(supabase: Supa, contractIds: string[]) {
  const [{ data: rows }, { data: s }] = await Promise.all([
    supabase.from("v_contracts").select("id, branch_id").in("id", contractIds),
    supabase.from("settings").select("late_fee_per_day").eq("id", 1).maybeSingle(),
  ]);
  const branchIds = [...new Set((rows ?? []).map((r) => r.branch_id as string))];
  const { data: branches } = branchIds.length
    ? await supabase.from("branches").select("id, late_fee_per_day").in("id", branchIds)
    : { data: [] as { id: string; late_fee_per_day: number | null }[] };
  const byBranch = new Map((branches ?? []).map((b) => [b.id as string, b.late_fee_per_day as number | null]));
  const out = new Map<string, number>();
  for (const r of rows ?? []) {
    const own = byBranch.get(r.branch_id as string);
    out.set(r.id as string, Number(own ?? s?.late_fee_per_day ?? 0));
  }
  return out;
}

/**
 * ค่าปรับที่ยังไม่ได้คิดของแต่ละสัญญา ถึงวันที่ asOf
 * จำนวนวัน = วันที่จ่ายครบ (หรือ asOf ถ้ายังค้าง) − วันครบกำหนด (หรือวันสุดท้ายที่คิดไปแล้ว)
 */
export async function lateFeesFor(supabase: Supa, contractIds: string[], asOf: string): Promise<Map<string, LateFee[]>> {
  const out = new Map<string, LateFee[]>();
  if (!contractIds.length) return out;
  const { data, error } = await supabase.from("v_late_fee_pending").select("*").in("contract_id", contractIds);
  if (error) return out; // ยังไม่ได้รัน 0028
  const rows = (data ?? []) as PendingRow[];
  if (!rows.length) return out;
  const [rates, deals] = await Promise.all([lateRates(supabase, [...new Set(rows.map((r) => r.contract_id))]), agreedFees(supabase, rows.map((r) => r.invoice_id))]);
  for (const r of rows) {
    const rate = rates.get(r.contract_id) ?? 0;
    if (!(rate > 0)) continue;
    const until = r.status === "paid" ? (r.late_until < asOf ? r.late_until : asOf) : asOf;
    const days = daysBetween(r.late_from, until);
    if (days <= 0) continue;
    // ยอดที่ตกลงกันใช้ได้จนกว่าจะถูกใส่ในบิล (late_from เลยวันนั้นไปแล้ว = คิดไปแล้ว)
    const deal = deals.get(r.invoice_id);
    const agreed = deal && deal.until > r.late_from ? deal : null;
    const list = out.get(r.contract_id) ?? [];
    list.push({
      invoice_id: r.invoice_id,
      invoice_no: r.invoice_no,
      contract_id: r.contract_id,
      from: r.late_from,
      until,
      days,
      rate,
      amount: agreed ? roundMoney(agreed.amount + Math.max(0, daysBetween(agreed.until, until)) * rate) : roundMoney(days * rate),
      open: r.status !== "paid",
      ...(agreed ? { agreed: true } : {}),
    });
    out.set(r.contract_id, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.from.localeCompare(b.from));
  return out;
}

/** ยอดค่าปรับที่ตกลงไว้และยังไม่ได้ใส่ในบิลไหน (ใบละ 1 ยอด ล่าสุด) · ยังไม่ได้รัน 0045 = ไม่มีเลย */
async function agreedFees(supabase: Supa, invoiceIds: string[]) {
  const out = new Map<string, { until: string; amount: number }>();
  const { data, error } = await supabase
    .from("late_fee_charges")
    .select("invoice_id, until_date, amount, created_at")
    .in("invoice_id", invoiceIds)
    .is("charged_invoice_id", null)
    .order("created_at");
  if (error) return out;
  for (const r of (data ?? []) as { invoice_id: string; until_date: string; amount: number }[]) out.set(r.invoice_id, { until: r.until_date, amount: Number(r.amount) });
  return out;
}

/** ไม่คิดค่าปรับของบิลนี้ไว้ถึงวันไหน (เลือก "ไม่คิด" ตอนรับเงิน) */
export async function lateWaivedUntil(supabase: Supa, invoiceId: string): Promise<string | null> {
  const { data } = await supabase
    .from("late_fee_charges")
    .select("until_date")
    .eq("invoice_id", invoiceId)
    .eq("charged_invoice_id", invoiceId)
    .order("until_date", { ascending: false })
    .limit(1);
  return ((data ?? [])[0] as { until_date: string } | undefined)?.until_date ?? null;
}

/**
 * ตกลงค่าปรับจ่ายช้าของบิลนี้ (เจ้าของเท่านั้น)
 * "auto" = เลิกยอดที่ตกลงไว้ (ช่วงที่เคยไม่คิดยังไม่คิดตามเดิม) · "reset" = เลิกทั้งหมด กลับไปคิดตั้งแต่วันครบกำหนด
 * 0 = ไม่คิด: จดว่าคิดไปแล้วในบิลตัวเอง ยอด 0 (ใช้ได้โดยไม่ต้องรัน 0045)
 * มากกว่า 0 = ยอดที่ตกลง: จดไว้แบบยังไม่มีบิล (0045) บิลรอบถัดไปใช้ยอดนี้แทน
 */
export async function agreeLateFee(supabase: Supa, invoiceId: string, asOf: string, amount: number | "auto" | "reset"): Promise<string | null> {
  let kept: string | null = null;
  if (typeof amount === "number") {
    const { data: inv } = await supabase.from("invoices").select("contract_id").eq("id", invoiceId).maybeSingle();
    const contractId = (inv as { contract_id: string | null } | null)?.contract_id;
    const f = contractId ? ((await lateFeesFor(supabase, [contractId], asOf)).get(contractId) ?? []).find((x) => x.invoice_id === invoiceId) : undefined;
    if (!f) return null; // ไม่มีค่าปรับให้ลดแล้ว
    const { data, error } = await supabase
      .from("late_fee_charges")
      .insert({ invoice_id: invoiceId, charged_invoice_id: amount === 0 ? invoiceId : null, until_date: f.until, days: f.days, amount })
      .select("id")
      .single();
    if (error) {
      if (amount > 0 && (error.code === "23502" || /ไม่พบใบวางบิลนี้/.test(error.message ?? ""))) {
        return "แก้ยอดค่าปรับไม่ได้ กรุณารันไฟล์ 0045_item_terms.sql ใน Supabase > SQL Editor ก่อน (ตอนนี้เลือก “ไม่คิด” ได้)";
      }
      return thaiError(error, "บันทึกค่าปรับไม่สำเร็จ");
    }
    kept = String((data as { id: string }).id);
  }
  // เหลือยอดที่ตกลงล่าสุดยอดเดียว
  let old = supabase.from("late_fee_charges").delete().eq("invoice_id", invoiceId);
  old = amount === "auto" ? old.is("charged_invoice_id", null) : old.or(`charged_invoice_id.is.null,charged_invoice_id.eq.${invoiceId}`);
  if (kept) old = old.neq("id", kept);
  const { error } = await old;
  return error ? thaiError(error, "บันทึกค่าปรับไม่สำเร็จ") : null;
}

export function lateFeeItem(f: LateFee) {
  if (f.agreed) {
    return { item_type: "late_fee" as const, description: `ค่าปรับชำระล่าช้า ${f.invoice_no} (ตามที่ตกลงกัน)`, quantity: 1, unit_price: f.amount };
  }
  return {
    item_type: "late_fee" as const,
    description: `ค่าปรับชำระล่าช้า ${f.invoice_no} (${f.days} วัน × ${money(f.rate)} บาท)`,
    quantity: f.days,
    unit_price: f.rate,
  };
}

/** จำว่าคิดค่าปรับช่วงนี้แล้ว (amount 0 = ยกเว้น) */
export async function recordLateFees(
  supabase: Supa,
  chargedInvoiceId: string,
  rows: { invoice_id: string; until: string; days: number; amount: number }[],
) {
  if (!rows.length) return;
  const { error } = await supabase.from("late_fee_charges").insert(
    rows.map((r) => ({
      invoice_id: r.invoice_id,
      charged_invoice_id: chargedInvoiceId,
      until_date: r.until,
      days: Math.max(0, Math.round(r.days)),
      amount: Math.max(0, r.amount),
    })),
  );
  if (error) console.error("late_fee_charges", error.message);
}

// ---------------------------------------------------------------------
// ค่าน้ำ ค่าไฟ จากเลขมิเตอร์
// ---------------------------------------------------------------------

export { METER_LABEL, type MeterKind, type Rates, usesMeter, utilityItem } from "./meter-calc";
const RATE_KEYS = ["water_rate", "water_min", "electric_rate", "electric_min"] as const;

/** อัตราค่าน้ำค่าไฟ: ค่าสาขา (ถ้าตั้ง) ไม่งั้นค่ากลาง · ยังไม่ได้รัน 0028 = ทุกค่าเป็น 0 */
export async function ratesByBranch(supabase: Supa): Promise<{ base: Rates; byBranch: Map<string, Rates> }> {
  const [{ data: s }, { data: branches }] = await Promise.all([
    supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("branches").select("*"),
  ]);
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  const settings = (s ?? {}) as Record<string, unknown>;
  const base = Object.fromEntries(RATE_KEYS.map((k) => [k, num(settings[k]) ?? 0])) as Rates;
  const byBranch = new Map<string, Rates>();
  for (const b of (branches ?? []) as Record<string, unknown>[]) {
    byBranch.set(b.id as string, Object.fromEntries(RATE_KEYS.map((k) => [k, num(b[k]) ?? base[k]])) as Rates);
  }
  return { base, byBranch };
}

export type Reading = { id: string; unit_id: string; kind: MeterKind; read_on: string; value: number; invoice_id: string | null; billed: boolean };

/** เลขมิเตอร์ของห้องเหล่านี้ ตั้งแต่วันที่ since (ย้อนหลังพอสำหรับหาเลขครั้งก่อน) · null = ยังไม่ได้รัน 0028 */
export async function readingsFor(supabase: Supa, unitIds: string[], since: string): Promise<Reading[] | null> {
  if (!unitIds.length) return [];
  const out: Reading[] = [];
  for (let i = 0; i < unitIds.length; i += 150) {
    const ids = unitIds.slice(i, i + 150);
    try {
      const rows = await fetchAll<Reading>((a, b) =>
        supabase
          .from("v_meter_readings")
          .select("id, unit_id, kind, read_on, value, invoice_id, billed")
          .in("unit_id", ids)
          .gte("read_on", since)
          .order("read_on")
          .order("id")
          .range(a, b),
      );
      out.push(...rows.map((r) => ({ ...r, value: Number(r.value) })));
    } catch {
      return null; // ยังไม่ได้รัน 0028
    }
  }
  return out;
}

export type UtilityCharge = {
  unit_id: string;
  kind: MeterKind;
  /** เลขที่จะบันทึกว่าคิดเงินแล้วกับบิลนี้ */
  reading_ids: string[];
  from_value: number;
  to_value: number;
  from_date: string;
  to_date: string;
  usage: number;
  amount: number;
  item: { item_type: "other"; description: string; quantity: number; unit_price: number } | null;
  /** เลขใหม่น้อยกว่าเลขเดิม (มิเตอร์วนรอบ/เปลี่ยนมิเตอร์) ต้องตรวจเอง */
  problem?: string;
};


/**
 * เลขตั้งต้นและเลขล่าสุดที่จะคิดเงินของห้องหนึ่ง (ชนิดเดียว) สำหรับสัญญาที่เริ่มวันที่ contractStart
 * - เลขล่าสุด = เลขที่ยังไม่ได้คิดเงินล่าสุด ต้องจดหลังวันเริ่มสัญญา (เลขก่อนเริ่มสัญญาไม่คิดกับผู้เช่าคนนี้)
 * - เลขตั้งต้น = เลขล่าสุดที่คิดเงินไปแล้ว หรือเลขที่จดตอนย้ายเข้า (ไม่เกินวันเริ่มสัญญา)
 *   ไม่มีเลย = เลขแรกที่จดหลังเริ่มสัญญา (ครั้งแรกที่ใช้ระบบ)
 * คืน null = ยังไม่มีหน่วยให้คิด (มีแค่เลขตั้งต้น)
 */
export function meterSpan(list: Reading[], contractStart: string | null | undefined) {
  const sorted = [...list].sort((a, b) => a.read_on.localeCompare(b.read_on));
  const start = contractStart ?? "0000-01-01";
  const open = sorted.filter((r) => !r.billed && r.read_on > start);
  if (!open.length) return null;
  const newest = open[open.length - 1];
  const anchors = sorted.filter((r) => r.read_on < newest.read_on && (r.billed || r.read_on <= start));
  const base = anchors.length ? anchors[anchors.length - 1] : open[0];
  if (base.id === newest.id) return null;
  // เลขที่ใช้ในบิลนี้: ตั้งแต่เลขตั้งต้น (ถ้ายังไม่ได้คิด) ถึงเลขล่าสุด
  const ids = sorted.filter((r) => !r.billed && r.read_on >= base.read_on && r.read_on <= newest.read_on).map((r) => r.id);
  return { base, newest, ids };
}

/** ค่าน้ำ/ค่าไฟที่ยังไม่ได้เรียกเก็บของห้องหนึ่ง จากเลขมิเตอร์ที่ยังไม่ได้คิดเงิน */
export function utilityCharges(unitId: string, readings: Reading[], rates: Rates, contractStart?: string | null): UtilityCharge[] {
  const out: UtilityCharge[] = [];
  for (const kind of ["water", "electric"] as MeterKind[]) {
    if (!usesMeter(rates, kind)) continue;
    const span = meterSpan(
      readings.filter((r) => r.unit_id === unitId && r.kind === kind),
      contractStart,
    );
    if (!span) continue;
    const { base, newest, ids } = span;
    const usage = roundMoney(newest.value - base.value);
    const label = METER_LABEL[kind];
    const common = {
      unit_id: unitId,
      kind,
      reading_ids: ids,
      from_value: base.value,
      to_value: newest.value,
      from_date: base.read_on,
      to_date: newest.read_on,
      usage,
    };
    if (usage < 0) {
      out.push({ ...common, amount: 0, item: null, problem: `${label}: เลขใหม่ (${fmtMeter(newest.value)}) น้อยกว่าเลขเดิม (${fmtMeter(base.value)})` });
      continue;
    }
    const { amount, item } = utilityItem(kind, usage, base.value, newest.value, rates);
    out.push({ ...common, amount, item });
  }
  return out;
}

/** บันทึกว่าเลขมิเตอร์เหล่านี้คิดเงินในบิลนี้แล้ว */
export async function markReadingsBilled(supabase: Supa, readingIds: string[], invoiceId: string) {
  if (!readingIds.length) return;
  const { error } = await supabase.from("meter_readings").update({ invoice_id: invoiceId }).in("id", readingIds);
  if (error) console.error("meter_readings link", error.message);
}

/** บิลที่ยังค้างของสัญญา พร้อมยอดเงินประกัน/รายการอื่นในใบ (ใช้คิดยอดค้างจริงตอนย้ายออก) */
export async function openBillsFor(supabase: Supa, contractId: string): Promise<{ bills: OpenBill[]; error: string | null }> {
  const { data, error } = await supabase
    .from("v_invoices")
    .select("id, invoice_no, due_date, paid_amount, outstanding, vat_rate, vat_inclusive, wht_rate")
    .eq("contract_id", contractId)
    .in("status", ["unpaid", "partial"])
    .order("due_date");
  if (error) return { bills: [], error: error.message };
  const rows = (data ?? []) as {
    id: string;
    invoice_no: string;
    due_date: string;
    paid_amount: number;
    outstanding: number;
    vat_rate: number;
    vat_inclusive: boolean;
    wht_rate: number | null;
  }[];
  if (!rows.length) return { bills: [], error: null };
  const { data: itemData, error: itemErr } = await supabase
    .from("invoice_items")
    .select("invoice_id, item_type, amount")
    .in("invoice_id", rows.map((r) => r.id));
  if (itemErr) return { bills: [], error: itemErr.message };
  const items = (itemData ?? []) as { invoice_id: string; item_type: string; amount: number }[];
  const sum = (id: string, deposit: boolean) =>
    roundMoney(items.filter((it) => it.invoice_id === id && (it.item_type === "deposit") === deposit).reduce((a, it) => a + Number(it.amount), 0));
  return {
    bills: rows.map((r) => ({
      id: r.id,
      invoice_no: r.invoice_no,
      due_date: r.due_date,
      outstanding: Number(r.outstanding),
      paid: Number(r.paid_amount),
      deposit: sum(r.id, true),
      taxable: sum(r.id, false),
      tax: { vat: Number(r.vat_rate) > 0, inclusive: Boolean(r.vat_inclusive), wht: Number(r.wht_rate ?? 0) > 0 },
      vatRate: Number(r.vat_rate) || VAT_RATE,
    })),
    error: null,
  };
}

/** วันแรกที่ใช้หาเลขมิเตอร์ (ย้อนหลัง 24 เดือน) */
export function meterSince(today: string) {
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - 24, 1));
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------
// รวมของที่ต้องเรียกเก็บเพิ่มนอกจากค่าเช่า (ค่าน้ำไฟ + ค่าปรับ)
// ---------------------------------------------------------------------

export type ContractRef = { contract_id: string; unit_id: string; branch_id: string; start_date?: string | null };
export type Extras = { late: LateFee[]; utilities: UtilityCharge[] };

export async function extrasFor(supabase: Supa, refs: ContractRef[], asOf: string): Promise<Map<string, Extras>> {
  const out = new Map<string, Extras>();
  if (!refs.length) return out;
  const [late, readings, rates] = await Promise.all([
    lateFeesFor(supabase, refs.map((r) => r.contract_id), asOf),
    readingsFor(supabase, [...new Set(refs.map((r) => r.unit_id))], meterSince(asOf)),
    ratesByBranch(supabase),
  ]);
  for (const r of refs) {
    const rate = rates.byBranch.get(r.branch_id) ?? rates.base;
    out.set(r.contract_id, {
      late: late.get(r.contract_id) ?? [],
      utilities: readings ? utilityCharges(r.unit_id, readings, rate, r.start_date) : [],
    });
  }
  return out;
}

export function extrasTotal(e: Extras | undefined) {
  if (!e) return 0;
  return e.late.reduce((a, f) => a + f.amount, 0) + e.utilities.reduce((a, u) => a + (u.item ? u.amount : 0), 0);
}
