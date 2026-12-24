"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { thaiError } from "@/lib/errors";
import { bool, isDate, isMoney, num, reqStr, str } from "@/lib/form";
import { docOfUnit } from "@/lib/rental-doc-server";
import { createClient } from "@/lib/supabase/server";
import { requireCard } from "@/lib/tenant-id-card";
import { todayTH } from "@/lib/format";
import { toRatePeriod } from "@/lib/bookings";
import { rentLine } from "@/lib/due-date";
import type { TaxChoice } from "@/lib/tax";
import type { ActionState, BillingCycle } from "@/lib/types";

const CYCLES = ["monthly", "semiannual", "annual"];
const METHODS = ["transfer", "cash", "credit_card"];

/** วันตัดรอบที่เลือก (1–28) · ว่าง = ตามวันเริ่มสัญญา */
function readCycleDay(fd: FormData, cycle: string): number | null | "bad" {
  const raw = String(fd.get("cycle_day") ?? "").trim();
  if (!raw || cycle !== "monthly") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 28 ? n : "bad";
}

/** ยังไม่ได้รัน 0028 (ไม่มีคอลัมน์ cycle_day) หรือฐานข้อมูลยังไม่รับเงินสด */
function needs0028(e: { code?: string; message?: string } | null) {
  return !!e && (["PGRST204", "42703"].includes(e.code ?? "") ? /cycle_day/.test(e.message ?? "") : e.code === "23514" && /method/.test(e.message ?? ""));
}

/**
 * ของชิ้นนี้ให้เช่ารายวัน (ใช้การจอง) ทำสัญญารายเดือนไม่ได้
 * หาไม่เจอ / อ่านวิธีคิดราคาไม่ได้ (ยังไม่ได้รัน 0020) = ปล่อยให้ฐานข้อมูลตรวจตามเดิม
 */
async function dailyUnitError(supabase: Awaited<ReturnType<typeof createClient>>, unitId: string): Promise<string | null> {
  const { data: u } = await supabase.from("units").select("code, unit_type_code").eq("id", unitId).maybeSingle();
  if (!u) return null;
  const { data: t, error } = await supabase.from("unit_types").select("rate_period").eq("code", u.unit_type_code).maybeSingle();
  if (error || !t) return null;
  return toRatePeriod(t.rate_period) === "day" ? `${u.code} ให้เช่ารายวัน ใช้การจองแทนการทำสัญญา` : null;
}

