"use server";

import { redirect } from "next/navigation";
import { isDemo } from "@/lib/demo/mode";
import { confirmUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const DEMO = "โหมดทดลอง: ส่งอีเมลจริงไม่ได้ (ข้อมูลทั้งหมดเป็นตัวอย่าง)";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * ลืมรหัสผ่าน: ส่งอีเมลที่มีทั้งลิงก์และรหัสตัวเลข (ตามแม่แบบ "Reset Password" ใน Supabase)
 * ตอบเหมือนกันทุกกรณี ไม่บอกว่าอีเมลนี้มีบัญชีหรือไม่ (กันคนใช้เดาอีเมลของคนอื่น)
 */
export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "รูปแบบอีเมลไม่ถูกต้อง" };
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: await confirmUrl("/reset-password") });
  if (error && /rate limit|too many|seconds/i.test(error.message ?? "")) {
    return { error: "ขอถี่เกินไป รอประมาณ 1 นาทีแล้วลองใหม่" };
  }
  if (error && !/not found|no user/i.test(error.message ?? "")) console.error("[forgot-password]", error.message);
  return { ok: true, message: "ส่งอีเมลแล้ว" };
}

/** ใส่รหัสจากอีเมลในหน้าเดิม (ไม่ต้องสลับไปกดลิงก์) แล้วไปตั้งรหัสผ่านใหม่ */
export async function verifyResetCode(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const token = String(fd.get("code") ?? "").replace(/\D/g, "");
  if (!email) return { error: "ไม่พบอีเมล กรุณาขอรหัสใหม่อีกครั้ง" };
  if (token.length < 6 || token.length > 10) return { error: "กรุณาใส่รหัสตัวเลขจากอีเมลให้ครบ" };
  if (isDemo) return { error: DEMO };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "recovery" });
  if (error) {
    if (/rate limit|too many/i.test(error.message ?? "")) return { error: "ลองถี่เกินไป รอสักครู่แล้วลองใหม่" };
    return { error: "รหัสไม่ถูกต้องหรือหมดอายุแล้ว ตรวจรหัสอีกครั้ง หรือกด “ส่งอีเมลอีกครั้ง”" };
  }
  redirect("/reset-password");
}
