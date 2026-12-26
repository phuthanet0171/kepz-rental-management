"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { thaiError } from "@/lib/errors";
import { isDate, isMoney, num, reqStr, str } from "@/lib/form";
import { todayTH } from "@/lib/format";
import { dueDateFor, rentLine } from "@/lib/due-date";
import { dueRulesFor } from "@/lib/due-day";
import { agreeLateFee, extrasFor, lateFeeItem, markReadingsBilled, recordLateFees } from "@/lib/bill-extras";
import { createClient } from "@/lib/supabase/server";
import { DISCOUNT_SQL_TEXT, missingDiscount } from "@/lib/discount";
import { getCurrentUser, ownerOnlyError } from "@/lib/auth";
import { defaultTax, type TaxChoice } from "@/lib/tax";
import type { ActionState, BillingDue, ItemType } from "@/lib/types";
import { roundMoney } from "@/lib/money";

const ITEM_TYPES: ItemType[] = ["rent", "late_fee", "other", "discount", "deposit"];

type ItemInput = { item_type: ItemType; description: string; quantity: number; unit_price: number };

export async function createInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  const contractId = reqStr(fd, "contract_id");
  const hasPeriod = fd.get("has_period") === "on";
  const periodStart = hasPeriod ? str(fd, "period_start") : null;
  const periodEnd = hasPeriod ? str(fd, "period_end") : null;
  const issue = str(fd, "issue_date");
  const due = str(fd, "due_date");

  if (hasPeriod && (!isDate(periodStart) || !isDate(periodEnd))) return { error: "กรุณาระบุรอบบิลให้ครบ" };
  if (hasPeriod && periodEnd! < periodStart!) return { error: "วันสิ้นสุดรอบบิลต้องไม่ก่อนวันเริ่ม" };
  if (!isDate(issue)) return { error: "กรุณาระบุวันที่ออกบิล" };
  if (!isDate(due)) return { error: "กรุณาระบุวันครบกำหนดชำระ" };
  if (due < issue) return { error: "วันครบกำหนดต้องไม่ก่อนวันที่ออกบิล" };

  let items: ItemInput[];
  // รายการที่ระบบเสนอให้: ค่าน้ำไฟจากเลขมิเตอร์ (meter_ids) และค่าปรับจ่ายช้า (late_ref)
  const meterIds: string[] = [];
  const lateKept: LateRef[] = [];
  let lateWaived: LateRef[] = [];
  try {
    const raw = JSON.parse(String(fd.get("items") ?? "[]")) as unknown[];
    items = raw.map((r) => {
      const o = r as Record<string, unknown>;
      const it: ItemInput = {
        item_type: o.item_type as ItemType,
        description: String(o.description ?? "").trim(),
        quantity: Number(o.quantity),
        unit_price: Number(o.unit_price),
      };
      if (Array.isArray(o.meter_ids)) meterIds.push(...o.meter_ids.map(String));
      const ref = asLateRef(o.late_ref);
      if (ref) lateKept.push({ ...ref, amount: roundMoney(it.quantity * it.unit_price) });
      return it;
    });
    const waived = JSON.parse(String(fd.get("late_waived") ?? "[]")) as unknown[];
    lateWaived = waived.map(asLateRef).filter((x): x is LateRef => Boolean(x)).map((x) => ({ ...x, amount: 0 }));
  } catch {
    return { error: "รายการในบิลไม่ถูกต้อง" };
  }

  if (items.length === 0) return { error: "ต้องมีรายการอย่างน้อย 1 รายการ" };
  for (const [i, it] of items.entries()) {
    const row = `รายการที่ ${i + 1}`;
    if (!ITEM_TYPES.includes(it.item_type)) return { error: `${row}: ประเภทไม่ถูกต้อง` };
    if (!it.description) return { error: `${row}: กรุณากรอกรายละเอียด` };
    if (!(it.quantity > 0) || !Number.isFinite(it.quantity)) return { error: `${row}: จำนวนต้องมากกว่า 0` };
    if (!isMoney(it.unit_price, { allowZero: false })) return { error: `${row}: ราคาต้องมากกว่า 0` };
  }
  if (items.some((i) => i.item_type === "rent") && !hasPeriod) {
    return { error: "รายการค่าเช่าต้องระบุรอบบิล" };
  }

  const tax = readTax(fd);
  const supabase = await createClient();
  const taxError = await vatNeedsTaxId(supabase, tax.vat);
  if (taxError) return { error: taxError };
  const { data: id, error } = await supabase.rpc("create_invoice", {
    p_contract_id: contractId,
    p_period_start: periodStart,
    p_period_end: periodEnd,
    p_issue_date: issue,
    p_due_date: due,
    p_items: items,
    p_note: str(fd, "note"),
    p_vat: tax.vat,
    p_vat_inclusive: tax.inclusive,
    p_wht: tax.wht,
  });
  if (error) return { error: thaiError(error, "ออกใบวางบิลไม่สำเร็จ") };

  await linkSuggestions(supabase, String(id), contractId, meterIds, [...lateKept, ...lateWaived]);

  revalidatePath("/", "layout");
  redirect(`/invoices/${id}`);
}

