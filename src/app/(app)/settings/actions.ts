"use server";

import { ownerOnlyError } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { thaiError } from "@/lib/errors";
import { isMoney, num, reqStr, str } from "@/lib/form";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { readContractTerms, readUtilityRates } from "@/lib/contract-terms-form";
import { isCategory } from "@/lib/categories";
import { parseDoc, serializeDoc } from "@/lib/contract-clauses";
import { formatPhone, thaiIdError } from "@/lib/thai-validate";

async function saveSettings(patch: Record<string, unknown>): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(patch).eq("id", 1);
  if (error) return { error: thaiError(error, "บันทึกการตั้งค่าไม่สำเร็จ") };
  revalidatePath("/", "layout");
  return { ok: true, message: "บันทึกแล้ว" };
}

export async function saveBusiness(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const name = reqStr(fd, "business_name");
  if (!name) return { error: "กรุณากรอกชื่อกิจการ" };
  const taxId = str(fd, "tax_id")?.replace(/[\s-]/g, "") ?? null;
  if (taxId) {
    const idErr = thaiIdError(taxId, "เลขประจำตัวผู้เสียภาษี");
    if (idErr) return { error: idErr };
  }
  const phone = str(fd, "business_phone");
  return saveSettings({
    business_name: name,
    business_address: str(fd, "business_address"),
    business_phone: phone ? formatPhone(phone) : null,
    business_email: str(fd, "business_email"),
    tax_id: taxId,
  });
}

export async function saveDocuments(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const prefixes = ["invoice_prefix", "receipt_prefix", "contract_prefix"].map((k) => reqStr(fd, k).toUpperCase());
  if (prefixes.some((p) => !/^[A-Z0-9-]{1,10}$/.test(p))) {
    return { error: "คำนำหน้าเลขเอกสารใช้ได้เฉพาะ A–Z, 0–9 และ - ไม่เกิน 10 ตัว" };
  }
  if (new Set(prefixes).size !== 3) return { error: "คำนำหน้าเลขเอกสารแต่ละประเภทต้องไม่ซ้ำกัน" };
  return saveSettings({
    invoice_prefix: prefixes[0],
    receipt_prefix: prefixes[1],
    contract_prefix: prefixes[2],
  });
}

export async function saveAlerts(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const due = num(fd, "due_soon_days");
  const exp = num(fd, "expiring_soon_days");
  if (due === null || !Number.isInteger(due) || due < 0 || due > 90) return { error: "จำนวนวันแจ้งออกบิลล่วงหน้าต้องอยู่ระหว่าง 0–90" };
  if (exp === null || !Number.isInteger(exp) || exp < 1 || exp > 180) return { error: "จำนวนวันแจ้งสัญญาใกล้หมดต้องอยู่ระหว่าง 1–180" };
  return saveSettings({ due_soon_days: due, expiring_soon_days: exp });
}

export async function saveContractSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const r = readContractTerms(fd, false);
  if ("error" in r) return { error: r.error };
  const patch: Record<string, unknown> = { ...r.patch };
  if (fd.has("deposit_months")) {
    const m = Number(fd.get("deposit_months"));
    if (!Number.isInteger(m) || m < 0 || m > 12) return { error: "จำนวนเดือนเงินประกันไม่ถูกต้อง" };
    patch.deposit_months = m;
  }
  return saveSettings(patch);
}

/**
 * การออกบิล (ต้องรัน 0028): วันตัดรอบ กำหนดชำระ ค่าปรับจ่ายช้า อัตราค่าน้ำค่าไฟ
 * apply_existing = เปลี่ยนวันตัดรอบของสัญญารายเดือนที่เช่าอยู่ด้วย (บิลถัดไปคิดตามจำนวนวันจนถึงวันตัดรอบใหม่)
 */
