"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  lateFeeItem,
  lateFeesFor,
  markReadingsBilled,
  meterSince,
  type MeterKind,
  openBillsFor,
  ratesByBranch,
  readingsFor,
  recordLateFees,
  utilityCharges,
} from "@/lib/bill-extras";
import { thaiError } from "@/lib/errors";
import { bool, isDate, isMoney, num, reqStr, str } from "@/lib/form";
import { addDays, todayTH } from "@/lib/format";
import { type MoveOutSummary, rentCredit, settleOpenBills, splitRentCredit, unbilledRent } from "@/lib/move-out";
import { computeTax } from "@/lib/tax";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, ContractView } from "@/lib/types";
import { roundMoney } from "@/lib/money";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS: MeterKind[] = ["water", "electric"];
const KIND_WORD: Record<MeterKind, string> = { water: "มิเตอร์น้ำ", electric: "มิเตอร์ไฟ" };
type Item = { item_type: "other" | "late_fee" | "discount"; description: string; quantity: number; unit_price: number };

/**
 * ย้ายออก: จดเลขมิเตอร์วันย้ายออก → ออกบิลสุดท้าย (ค่าเช่าถึงวันย้ายออก ค่าน้ำไฟ ค่าปรับ ค่าอื่นๆ)
 * → หักเงินประกันชำระยอดค้าง → คืนส่วนที่เหลือ → ปิดสัญญา (ฐานข้อมูลทำทั้งหมดในขั้นตอนเดียว)
 * ยอดค่าน้ำไฟและค่าปรับคำนวณใหม่ที่นี่เสมอ ไม่ใช้ตัวเลขจากหน้าจอ
 */
