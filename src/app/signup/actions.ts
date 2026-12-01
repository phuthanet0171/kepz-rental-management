"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

/**
 * สมัครใช้งาน: สร้างบัญชี + กิจการใหม่ของผู้สมัคร (ฐานข้อมูลสร้างกิจการให้จาก metadata kepz_signup)
 * แล้วพาไปตั้งค่ากิจการ · ถ้าโปรเจกต์ Supabase ยังเปิดยืนยันอีเมล จะบอกให้ไปกดลิงก์ในอีเมลก่อน
 */
export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm_password") ?? "");

  if (!name) return { error: "กรุณาใส่ชื่อของคุณ" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "รูปแบบอีเมลไม่ถูกต้อง" };
  if (password.length < 8 || !/\d/.test(password)) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว และมีตัวเลขอย่างน้อย 1 ตัว" };
  if (confirm !== password) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { kepz_signup: "true", display_name: name } },
  });

  if (error) {
    const msg = error.message ?? "";
    if (/already registered|already been registered|user_already_exists|email_exists/i.test(msg)) {
      return { error: "อีเมลนี้สมัครไว้แล้ว กรุณาเข้าสู่ระบบแทน" };
    }
    if (/password/i.test(msg)) return { error: "รหัสผ่านไม่ปลอดภัยพอ กรุณาตั้งให้ยาวขึ้น" };
    if (/rate limit|too many/i.test(msg)) return { error: "สมัครถี่เกินไป กรุณารอสักครู่แล้วลองใหม่" };
    console.error("[signup]", msg);
    return { error: "สมัครไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" };
  }

  // Supabase ตอบสำเร็จแบบไม่มีตัวตน (identities ว่าง) เมื่ออีเมลนี้มีบัญชีอยู่แล้วและเปิดยืนยันอีเมลไว้
  if (data.user && data.user.identities?.length === 0) {
    return { error: "อีเมลนี้สมัครไว้แล้ว กรุณาเข้าสู่ระบบแทน" };
  }
  if (!data.session) {
    return { ok: true, message: `ส่งลิงก์ยืนยันไปที่ ${email} แล้ว กดลิงก์ในอีเมลแล้วกลับมาเข้าสู่ระบบ` };
  }
  redirect("/start");
}
