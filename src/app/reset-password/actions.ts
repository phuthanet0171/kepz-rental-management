"use server";

import { thaiError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

/** ตั้งรหัสผ่านใหม่หลังยืนยันตัวตนจากอีเมลลืมรหัสผ่าน (ใช้กฎเดียวกับตอนสมัคร) */
export async function setNewPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const pw = String(fd.get("password") ?? "");
  const again = String(fd.get("confirm") ?? "");
  if (pw.length < 8 || !/\d/.test(pw)) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว และมีตัวเลขอย่างน้อย 1 ตัว" };
  if (pw !== again) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "ลิงก์หมดอายุแล้ว กรุณาขอลิงก์ตั้งรหัสผ่านใหม่อีกครั้ง" };
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) {
    if (error.message.includes("different from the old")) return { error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม" };
    return { error: thaiError(error, "ตั้งรหัสผ่านใหม่ไม่สำเร็จ") };
  }
  return { ok: true, message: "ตั้งรหัสผ่านใหม่แล้ว" };
}
