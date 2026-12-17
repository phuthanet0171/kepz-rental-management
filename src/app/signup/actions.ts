"use server";

import { redirect } from "next/navigation";
import { DEMO_SAVE_ERROR, isDemo } from "@/lib/demo/mode";
import { SIGNUP_OPEN } from "@/lib/features";
import { PRIVACY_VERSION } from "@/lib/legal";
import { confirmUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const CLOSED = "ตอนนี้ปิดรับสมัครเอง บัญชีใหม่สร้างโดยผู้ดูแลระบบเท่านั้น";

/**
 * สมัครใช้งาน: สร้างบัญชี + กิจการใหม่ของผู้สมัคร (ฐานข้อมูลสร้างกิจการให้จาก metadata kepz_signup)
 * แล้วพาไปตั้งค่ากิจการ · ถ้าโปรเจกต์ Supabase ยังเปิดยืนยันอีเมล จะบอกให้ไปกดลิงก์ในอีเมลก่อน
 */
export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!SIGNUP_OPEN) return { error: CLOSED };
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm_password") ?? "");

  if (!name) return { error: "กรุณาใส่ชื่อของคุณ" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "รูปแบบอีเมลไม่ถูกต้อง" };
  if (password.length < 8 || !/\d/.test(password)) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว และมีตัวเลขอย่างน้อย 1 ตัว" };
  if (confirm !== password) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };
  if (fd.get("accept_privacy") !== "on") return { error: "กรุณาอ่านและยอมรับนโยบายความเป็นส่วนตัวก่อนสมัคร" };
  if (isDemo) return { error: DEMO_SAVE_ERROR };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // กดลิงก์ในอีเมลแล้วเข้าสู่ระบบให้ และพาไปตั้งค่ากิจการต่อทันที
    // เก็บว่ายอมรับนโยบายฉบับไหน เมื่อไร (หลักฐานตาม PDPA) ไว้กับบัญชี
    options: {
      data: { kepz_signup: "true", display_name: name, privacy_version: PRIVACY_VERSION, privacy_accepted_at: new Date().toISOString() },
      emailRedirectTo: await confirmUrl("/start"),
    },
  });

  if (error) {
    const msg = error.message ?? "";
    if (/already registered|already been registered|user_already_exists|email_exists/i.test(msg)) {
      return { error: "อีเมลนี้สมัครไว้แล้ว กรุณาเข้าสู่ระบบแทน" };
    }
    if (/signups? (are )?not allowed|signup_disabled/i.test(msg)) return { error: "ตอนนี้ยังไม่เปิดรับสมัคร กรุณาลองใหม่ภายหลัง" };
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
    // ต้องยืนยันอีเมลก่อน: หน้าสมัครเปลี่ยนเป็นหน้า "เช็กอีเมล" (message = อีเมลที่ส่งไป)
    return { ok: true, message: email };
  }
  redirect("/start");
}

/** ส่งอีเมลยืนยันอีกครั้ง (ไม่บอกว่าอีเมลนี้มีบัญชีหรือไม่ เพื่อไม่ให้ใช้เดาอีเมลคนอื่น) */
export async function resendConfirmation(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!SIGNUP_OPEN) return { error: CLOSED };
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "รูปแบบอีเมลไม่ถูกต้อง" };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: await confirmUrl("/start") } });
  if (error && /rate limit|too many|seconds/i.test(error.message ?? "")) {
    return { error: "ส่งถี่เกินไป รอประมาณ 1 นาทีแล้วลองใหม่" };
  }
  return { ok: true, message: `ส่งลิงก์ยืนยันใหม่ไปที่ ${email} แล้ว` };
}

/**
 * ยืนยันอีเมลด้วยรหัสในอีเมล (พิมพ์ในหน้าเดิม ไม่ต้องสลับไปกดลิงก์)
 * ต้องใส่ {{ .Token }} ในแม่แบบอีเมล "Confirm signup" ของ Supabase · ความยาวรหัส 6–10 หลักตามที่ตั้งใน Supabase
 */
export async function verifySignupCode(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!SIGNUP_OPEN) return { error: CLOSED };
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const token = String(fd.get("code") ?? "").replace(/\D/g, "");
  if (!email) return { error: "ไม่พบอีเมล กรุณาสมัครใหม่อีกครั้ง" };
  if (token.length < 6 || token.length > 10) return { error: "กรุณาใส่รหัสตัวเลขจากอีเมลให้ครบ" };

  const supabase = await createClient();
  // รุ่นใหม่ของ Supabase ใช้ type "email" กับรหัสยืนยันการสมัคร · รุ่นเก่าใช้ "signup"
  let { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) ({ error } = await supabase.auth.verifyOtp({ email, token, type: "signup" }));
  if (error) {
    if (/rate limit|too many/i.test(error.message ?? "")) return { error: "ลองถี่เกินไป รอสักครู่แล้วลองใหม่" };
    return { error: "รหัสไม่ถูกต้องหรือหมดอายุแล้ว ตรวจรหัสอีกครั้ง หรือกด “ส่งอีเมลยืนยันใหม่”" };
  }
  redirect("/start");
}