export async function createContract(_: ActionState, fd: FormData): Promise<ActionState> {
  const unitId = reqStr(fd, "unit_id");
  const tenantId = reqStr(fd, "tenant_id");
  const start = str(fd, "start_date");
  const end = str(fd, "end_date");
  const cycle = reqStr(fd, "billing_cycle");
  const rent = num(fd, "monthly_rent");
  const depositRaw = num(fd, "deposit_amount");
  if (depositRaw === null) return { error: "กรุณากรอกเงินประกัน (ถ้าไม่เก็บเงินประกัน ใส่ 0)" };
  const deposit = depositRaw;
  const depositReceived = bool(fd, "deposit_received");
  const depositDate = str(fd, "deposit_received_on");
  const depositMethod = str(fd, "deposit_method");

  if (!unitId) return { error: "กรุณาเลือกห้อง" };
  if (!tenantId) return { error: "กรุณาเลือกผู้เช่า" };
  if (!isDate(start) || !isDate(end)) return { error: "กรุณาระบุวันเริ่มและวันสิ้นสุดสัญญา" };
  if (end < start) return { error: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มสัญญา" };
  if (!CYCLES.includes(cycle)) return { error: "กรุณาเลือกรอบการชำระ" };
  if (!isMoney(rent, { allowZero: false })) return { error: "ค่าเช่าต่อเดือนต้องมากกว่า 0" };
  if (!isMoney(deposit)) return { error: "ยอดเงินประกันไม่ถูกต้อง" };
  if (depositReceived && deposit > 0) {
    if (!isDate(depositDate)) return { error: "กรุณาระบุวันที่รับเงินประกัน" };
    if (!depositMethod || !METHODS.includes(depositMethod)) return { error: "กรุณาเลือกช่องทางรับเงินประกัน" };
  }
  const cycleDay = readCycleDay(fd, cycle);
  if (cycleDay === "bad") return { error: "วันตัดรอบบิลต้องเป็นวันที่ 1–28" };

  const supabase = await createClient();
  const daily = await dailyUnitError(supabase, unitId);
  if (daily) return { error: daily };
  // เช่ารถต้องมีใบขับขี่ · ของอื่นต้องมีบัตรประชาชน (แนบมากับฟอร์มได้)
  const doc = await docOfUnit(supabase, unitId);
  const noCard = doc ? await requireCard(supabase, tenantId, doc, start, fd) : null;
  if (noCard) return { error: noCard };
  const { data: id, error } = await supabase.rpc("create_contract", {
    p_unit_id: unitId,
    p_tenant_id: tenantId,
    p_start_date: start,
    p_end_date: end,
    p_billing_cycle: cycle,
    p_monthly_rent: rent,
    p_deposit_amount: deposit,
    p_note: str(fd, "note"),
    p_deposit_received_on: depositReceived && deposit > 0 ? depositDate : null,
    p_deposit_method: depositReceived && deposit > 0 ? depositMethod : null,
    p_deposit_reference: str(fd, "deposit_reference"),
  });
  if (error) {
    if (needs0028(error)) return { error: "การรับเงินสดต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน (ตอนนี้เลือกโอนเงินหรือบัตรได้)" };
    return { error: thaiError(error, "สร้างสัญญาไม่สำเร็จ") };
  }

  // สัญญาสร้างแล้ว ขั้นต่อไปถ้าไม่สำเร็จจะไม่ยกเลิกสัญญา แต่แจ้งให้ทำต่อเองในหน้าสัญญา
  const purpose = str(fd, "purpose");
  if (purpose)
    await supabase
      .from("contracts")
      .update({ purpose: purpose.slice(0, 200) })
      .eq("id", id);
  // ตัดรอบวันเดียวกันทุกห้อง (ต้องตั้งก่อนออกบิลแรก เพราะรอบแรกนับถึงวันตัดรอบ)
  if (cycleDay) await supabase.from("contracts").update({ cycle_day: cycleDay }).eq("id", id);

  // ออกใบวางบิลแรกให้เสมอ: ค่าเช่างวดแรก + เงินประกัน (ถ้ามี)
  // ภาษีที่เลือกตอนทำสัญญาใส่ในบิลแรก แล้วบิลถัดๆ ไปใช้ตามใบก่อนหน้า (create_invoice) · ไม่มีช่อง = ไม่มีภาษีเหมือนเดิม
  const tax: TaxChoice | undefined = fd.has("vat")
    ? { vat: fd.get("vat") === "1", inclusive: fd.get("vat_inclusive") !== "0", wht: fd.get("wht") === "1" }
    : undefined;
  const invoice = await createFirstInvoice(supabase, id as string, unitId, deposit, tax, str(fd, "first_due"));

  revalidatePath("/", "layout");
  redirect(`/contracts/${id}?created=1${invoice ? `&invoice=${invoice}` : ""}`);
}

/** ออกใบวางบิลแรก: ค่าเช่างวดแรก (ล่วงหน้า) + เงินประกัน คืนผลเป็น ok | partial | fail */
async function createFirstInvoice(
  supabase: Awaited<ReturnType<typeof createClient>>,
  contractId: string,
  unitId: string,
  deposit: number,
  tax?: TaxChoice,
  /** วันครบกำหนดที่เลือกเอง (ไม่เลือก = วันนี้ หรือวันเริ่มสัญญาถ้าเริ่มในอนาคต) */
  due?: string | null,
): Promise<string> {
  const [{ data: periods, error: pErr }, { data: c }, { data: u }] = await Promise.all([
    supabase.rpc("next_billing_period", { p_contract_id: contractId }),
    // select * : cycle_day มีเฉพาะเมื่อรัน 0028 แล้ว
    supabase.from("contracts").select("*").eq("id", contractId).single(),
    supabase.from("units").select("code").eq("id", unitId).single(),
  ]);
  const p = (periods as { period_start: string; period_end: string; months: number; is_partial: boolean }[] | null)?.[0];
  if (pErr || !c) return "fail";
  const contract = c as { monthly_rent: number; billing_cycle: BillingCycle; start_date: string; cycle_day?: number | null };
  // งวดแรกรายเดือนที่ไม่เต็มเดือน (ตัดรอบวันเดียวกันทุกห้อง) = คิดตามจำนวนวัน
  // รายครึ่งปี/รายปีที่ไม่เต็มรอบ (สัญญาสั้นกว่ารอบชำระ) ให้ออกบิลค่าเช่าเอง แต่ยังออกบิลเงินประกันให้
  const line = p
    ? rentLine({
        ...p,
        unit_code: u?.code ?? "งวดแรก",
        billing_cycle: contract.billing_cycle,
        monthly_rent: Number(contract.monthly_rent),
        cycle_day: contract.cycle_day ?? null,
        start_date: contract.start_date,
      })
    : null;
  const rentOk = !!p && !!line;

  const depositItem = {
    item_type: "deposit",
    description: `เงินประกันการเช่า ${u?.code ?? ""}`.trim(),
    quantity: 1,
    unit_price: deposit,
  };
  const items = [
    ...(rentOk && line
      ? [{ item_type: "rent", description: line.description, quantity: line.quantity, unit_price: line.unit_price }]
      : []),
    ...(deposit > 0 ? [depositItem] : []),
  ];
  if (!items.length) return p && !line ? "partial" : "fail";

  const today = todayTH();
  const { error } = await supabase.rpc("create_invoice", {
    p_contract_id: contractId,
    p_period_start: rentOk ? p.period_start : null,
    p_period_end: rentOk ? p.period_end : null,
    p_issue_date: today,
    // บิลแรก (ค่าเช่างวดแรก + เงินประกัน) ครบกำหนดวันทำสัญญา หรือวันเริ่มสัญญาถ้าเริ่มในอนาคต
    p_due_date: isDate(due ?? null) && due! >= today ? due! : rentOk && p.period_start > today ? p.period_start : today,
    p_items: items,
    p_note: deposit > 0 ? "ค่าเช่าล่วงหน้างวดแรกและเงินประกัน" : "ค่าเช่าล่วงหน้างวดแรก",
    // ไม่ส่ง = ตามใบล่าสุดของสัญญา (ออกบิลแรกใหม่หลังแก้สัญญา จะได้ภาษีเดิม)
    ...(tax ? { p_vat: tax.vat, p_vat_inclusive: tax.inclusive, p_wht: tax.wht } : {}),
  });
  if (error) return "fail";
  return rentOk ? "ok" : "partial";
}

export async function updateContractInfo(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const purpose = str(fd, "purpose");
  const supabase = await createClient();

  // ข้อมูลหลัก (ผู้เช่า ห้อง ค่าเช่า เงินประกัน วันที่ รอบชำระ) ส่งมาเฉพาะเมื่อยังแก้ได้ (ยังไม่มีการรับชำระ)
  let reissued = "";
  if (fd.has("unit_id")) {
    const unitId = reqStr(fd, "unit_id");
    const tenantId = reqStr(fd, "tenant_id");
    const start = str(fd, "start_date");
    const end = str(fd, "end_date");
    const cycle = reqStr(fd, "billing_cycle");
    const rent = num(fd, "monthly_rent");
    const deposit = num(fd, "deposit_amount");
    if (!unitId) return { error: "กรุณาเลือกห้อง" };
    if (!tenantId) return { error: "กรุณาเลือกผู้เช่า" };
    if (!isDate(start) || !isDate(end)) return { error: "กรุณาระบุวันเริ่มและวันสิ้นสุดสัญญา" };
    if (end < start) return { error: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มสัญญา" };
    if (!CYCLES.includes(cycle)) return { error: "กรุณาเลือกรอบการชำระ" };
    if (!isMoney(rent, { allowZero: false })) return { error: "ค่าเช่าต่อเดือนต้องมากกว่า 0" };
    if (deposit === null) return { error: "กรุณากรอกเงินประกัน (ถ้าไม่เก็บเงินประกัน ใส่ 0)" };
    if (!isMoney(deposit)) return { error: "ยอดเงินประกันไม่ถูกต้อง" };

    const { data: cur } = await supabase
      .from("contracts")
      .select("unit_id, tenant_id, start_date, end_date, billing_cycle, monthly_rent, deposit_amount")
      .eq("id", id)
      .single();
    const changed =
      !cur ||
      cur.unit_id !== unitId ||
      cur.tenant_id !== tenantId ||
      cur.start_date !== start ||
      cur.end_date !== end ||
      cur.billing_cycle !== cycle ||
      Number(cur.monthly_rent) !== rent ||
      Number(cur.deposit_amount) !== deposit;
    if (cur && cur.unit_id !== unitId) {
      const daily = await dailyUnitError(supabase, unitId);
      if (daily) return { error: daily };
    }
    if (changed) {
      const { error: coreErr } = await supabase.rpc("update_contract_core", {
        p_contract_id: id,
        p_unit_id: unitId,
        p_tenant_id: tenantId,
        p_start_date: start,
        p_end_date: end,
        p_billing_cycle: cycle,
        p_monthly_rent: rent,
        p_deposit_amount: deposit,
      });
      if (coreErr) {
        if (coreErr.code === "PGRST202" || coreErr.message?.includes("schema cache")) {
          return { error: "การแก้ไขผู้เช่า ห้อง หรือยอดเงิน ต้องรันไฟล์ 0015_edit_contract.sql ใน Supabase ก่อน" };
        }
        return { error: thaiError(coreErr, "แก้ไขสัญญาไม่สำเร็จ") };
      }
      // วันตัดรอบใหม่ต้องมีผลกับบิลแรกที่ออกใหม่ด้วย
      if (fd.has("cycle_day")) {
        const cd = readCycleDay(fd, cycle);
        if (cd !== "bad") await supabase.from("contracts").update({ cycle_day: cd }).eq("id", id);
      }
      reissued = await createFirstInvoice(supabase, id, unitId, deposit!);
    }
  }

  const info: Record<string, unknown> = { purpose: purpose ? purpose.slice(0, 200) : null, note: str(fd, "note") };
  const billDate = str(fd, "bill_date");
  if (billDate && !isDate(billDate)) return { error: "วันวางบิลไม่ถูกต้อง" };
  // วันตัดรอบ (มีช่องนี้เฉพาะเมื่อรัน 0028 แล้ว): เปลี่ยนแล้วรอบถัดไปเริ่มต่อจากรอบล่าสุดถึงวันตัดรอบใหม่ (คิดตามวัน)
  if (fd.has("cycle_day")) {
    const { data: cur } = await supabase.from("contracts").select("billing_cycle").eq("id", id).single();
    const cd = readCycleDay(fd, String(cur?.billing_cycle ?? "monthly"));
    if (cd === "bad") return { error: "วันตัดรอบบิลต้องเป็นวันที่ 1–28" };
    info.cycle_day = cd;
  }
  let { error } = await supabase
    .from("contracts")
    .update(billDate ? { ...info, bill_date: billDate } : info)
    .eq("id", id);
  // ยังไม่ได้รัน 0017 (ไม่มีคอลัมน์ bill_date): บันทึกข้อความอื่นไปก่อน แล้วบอกให้รันไฟล์
  let billPending = false;
  if (error && (error.code === "PGRST204" || error.code === "42703") && error.message?.includes("bill_date")) {
    ({ error } = await supabase.from("contracts").update(info).eq("id", id));
    billPending = true;
  }
  if (error) return { error: thaiError(error, "บันทึกไม่สำเร็จ") };
  revalidatePath("/", "layout");
  if (billPending) return { ok: true, message: "บันทึกแล้ว แต่วันวางบิลยังบันทึกไม่ได้ ต้องรันไฟล์ 0017_branch_and_bill_date.sql ใน Supabase ก่อน" };
  if (!reissued) return { ok: true, message: "บันทึกแล้ว" };
  return {
    ok: true,
    message:
      reissued === "ok"
        ? "แก้ไขสัญญาแล้ว ยกเลิกใบวางบิลเดิมและออกใบวางบิลแรกใหม่ตามข้อมูลที่แก้ให้แล้ว"
        : "แก้ไขสัญญาแล้ว แต่ออกใบวางบิลใหม่ไม่สำเร็จ กรุณากด “ออกบิลรอบถัดไป” เพื่อออกเอง",
  };
}

export async function renewContract(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const newEnd = str(fd, "new_end_date");
  const rent = num(fd, "new_rent");
  if (!isDate(newEnd)) return { error: "กรุณาระบุวันสิ้นสุดใหม่" };
  if (!isMoney(rent, { allowZero: false })) return { error: "ค่าเช่าต่อเดือนต้องมากกว่า 0" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("renew_contract", {
    p_contract_id: id,
    p_new_end_date: newEnd,
    p_new_rent: rent,
    p_note: str(fd, "note"),
  });
  if (error) return { error: thaiError(error, "ต่อสัญญาไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function endContract(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "id");
  const status = reqStr(fd, "status");
  const endedOn = str(fd, "ended_on");
  if (!["ended", "cancelled"].includes(status)) return { error: "กรุณาเลือกประเภทการสิ้นสุด" };
  if (!isDate(endedOn)) return { error: "กรุณาระบุวันที่ย้ายออก" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("end_contract", {
    p_contract_id: id,
    p_status: status,
    p_ended_on: endedOn,
    p_reason: str(fd, "reason"),
  });
  if (error) return { error: thaiError(error, "สิ้นสุดสัญญาไม่สำเร็จ") };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function recordDeposit(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = reqStr(fd, "contract_id");
  const type = reqStr(fd, "txn_type");
  const amount = num(fd, "amount");
  const date = str(fd, "txn_date");
  const method = str(fd, "method");

  if (!["receive", "refund", "deduct"].includes(type)) return { error: "กรุณาเลือกประเภทรายการ" };
  if (!isMoney(amount, { allowZero: false })) return { error: "จำนวนเงินต้องมากกว่า 0" };
  if (!isDate(date)) return { error: "กรุณาระบุวันที่" };
  if (type !== "deduct" && (!method || !METHODS.includes(method))) return { error: "กรุณาเลือกช่องทาง" };
  if (type === "deduct" && !str(fd, "note")) return { error: "กรุณาระบุเหตุผลที่หักเงินประกัน" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_deposit", {
    p_contract_id: id,
    p_txn_type: type,
    p_amount: amount,
    p_txn_date: date,
    p_method: type === "deduct" ? null : method,
    p_reference: str(fd, "reference"),
    p_note: str(fd, "note"),
  });
  if (error) {
    if (needs0028(error)) return { error: "การรับ/คืนเงินประกันเป็นเงินสดต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน" };
    return { error: thaiError(error, "บันทึกเงินประกันไม่สำเร็จ") };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