type LateRef = { invoice_id: string; until: string; days: number; amount: number };

function asLateRef(v: unknown): Omit<LateRef, "amount"> | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const days = Number(o.days);
  if (typeof o.invoice_id !== "string" || !isDate(String(o.until ?? "")) || !(days >= 0)) return null;
  return { invoice_id: o.invoice_id, until: String(o.until), days };
}

/** บันทึกว่าเลขมิเตอร์/ค่าปรับที่เสนอ ถูกคิดในบิลนี้แล้ว (เฉพาะของสัญญานี้จริง) */
async function linkSuggestions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  invoiceId: string,
  contractId: string,
  meterIds: string[],
  late: LateRef[],
) {
  if (meterIds.length) {
    const { data: c } = await supabase.from("contracts").select("unit_id").eq("id", contractId).single();
    const { data: own } = await supabase.from("meter_readings").select("id").in("id", meterIds).eq("unit_id", c?.unit_id ?? "");
    await markReadingsBilled(supabase, (own ?? []).map((r) => r.id as string), invoiceId);
  }
  if (late.length) {
    const { data: own } = await supabase
      .from("invoices")
      .select("id")
      .in("id", late.map((l) => l.invoice_id))
      .eq("contract_id", contractId);
    const ok = new Set((own ?? []).map((r) => r.id as string));
    await recordLateFees(supabase, invoiceId, late.filter((l) => ok.has(l.invoice_id)));
  }
}

function readTax(fd: FormData): TaxChoice {
  return { vat: fd.get("vat") === "1", inclusive: fd.get("vat_inclusive") !== "0", wht: fd.get("wht") === "1" };
}

/** ใบที่มี VAT ต้องมีเลขผู้เสียภาษีของกิจการ เพราะใบเสร็จจะเป็นใบกำกับภาษี */
async function vatNeedsTaxId(supabase: Awaited<ReturnType<typeof createClient>>, vat: boolean) {
  if (!vat) return null;
  const { data } = await supabase.from("settings").select("tax_id").eq("id", 1).single();
  return data?.tax_id ? null : "กรุณากรอกเลขประจำตัวผู้เสียภาษีของกิจการก่อน (ตั้งค่า → ข้อมูลกิจการ) จึงจะออกบิลแบบมี VAT ได้";
}

