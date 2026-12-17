"use server";

import { revalidatePath } from "next/cache";
import { ownerOnlyError } from "@/lib/auth";
import { round2 } from "@/lib/bookings";
import { DAILY_MISSING_TEXT, dailyMissing, getDailyTypeCodes } from "@/lib/daily-fees";
import { thaiError } from "@/lib/errors";
import { isDate, isMoney, num, reqStr, str } from "@/lib/form";
import { addDays, todayTH } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const METHODS = ["transfer", "cash", "credit_card"] as const;

/** สำเร็จ: id = ใบเสร็จที่เพิ่งออก (เปิดพิมพ์/ส่งให้ลูกค้าต่อได้) */
function done(message: string, id?: string): ActionState {
  revalidatePath("/daily");
  revalidatePath("/payments");
  revalidatePath("/");
  return { ok: true, message, id };
}

/* ===== เก็บค่าเช่ารายวัน 1 แผง ===== */
export async function collectDailyFee(_: ActionState, fd: FormData): Promise<ActionState> {
  const unitId = reqStr(fd, "unit_id");
  const name = (str(fd, "payer_name") ?? "").trim();
  const phone = (str(fd, "payer_phone") ?? "").trim();
  const amount = num(fd, "amount");
  const method = reqStr(fd, "method");
  const date = reqStr(fd, "fee_date") || todayTH();
  const note = (str(fd, "note") ?? "").trim();

  if (!unitId) return { error: "กรุณาเลือกแผง" };
  if (!name) return { error: "กรุณาใส่ชื่อคนเช่า" };
  if (name.length > 120) return { error: "ชื่อยาวเกินไป" };
  if (phone.length > 30) return { error: "เบอร์โทรยาวเกินไป" };
  if (!isMoney(amount, { allowZero: false })) return { error: "กรุณาใส่ค่าเช่าที่รับ" };
  if (!(METHODS as readonly string[]).includes(method)) return { error: "กรุณาเลือกวิธีรับเงิน" };
  // เก็บย้อนหลังได้ไม่เกิน 60 วัน · ล่วงหน้าไม่เกิน 30 วัน (กันพิมพ์วันที่ผิด)
  const today = todayTH();
  if (!isDate(date) || date < addDays(today, -60) || date > addDays(today, 30)) return { error: "วันที่ไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data: unit } = await supabase.from("units").select("id, unit_type_code, is_active").eq("id", unitId).maybeSingle();
  if (!unit) return { error: "ไม่พบแผงนี้" };
  if (!(unit as { is_active: boolean }).is_active) return { error: "แผงนี้ปิดใช้งานอยู่" };
  const daily = await getDailyTypeCodes();
  if (!daily.has((unit as { unit_type_code: string }).unit_type_code)) return { error: "แผงนี้ให้เช่ารายเดือน ใช้การทำสัญญาแทน" };

  // แผงเดียวกัน วันเดียวกัน เก็บไปแล้ว: ต้องยืนยันก่อน (กันเก็บซ้ำ · ตลาดเช้า/เย็นเก็บ 2 รอบได้)
  if (fd.get("again") !== "1") {
    const { data: dup, error: dupErr } = await supabase
      .from("daily_fees")
      .select("payer_name, receipt_no")
      .eq("unit_id", unitId)
      .eq("fee_date", date)
      .eq("is_void", false)
      .limit(1);
    if (dupErr) return { error: dailyMissing(dupErr) ? DAILY_MISSING_TEXT : thaiError(dupErr, "ตรวจรายการเดิมไม่สำเร็จ") };
    const d = dup?.[0] as { payer_name: string; receipt_no: string } | undefined;
    if (d) return { error: `แผงนี้เก็บค่าเช่าวันนี้ไปแล้ว (${d.payer_name} · ${d.receipt_no}) ถ้าจะเก็บอีกรอบ ให้ติ๊ก "เก็บเพิ่มอีกรอบ"` };
  }

  const { data, error } = await supabase
    .from("daily_fees")
    .insert({
      unit_id: unitId,
      fee_date: date,
      payer_name: name,
      payer_phone: phone || null,
      amount: round2(amount),
      method,
      note: note ? note.slice(0, 500) : null,
    })
    .select("id, receipt_no")
    .single();
  if (error || !data) return { error: dailyMissing(error) ? DAILY_MISSING_TEXT : thaiError(error, "บันทึกค่าเช่าไม่สำเร็จ") };
  return done(`ใบเสร็จ ${data.receipt_no}`, data.id as string);
}

/* ===== ยกเลิกใบเสร็จค่าเช่ารายวัน (เจ้าของเท่านั้น) ===== */
export async function voidDailyFee(_: ActionState, fd: FormData): Promise<ActionState> {
  const denied = await ownerOnlyError();
  if (denied) return { error: denied };
  const id = reqStr(fd, "id");
  const reason = (str(fd, "reason") ?? "").trim();
  if (!id) return { error: "ไม่พบใบเสร็จ" };
  if (!reason) return { error: "กรุณาใส่เหตุผลที่ยกเลิก" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_fees")
    .update({ is_void: true, void_reason: reason.slice(0, 300), voided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("is_void", false)
    .select("id");
  if (error) return { error: thaiError(error, "ยกเลิกใบเสร็จไม่สำเร็จ") };
  if (!data?.length) return { error: "ใบเสร็จนี้ยกเลิกไปแล้ว หรือไม่พบ" };
  return done("ยกเลิกใบเสร็จแล้ว");
}