export async function moveOut(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getCurrentUser();
  if (!me) return { error: "กรุณาเข้าสู่ระบบใหม่" };
  if (me.role !== "owner") return { error: "การย้ายออกทำได้เฉพาะเจ้าของกิจการ" };

  const id = reqStr(fd, "contract_id");
  const date = str(fd, "moved_out_on");
  const status = reqStr(fd, "status") || "ended";
  if (!UUID.test(id)) return { error: "ไม่พบสัญญา" };
  if (!isDate(date)) return { error: "กรุณาระบุวันที่ย้ายออก" };
  if (status !== "ended" && status !== "cancelled") return { error: "กรุณาเลือกประเภทการย้ายออก" };
  if (!bool(fd, "confirm")) return { error: "กรุณาติ๊กยืนยันว่าตรวจรายการแล้ว" };

  const supabase = await createClient();
  const [{ data: cData }, { data: row }] = await Promise.all([
    supabase.from("v_contracts").select("*").eq("id", id).maybeSingle(),
    supabase.from("contracts").select("*").eq("id", id).maybeSingle(),
  ]);
  if (!cData) return { error: "ไม่พบสัญญา" };
  const c = cData as ContractView;
  if (c.status !== "active") return { error: "สัญญานี้สิ้นสุดไปแล้ว" };
  const today = todayTH();
  const maxDate = c.start_date > today ? c.start_date : today;
  if (date < c.start_date) return { error: "วันย้ายออกต้องไม่ก่อนวันเริ่มสัญญา" };
  if (date > maxDate) return { error: "วันย้ายออกต้องไม่เกินวันนี้" };
  const cycleDay = (row as { cycle_day?: number | null } | null)?.cycle_day;
  if (cycleDay === undefined) return { error: "ต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน" };

  const items: Item[] = [];
  const summaryItems: { description: string; amount: number }[] = [];
  const push = (it: Item) => {
    items.push(it);
    const amount = roundMoney(it.quantity * it.unit_price);
    summaryItems.push({ description: it.description, amount: it.item_type === "discount" ? -amount : amount });
  };
  // รอบที่ออกบิลค่าเช่าไปแล้ว (วันถัดไปที่ยังไม่ได้ออกบิล) ใช้ทั้งค่าเช่าถึงวันย้ายออก และค่าเช่าที่ต้องคืน
  const { data: due } = await supabase.from("v_billing_due").select("period_start").eq("contract_id", id).maybeSingle();
  const billedUntil = due?.period_start ? addDays(due.period_start as string, -1) : c.end_date;
  const anchorDay = cycleDay ?? Number(c.start_date.slice(8, 10));

  // 1) ค่าเช่าถึงวันย้ายออก (ยอดแก้ได้ · คำอธิบายจากช่วงวันที่คำนวณที่นี่)
  if (bool(fd, "rent_on")) {
    const amount = num(fd, "rent_amount");
    if (amount !== null && !isMoney(amount)) return { error: "ยอดค่าเช่าถึงวันย้ายออกไม่ถูกต้อง" };
    if (amount && amount > 0) {
      const rent = unbilledRent({
        from: addDays(billedUntil, 1),
        to: date,
        monthlyRent: Number(c.monthly_rent),
        anchorDay,
        unitCode: c.unit_code,
      });
      if (!rent) return { error: "ออกบิลค่าเช่าถึงวันย้ายออกแล้ว ติ๊กค่าเช่าออก หรือรีเฟรชหน้า" };
      push({ item_type: "other", description: rent.description, quantity: 1, unit_price: amount });
    }
  }

  // 2) เลขมิเตอร์วันย้ายออก → บันทึกก่อน แล้วคิดค่าน้ำไฟจากเลขทั้งหมดที่ยังไม่ได้เก็บ
  const entered: { kind: MeterKind; value: number }[] = [];
  for (const k of KINDS) {
    const raw = str(fd, `meter_${k}`);
    if (raw === null) continue;
    const v = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(v) || v < 0 || v >= 1e10 || Math.abs(Math.round(v * 100) - v * 100) > 1e-6) {
      return { error: `เลข${KIND_WORD[k]} "${raw}" ไม่ถูกต้อง (ตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง)` };
    }
    entered.push({ kind: k, value: v });
  }
  if (entered.length) {
    if (date > today) return { error: "จดเลขมิเตอร์ล่วงหน้าไม่ได้ (วันย้ายออกยังไม่ถึง)" };
    const { data: ex, error: exErr } = await supabase
      .from("v_meter_readings")
      .select("id, kind, value, billed")
      .eq("unit_id", c.unit_id)
      .eq("read_on", date);
    if (exErr) return { error: thaiError(exErr, "อ่านเลขมิเตอร์เดิมไม่สำเร็จ") };
    const upserts: { unit_id: string; kind: MeterKind; read_on: string; value: number }[] = [];
    for (const e of entered) {
      const o = (ex ?? []).find((r) => r.kind === e.kind) as { value: number; billed: boolean } | undefined;
      if (o && Number(o.value) === e.value) continue;
      if (o?.billed) return { error: `เลข${KIND_WORD[e.kind]}วันที่นี้ออกบิลไปแล้ว แก้ไม่ได้` };
      upserts.push({ unit_id: c.unit_id, kind: e.kind, read_on: date, value: e.value });
    }
    if (upserts.length) {
      const { error } = await supabase.from("meter_readings").upsert(upserts, { onConflict: "unit_id,kind,read_on" });
      if (error) return { error: thaiError(error, "บันทึกเลขมิเตอร์ไม่สำเร็จ") };
    }
  }
  const [rates, readingsAll] = await Promise.all([ratesByBranch(supabase), readingsFor(supabase, [c.unit_id], meterSince(date))]);
  const rate = rates.byBranch.get(c.branch_id) ?? rates.base;
  const utils = readingsAll ? utilityCharges(c.unit_id, readingsAll.filter((r) => r.read_on <= date), rate, c.start_date) : [];
  const problem = utils.find((u) => u.problem);
  if (problem) return { error: `ตรวจเลขมิเตอร์: ${problem.problem}` };
  const meters: MoveOutSummary["meters"] = [];
  for (const u of utils) {
    meters.push({ kind: u.kind, from: u.from_value, to: u.to_value, usage: u.usage });
    if (u.item) push(u.item);
  }

  // 3) ค่าปรับจ่ายช้าถึงวันย้ายออก
  const late = bool(fd, "late_on") ? ((await lateFeesFor(supabase, [id], date)).get(id) ?? []) : [];
  for (const f of late) push(lateFeeItem(f));

  // 4) ค่าใช้จ่ายอื่น (ทำความสะอาด ซ่อม ฯลฯ)
  const descs = fd.getAll("extra_desc").map((v) => String(v).trim());
  const amounts = fd.getAll("extra_amount").map((v) => String(v).replace(/,/g, "").trim());
  if (descs.length > 30) return { error: "รายการมากเกินไป" };
  for (let i = 0; i < Math.max(descs.length, amounts.length); i++) {
    const d = descs[i] ?? "";
    const a = amounts[i] ?? "";
    if (!d && !a) continue;
    const n = Number(a);
    if (!d) return { error: "กรุณาใส่ชื่อรายการค่าใช้จ่าย" };
    if (d.length > 120) return { error: `ชื่อรายการ "${d.slice(0, 20)}…" ยาวเกินไป` };
    if (!isMoney(n, { allowZero: false }) || n > 10_000_000) return { error: `ยอด "${d}" ต้องมากกว่า 0` };
    push({ item_type: "other", description: d, quantity: 1, unit_price: n });
  }

  // 5) คืนค่าเช่าที่ออกบิลเลยวันย้ายออก: หักในบิลสุดท้ายได้ไม่เกินค่าใช้จ่ายข้างบน
  //    ส่วนที่เกินลดบิลที่ยังค้างก่อน เหลือเท่าไรจึงคืนเป็นเงินพร้อมเงินประกัน
  const open = await openBillsFor(supabase, id);
  if (open.error) return { error: "อ่านบิลที่ค้างไม่สำเร็จ กรุณาลองใหม่" };
  let settled = settleOpenBills(open.bills, 0);
  let creditText = "";
  let rentCreditSummary: MoveOutSummary["rent_credit"];
  if (bool(fd, "credit_on")) {
    const amount = num(fd, "credit_amount");
    if (amount !== null && !isMoney(amount)) return { error: "ยอดค่าเช่าที่คืนไม่ถูกต้อง" };
    if (amount && amount > 0) {
      const credit = rentCredit({ movedOut: date, billedUntil, monthlyRent: Number(c.monthly_rent), anchorDay, unitCode: c.unit_code });
      if (!credit) return { error: "ไม่มีค่าเช่าที่ออกบิลเลยวันย้ายออก ติ๊กการคืนค่าเช่าออก หรือรีเฟรชหน้า" };
      if (amount > credit.amount) return { error: `คืนค่าเช่าได้ไม่เกิน ${credit.amount.toFixed(2)} บาท` };
      const charges = roundMoney(items.reduce((a, it) => a + it.quantity * it.unit_price, 0));
      const { discount, extra } = splitRentCredit(amount, charges);
      if (discount > 0) push({ item_type: "discount", description: credit.description, quantity: 1, unit_price: discount });
      settled = settleOpenBills(open.bills, extra);
      creditText = credit.description;
      let extraPay = settled.cash;
      if (extraPay > 0) {
        // ส่วนที่คืนเป็นเงิน: คิดภาษีแบบบิลก่อนหน้าของสัญญานี้ (ผู้เช่าจ่ายส่วนนี้มาพร้อมภาษี)
        const { data: last } = await supabase
          .from("invoices")
          .select("vat_rate, vat_inclusive, wht_rate")
          .eq("contract_id", id)
          .neq("status", "void")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const vatRate = Number(last?.vat_rate ?? 0);
        const wht = Number(last?.wht_rate ?? 0) > 0;
        if (vatRate > 0 || wht) {
          extraPay = computeTax(settled.cash, { vat: vatRate > 0, inclusive: Boolean(last?.vat_inclusive), wht }, vatRate || undefined).total;
        }
      }
      rentCreditSummary = { description: credit.description, amount, discount, extra: extraPay };
    }
  }

  const refundMethod = str(fd, "refund_method");
  if (refundMethod && refundMethod !== "cash" && refundMethod !== "transfer") return { error: "ช่องทางคืนเงินไม่ถูกต้อง" };
  const refundRef = (str(fd, "refund_reference") ?? "").slice(0, 100) || null;
  const note = (str(fd, "note") ?? "").slice(0, 300) || null;
  const useDeposit = bool(fd, "use_deposit");
  const summary: MoveOutSummary = {
    status,
    note,
    // บิลค้างก่อนย้ายออก (เก็บไว้ในใบสรุป)
    unpaid: settled.bills.map((u) => ({
      invoice_no: u.invoice_no,
      outstanding: u.outstanding,
      ...(u.waived > 0 ? { waived: u.waived } : {}),
      ...(u.creditTotal > 0 ? { credit: u.creditTotal } : {}),
    })),
    items: summaryItems,
    meters,
    use_deposit: useDeposit,
    refund_method: (refundMethod as "cash" | "transfer" | null) ?? null,
    refund_reference: refundMethod === "transfer" ? refundRef : null,
    ...(rentCreditSummary ? { rent_credit: rentCreditSummary } : {}),
  };

  const { data: finalId, error } = await supabase.rpc("move_out", {
    p_contract_id: id,
    p_moved_out_on: date,
    p_items: items,
    p_use_deposit: useDeposit,
    p_refund_method: refundMethod,
    p_refund_reference: refundMethod === "transfer" ? refundRef : null,
    p_note: note,
    p_summary: summary,
    p_status: status,
    // มีบิลค้าง = ต้องใช้ move_out ของ 0038 (ตัวเก่าคืนเงินผิด) · ไม่มีบิลค้าง ตัวเก่าได้ผลเหมือนกัน จึงไม่ต้องรอรันไฟล์
    ...(settled.bills.length
      ? { p_credits: settled.bills.filter((b) => b.credit > 0).map((b) => ({ invoice_id: b.id, description: creditText, amount: b.credit })) }
      : {}),
  });
  if (error) {
    if (["PGRST202", "42883"].includes(error.code ?? "")) {
      return {
        error: settled.bills.length
          ? "ผู้เช่ายังมีบิลค้าง ต้องรันไฟล์ 0038_move_out_open_bills.sql ใน Supabase ก่อน (ไม่งั้นยอดคืนเงินจะผิด)"
          : "ต้องรันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน",
      };
    }
    return { error: thaiError(error, "บันทึกการย้ายออกไม่สำเร็จ") };
  }

  // ผูกเลขมิเตอร์และค่าปรับกับบิลสุดท้าย (ไม่คิดซ้ำ)
  if (finalId) {
    await markReadingsBilled(supabase, utils.flatMap((u) => u.reading_ids), String(finalId));
    await recordLateFees(supabase, String(finalId), late.map((f) => ({ invoice_id: f.invoice_id, until: f.until, days: f.days, amount: f.amount })));
  }

  revalidatePath("/", "layout");
  redirect(`/contracts/${id}?movedout=1`);
}
