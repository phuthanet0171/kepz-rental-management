"use server";

import { revalidatePath } from "next/cache";
import { DEMO_SAVE_ERROR, isDemo } from "@/lib/demo/mode";
import { isDate, isMoney, num, str } from "@/lib/form";
import { addDays, todayTH } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/types";
import { loadPublicBill } from "./data";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 2_500_000;
/** แจ้งโอนที่รอตรวจได้พร้อมกันต่อบิล (กันกดส่งซ้ำ/สแปม) */
const MAX_PENDING = 3;

/**
 * ผู้เช่าแจ้งโอนจากลิงก์บิล (ไม่ได้เข้าสู่ระบบ): แนบสลิป + ยอด + วันที่โอน
 * ยังไม่นับเป็นเงินรับ จนกว่าเจ้าของ/พนักงานกด "ยืนยันรับเงิน" ในหน้าบิล
 */
export async function submitPaymentNotice(_: ActionState, fd: FormData): Promise<ActionState> {
  const token = str(fd, "token") ?? "";
  const bill = await loadPublicBill(token);
  if (!bill) return { error: "ลิงก์นี้ใช้ไม่ได้ กรุณาขอลิงก์ใหม่จากผู้ให้เช่า" };
  const { inv, invoiceId } = bill;
  const due = Number(inv.outstanding);
  if (!["unpaid", "partial"].includes(inv.status) || due <= 0) return { error: "บิลนี้ชำระครบแล้ว ไม่ต้องแจ้งโอน" };

  const amount = num(fd, "amount");
  if (!isMoney(amount, { allowZero: false })) return { error: "กรุณาใส่ยอดที่โอน" };
  if (amount > due) return { error: `ยอดที่โอนต้องไม่เกินยอดค้าง ${due.toLocaleString("th-TH")} บาท` };
  const paidOn = str(fd, "paid_on");
  const today = todayTH();
  if (!isDate(paidOn) || paidOn > today || paidOn < addDays(today, -60)) return { error: "กรุณาเลือกวันที่โอน (ไม่เกิน 60 วันที่ผ่านมา)" };

  const file = fd.get("slip");
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาแนบรูปสลิป" };
  if (!TYPES.includes(file.type)) return { error: "แนบได้เฉพาะรูป (JPG, PNG)" };
  if (file.size > MAX_BYTES) return { error: "รูปใหญ่เกินไป กรุณาแคปหน้าจอสลิปแล้วแนบใหม่" };

  if (bill.notices.filter((n) => n.status === "pending").length >= MAX_PENDING) {
    return { error: "ส่งสลิปไปแล้วหลายครั้ง กรุณารอผู้ให้เช่าตรวจก่อน" };
  }
  if (isDemo) return { error: DEMO_SAVE_ERROR };

  const db = createAdminClient();
  const path = `${invoiceId}/notice-${Date.now()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
  const { error: upErr } = await db.storage.from("slips").upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return { error: "อัปโหลดสลิปไม่สำเร็จ กรุณาลองใหม่" };

  const { error } = await db.from("payment_notices").insert({
    org_id: bill.orgId,
    invoice_id: invoiceId,
    amount,
    paid_on: paidOn,
    slip_path: path,
    note: str(fd, "note")?.slice(0, 200) ?? null,
  });
  if (error) {
    await db.storage.from("slips").remove([path]);
    // ยังไม่ได้รัน 0037
    if (error.code === "42P01" || /payment_notices/.test(error.message ?? "")) {
      return { error: "ผู้ให้เช่ายังไม่ได้เปิดรับแจ้งโอนทางลิงก์ กรุณาส่งสลิปทางแชทแทน" };
    }
    return { error: "ส่งสลิปไม่สำเร็จ กรุณาลองใหม่" };
  }
  revalidatePath(`/pay/${token}`);
  return { ok: true, message: "ส่งสลิปแล้ว ผู้ให้เช่าจะตรวจและออกใบเสร็จให้" };
}