export async function saveBilling(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const cycleRaw = String(fd.get("bill_cycle_day") ?? "").trim();
  const cycle = cycleRaw === "" ? null : Number(cycleRaw);
  if (cycle !== null && (!Number.isInteger(cycle) || cycle < 1 || cycle > 28)) return { error: "วันตัดรอบบิลต้องเป็นวันที่ 1–28" };
  const patch: Record<string, unknown> = { bill_cycle_day: cycle };
  if (fd.get("due_mode") === "days") {
    const d = num(fd, "payment_due_days");
    if (d === null || !Number.isInteger(d) || d < 0 || d > 60) return { error: "จำนวนวันที่ให้ชำระต้องอยู่ระหว่าง 0–60 วัน" };
    patch.payment_due_days = d;
  } else {
    const day = num(fd, "rent_due_day");
    if (day === null || !Number.isInteger(day) || day < 1 || day > 31) return { error: "วันครบกำหนดชำระต้องเป็นวันที่ 1–31" };
    patch.rent_due_day = day;
    patch.payment_due_days = null;
  }
  const fee = num(fd, "late_fee_per_day");
  if (fee === null || !isMoney(fee)) return { error: "ค่าปรับชำระล่าช้าไม่ถูกต้อง (ถ้าไม่คิดค่าปรับ ใส่ 0)" };
  patch.late_fee_per_day = fee;
  const rates = readUtilityRates(fd);
  if ("error" in rates) return { error: rates.error };
  Object.assign(patch, rates.patch);

  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(patch).eq("id", 1);
  if (error) {
    if (["PGRST204", "42703"].includes(error.code ?? "")) {
      return { error: "ยังใช้ส่วนนี้ไม่ได้ กรุณารันไฟล์ 0028_billing_meters_moveout.sql ใน Supabase ก่อน" };
    }
    return { error: thaiError(error, "บันทึกการตั้งค่าไม่สำเร็จ") };
  }
  let applied = 0;
  if (fd.get("apply_existing") === "on") {
    // RLS: แก้ได้เฉพาะสัญญาของกิจการตัวเอง
    const { data, error: e2 } = await supabase
      .from("contracts")
      .update({ cycle_day: cycle })
      .eq("status", "active")
      .eq("billing_cycle", "monthly")
      .select("id");
    if (e2) return { error: thaiError(e2, "บันทึกแล้ว แต่เปลี่ยนวันตัดรอบของสัญญาที่เช่าอยู่ไม่สำเร็จ") };
    applied = data?.length ?? 0;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: applied ? `บันทึกแล้ว · เปลี่ยนวันตัดรอบสัญญาที่เช่าอยู่ ${applied} สัญญา` : "บันทึกแล้ว" };
}

/** บัญชีรับเงิน (ร้านเช่ารายวันที่ไม่มีสัญญารายเดือน) */
export async function savePaymentAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const bank = String(fd.get("bank_account") ?? "").trim().slice(0, 300);
  return saveSettings({ bank_account: bank || null });
}

const TEMPLATE_MAX = 30_000;