/** เปลี่ยนภาษีของใบที่ยังไม่มีการรับชำระ (ก่อนพิมพ์/ส่งให้ผู้เช่า) */
export async function setInvoiceTax(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const tax = readTax(fd);
  const supabase = await createClient();
  const taxError = await vatNeedsTaxId(supabase, tax.vat);
  if (taxError) return { error: taxError };
  const { error } = await supabase.rpc("set_invoice_tax", {
    p_invoice_id: id,
    p_vat: tax.vat,
    p_vat_inclusive: tax.inclusive,
    p_wht: tax.wht,
  });
  if (error) return { error: thaiError(error, "บันทึกภาษีไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกภาษีแล้ว พิมพ์ใบวางบิลได้เลย" };
}

/**
 * ออกใบวางบิลให้หลายสัญญาพร้อมกัน
 * แต่ละใบ = ค่าเช่ารอบถัดไป (ถ้าถึงรอบ) + ค่าน้ำค่าไฟจากเลขมิเตอร์ที่ยังไม่ได้เก็บ + ค่าปรับจ่ายช้าที่ยังไม่ได้คิด
 * รอบรายเดือนที่ไม่เต็มเดือน คิดค่าเช่าตามจำนวนวัน
 */
export async function createInvoicesBulk(_: ActionState, fd: FormData): Promise<ActionState> {
  const ids = [...new Set(fd.getAll("contract_id").map(String).filter(Boolean))];
  if (ids.length === 0) return { error: "กรุณาเลือกสัญญาอย่างน้อย 1 รายการ" };

  const supabase = await createClient();
  const [{ data: dueData, error }, { data: cData, error: cErr }] = await Promise.all([
    supabase.from("v_billing_due").select("*").in("contract_id", ids),
    supabase.from("v_contracts").select("id, unit_id, unit_code, branch_id, status, start_date").in("id", ids),
  ]);
  if (error || cErr) return { error: thaiError((error ?? cErr)!) };

  const today = todayTH();
  const dueRows = new Map(((dueData ?? []) as BillingDue[]).map((b) => [b.contract_id, b]));
  const contracts = ((cData ?? []) as { id: string; unit_id: string; unit_code: string; branch_id: string; status: string; start_date: string }[]).filter(
    (c) => c.status === "active",
  );
  const [rules, extras] = await Promise.all([
    dueRulesFor(supabase, contracts.map((c) => c.id)),
    extrasFor(
      supabase,
      contracts.map((c) => ({ contract_id: c.id, unit_id: c.unit_id, branch_id: c.branch_id, start_date: c.start_date })),
      today,
    ),
  ]);

  // ฐานข้อมูลใช้ภาษีตามใบก่อนหน้าให้เอง · สัญญาที่ยังไม่มีบิลเลย ใช้ค่าเริ่มต้นจากหน้าตั้งค่า
  const { data: taxSettings } = await supabase.from("settings").select("vat_enabled, vat_inclusive, tax_id").eq("id", 1).maybeSingle();
  const firstTax = defaultTax(taxSettings ?? {});
  const billed = new Set<string>();
  if (firstTax.vat) {
    const checks = await Promise.all(
      contracts.map((c) => supabase.from("invoices").select("id").eq("contract_id", c.id).neq("status", "void").limit(1)),
    );
    // อ่านไม่ได้ = ถือว่ามีบิลแล้ว (ให้ฐานข้อมูลใช้ภาษีตามใบก่อนหน้า ไม่ใส่ VAT เกิน)
    checks.forEach((r, i) => (r.error || r.data?.length) && billed.add(contracts[i].id));
  }

  const failed: string[] = [];
  const warned: string[] = [];
  let created = 0;
  let skipped = 0;
  let withUtil = 0;
  let withLate = 0;

  for (const c of contracts) {
    const items: ItemInput[] = [];
    const b = dueRows.get(c.id);
    const rent = b?.is_due ? rentLine(b) : null;
    if (b?.is_due && !rent) {
      failed.push(`${c.unit_code}: รอบไม่เต็ม ต้องออกบิลทีละรายการเพื่อตรวจยอด`);
      continue;
    }
    if (rent) items.push({ item_type: "rent", description: rent.description, quantity: rent.quantity, unit_price: rent.unit_price });

    const ex = extras.get(c.id);
    const utils = (ex?.utilities ?? []).filter((u) => {
      if (u.problem) warned.push(`${c.unit_code}: ${u.problem}`);
      return !u.problem;
    });
    for (const u of utils) if (u.item) items.push(u.item);
    const late = ex?.late ?? [];
    for (const f of late) items.push(lateFeeItem(f));

    if (!items.length) {
      skipped++;
      continue;
    }
    const periodStart = rent ? b!.period_start : today;
    const { data: invId, error: e } = await supabase.rpc("create_invoice", {
      p_contract_id: c.id,
      p_period_start: rent ? b!.period_start : null,
      p_period_end: rent ? b!.period_end : null,
      p_issue_date: today,
      p_due_date: dueDateFor(rules.get(c.id), periodStart, today),
      p_items: items,
      p_note: null,
      ...(firstTax.vat && !billed.has(c.id) ? { p_vat: true, p_vat_inclusive: firstTax.inclusive, p_wht: false } : {}),
    });
    if (e) {
      failed.push(`${c.unit_code}: ${thaiError(e)}`);
      continue;
    }
    created++;
    const readingIds = utils.flatMap((u) => u.reading_ids);
    if (readingIds.length) {
      await markReadingsBilled(supabase, readingIds, String(invId));
      if (utils.some((u) => u.item)) withUtil++;
    }
    if (late.length) {
      await recordLateFees(supabase, String(invId), late.map((f) => ({ invoice_id: f.invoice_id, until: f.until, days: f.days, amount: f.amount })));
      withLate++;
    }
  }

  revalidatePath("/", "layout");
  const extra = [withUtil && `รวมค่าน้ำค่าไฟ ${withUtil} ห้อง`, withLate && `รวมค่าปรับจ่ายช้า ${withLate} ใบ`].filter(Boolean).join(" · ");
  const head = `ออกใบวางบิลสำเร็จ ${created} รายการ${extra ? ` (${extra})` : ""}`;
  const tail = [
    skipped && `ไม่มียอดต้องเรียกเก็บ ${skipped} ห้อง`,
    warned.length && `ตรวจเลขมิเตอร์: ${warned.join(" / ")}`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (failed.length) {
    return {
      ok: created > 0,
      error: `${head} ไม่สำเร็จ ${failed.length} รายการ — ${failed.join(" / ")}${tail ? ` · ${tail}` : ""}`,
    };
  }
  if (created === 0) return { error: tail || "ไม่มีรายการที่ต้องออกบิล" };
  return { ok: true, message: tail ? `${head} · ${tail}` : head };
}

export async function voidInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const reason = str(fd, "reason");
  if (!reason) return { error: "กรุณาระบุเหตุผลการยกเลิก" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_invoice", { p_invoice_id: id, p_reason: reason });
  if (error) return { error: thaiError(error, "ยกเลิกใบวางบิลไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

/** ค่าปรับที่เลือกในหน้าจอ · null = หน้าจอไม่มีช่องนี้ */
function readLateChoice(fd: FormData): { amount: number | "auto" | "reset" } | { error: string } | null {
  const mode = str(fd, "late_mode");
  if (!mode) return null;
  if (mode === "none") return { amount: 0 };
  if (mode !== "edit") return { amount: mode === "reset" ? "reset" : "auto" };
  const amount = num(fd, "late_amount");
  return isMoney(amount) ? { amount } : { error: "ยอดค่าปรับไม่ถูกต้อง" };
}

/** ให้ แก้ หรือเอาส่วนลดออก (amount 0) ในบิลที่ยังจ่ายไม่ครบ · ฐานข้อมูลคิดยอดและภาษีใหม่ให้ (0045) */
export async function saveInvoiceDiscount(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const amount = num(fd, "amount");
  if (!isMoney(amount)) return { error: "ส่วนลดไม่ถูกต้อง" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_invoice_discount", {
    p_invoice_id: reqStr(fd, "invoice_id"),
    p_item_id: str(fd, "item_id"),
    p_amount: amount,
    p_label: str(fd, "label")?.slice(0, 80) ?? null,
  });
  if (missingDiscount(error)) return { error: DISCOUNT_SQL_TEXT };
  if (error) return { error: thaiError(error, "บันทึกส่วนลดไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** ลด ไม่คิด หรือกลับไปคิดค่าปรับจ่ายช้าตามระบบ ของบิล 1 ใบ (หน้าบิล) */
export async function saveLateFee(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const late = readLateChoice(fd);
  if (!late) return { error: "กรุณาเลือกค่าปรับ" };
  if ("error" in late) return late;
  const problem = await agreeLateFee(await createClient(), reqStr(fd, "invoice_id"), todayTH(), late.amount);
  if (problem) return { error: problem };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function recordPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const invoiceId = reqStr(fd, "invoice_id");
  const amount = num(fd, "amount");
  const paidOn = str(fd, "paid_on");
  const method = reqStr(fd, "method");

  if (!isMoney(amount, { allowZero: false })) return { error: "ยอดชำระต้องมากกว่า 0" };
  if (!isDate(paidOn)) return { error: "กรุณาระบุวันที่ชำระ" };
  if (paidOn > todayTH()) return { error: "วันที่ชำระต้องไม่เป็นวันในอนาคต" };
  if (!["transfer", "cash", "credit_card"].includes(method)) return { error: "กรุณาเลือกช่องทางชำระ" };

  const slipPath = str(fd, "slip_path");
  if (slipPath && !slipPath.startsWith(`${invoiceId}/`)) return { error: "ไฟล์สลิปไม่ถูกต้อง" };

  const late = readLateChoice(fd);
  if (late && "error" in late) return late;

  const supabase = await createClient();
  const { data: paymentId, error } = await supabase.rpc("record_payment", {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_paid_on: paidOn,
    p_method: method,
    p_reference: str(fd, "reference"),
    p_slip_path: slipPath,
    p_note: str(fd, "note"),
  });
  if (error) {
    // ยังไม่ได้รัน 0028: ฐานข้อมูลยังรับได้แค่โอน/บัตร
    if (method === "cash" && error.code === "23514" && /method/.test(error.message ?? "")) {
      return { error: "การรับเงินสดต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน (ตอนนี้เลือกโอนเงินหรือบัตรได้)" };
    }
    return { error: thaiError(error, "บันทึกการชำระไม่สำเร็จ") };
  }

  // ลดหรือไม่คิดค่าปรับจ่ายช้า (เจ้าของเลือกในหน้าต่างรับเงิน) · เงินบันทึกแล้ว ถ้าส่วนนี้พลาดต้องบอก
  const lateProblem = late && !(await ownerOnlyError()) ? await agreeLateFee(supabase, invoiceId, paidOn, late.amount) : null;

  revalidatePath("/", "layout");
  // ส่งเลขใบเสร็จกลับไปให้หน้าจอ
  return { ok: true, id: String(paymentId), ...(lateProblem ? { message: `รับเงินแล้ว แต่${lateProblem}` } : {}) };
}

/**
 * ยืนยันการแจ้งโอนจากลิงก์บิล (0037) = บันทึกรับเงินด้วยยอด/วันที่/สลิปที่ผู้เช่าส่งมา
 * จองรายการก่อน (pending → accepted) กันสองคนกดพร้อมกันแล้วรับเงินซ้ำ · บันทึกเงินไม่สำเร็จ = คืนสถานะรอตรวจ
 */
export async function acceptPaymentNotice(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const supabase = await createClient();
  const user = await getCurrentUser();
  const { data: claimed, error: claimErr } = await supabase
    .from("payment_notices")
    .update({ status: "accepted", handled_by: user?.id ?? null, handled_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("invoice_id, amount, paid_on, slip_path, note")
    .maybeSingle();
  if (claimErr) return { error: thaiError(claimErr, "ยืนยันไม่สำเร็จ") };
  if (!claimed) return { error: "รายการนี้มีคนตรวจไปแล้ว" };
  const n = claimed as { invoice_id: string; amount: number; paid_on: string; slip_path: string; note: string | null };

  const { data: paymentId, error } = await supabase.rpc("record_payment", {
    p_invoice_id: n.invoice_id,
    p_amount: Number(n.amount),
    p_paid_on: n.paid_on,
    p_method: "transfer",
    p_reference: "แจ้งโอนทางลิงก์บิล",
    p_slip_path: n.slip_path,
    p_note: n.note,
  });
  if (error) {
    await supabase.from("payment_notices").update({ status: "pending", handled_by: null, handled_at: null }).eq("id", id);
    return { error: thaiError(error, "บันทึกการรับเงินไม่สำเร็จ") };
  }
  await supabase.from("payment_notices").update({ payment_id: String(paymentId) }).eq("id", id);
  revalidatePath("/", "layout");
  return { ok: true, id: String(paymentId) };
}

/** ไม่รับการแจ้งโอน (สลิปไม่ตรง/ยอดไม่เข้า) · ผู้เช่าส่งใหม่ได้ */
export async function rejectPaymentNotice(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const supabase = await createClient();
  const user = await getCurrentUser();
  const { data, error } = await supabase
    .from("payment_notices")
    .update({ status: "rejected", handled_by: user?.id ?? null, handled_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return { error: thaiError(error, "บันทึกไม่สำเร็จ") };
  if (!data) return { error: "รายการนี้มีคนตรวจไปแล้ว" };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function voidPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const reason = str(fd, "reason");
  if (!reason) return { error: "กรุณาระบุเหตุผลการยกเลิก" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_payment", { p_payment_id: id, p_reason: reason });
  if (error) return { error: thaiError(error, "ยกเลิกใบเสร็จไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}