export async function saveContractTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const category = fd.get("category");
  const period = fd.get("period") === "short" ? "short" : "month";
  if (!isCategory(category)) return { error: "ประเภทสัญญาไม่ถูกต้อง" };
  const reset = fd.get("reset") === "1";
  // สัญญาแบบเลือกข้อ: เก็บเป็นรายการข้อ (JSON) แล้วระบบประกอบเป็นสัญญาตอนพิมพ์
  const doc = reset ? null : parseDoc(String(fd.get("template") ?? ""));
  if (!reset && !doc) return { error: "ข้อมูลสัญญาไม่ถูกต้อง ลองโหลดหน้านี้ใหม่" };
  if (doc?.clauses.some((c) => c.on && !c.title.trim() && c.text.trim()))
    return { error: "มีข้อที่เพิ่มเองยังไม่มีชื่อข้อ ใส่ชื่อข้อก่อนบันทึก" };
  const text = doc ? serializeDoc(doc) : "";
  if (text.length > TEMPLATE_MAX) return { error: `สัญญายาวเกิน ${TEMPLATE_MAX.toLocaleString()} ตัวอักษร` };

  const supabase = await createClient();
  // แต่ละกิจการเก็บสัญญาของตัวเอง (org_id ใส่ให้อัตโนมัติ · RLS ไม่ให้เห็นของกิจการอื่น)
  const { error } = reset
    ? await supabase.from("contract_templates").delete().eq("category", category).eq("period", period)
    : await supabase.from("contract_templates").upsert({ category, period, body: text }, { onConflict: "org_id,category,period" });
  if (error) {
    const missing = error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST204";
    // ยังไม่ได้รัน 0025: สัญญารายเดือนห้องเก็บของ/ที่จอดเก็บแบบเดิมได้
    if (missing && period === "month" && (category === "storage" || category === "parking")) {
      const col = category === "parking" ? "contract_template_parking" : "contract_template_storage";
      const r = await saveSettings({ [col]: reset ? null : text });
      if (r?.ok) r.message = reset ? "ใช้ข้อตกลงตั้งต้นแล้ว" : "บันทึกสัญญาแล้ว";
      return r;
    }
    if (missing) return { error: "ฐานข้อมูลยังไม่รองรับสัญญาแยกตามหมวด กรุณารันไฟล์ 0025_categories_templates.sql ใน Supabase ก่อน" };
    return { error: thaiError(error, "บันทึกสัญญาไม่สำเร็จ") };
  }
  // ฉบับเก่าใน settings ไม่ใช้แล้วเมื่อคืนค่า (ไม่งั้นจะกลับไปใช้ฉบับเก่าแทนแม่แบบตั้งต้น)
  if (reset && period === "month" && (category === "storage" || category === "parking")) {
    await saveSettings({ [category === "parking" ? "contract_template_parking" : "contract_template_storage"]: null });
  }
  revalidatePath("/settings/contract-template");
  return { ok: true, message: reset ? "ใช้ข้อตกลงตั้งต้นแล้ว" : "บันทึกสัญญาแล้ว สัญญาที่พิมพ์ต่อจากนี้ใช้ข้อตกลงใหม่ทันที" };
}

const WATERMARK_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

/** ลายน้ำบนเอกสาร: ส่งรูปมาเฉพาะตอนเปลี่ยน/ลบ เพื่อไม่ต้องอัปโหลดรูปเดิมซ้ำทุกครั้ง */
export async function saveWatermark(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };

  const patch: Record<string, unknown> = { enabled: fd.get("enabled") === "1", updated_at: new Date().toISOString() };
  if (fd.get("image_changed") === "1") {
    const image = String(fd.get("image") ?? "");
    if (image && (image.length > 2_400_000 || !WATERMARK_RE.test(image))) {
      return { error: "ไฟล์รูปไม่ถูกต้องหรือใหญ่เกินไป กรุณาเลือกรูปใหม่" };
    }
    patch.image = image || null;
  }
  // slider ที่ถูกปิดไว้จะไม่ถูกส่งมา = คงค่าเดิม
  const opacity = num(fd, "opacity");
  const size = num(fd, "size");
  if (opacity !== null) {
    if (!Number.isInteger(opacity) || opacity < 2 || opacity > 30) return { error: "ความเข้มต้องอยู่ระหว่าง 2–30%" };
    patch.opacity = opacity;
  }
  if (size !== null) {
    if (!Number.isInteger(size) || size < 20 || size > 90) return { error: "ขนาดต้องอยู่ระหว่าง 20–90%" };
    patch.size = size;
  }
  // ตำแหน่ง: ส่งมาเฉพาะเมื่อเลื่อนจากกลางหน้า หรือเคยเลื่อนไว้แล้ว
  if (fd.has("pos_x") && fd.has("pos_y")) {
    const px = num(fd, "pos_x");
    const py = num(fd, "pos_y");
    if (px === null || py === null || px < 0 || px > 100 || py < 0 || py > 100) return { error: "ตำแหน่งลายน้ำไม่ถูกต้อง" };
    patch.pos_x = Math.round(px);
    patch.pos_y = Math.round(py);
  }

  const supabase = await createClient();
  const { error } = await supabase.from("doc_watermark").update(patch).eq("id", 1);
  if (error) {
    if (error.message?.includes("pos_")) return { error: "การเลื่อนตำแหน่งลายน้ำต้องรันไฟล์ 0013_watermark_position.sql ใน Supabase ก่อน" };
    return { error: thaiError(error, "บันทึกลายน้ำไม่สำเร็จ") };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: patch.image === null ? "ลบลายน้ำแล้ว" : "บันทึกลายน้ำแล้ว เอกสารที่พิมพ์ต่อจากนี้จะมีลายน้ำ" };
}
