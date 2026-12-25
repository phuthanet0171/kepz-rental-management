import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_NAME_PATH, pendingGoogleUser } from "@/lib/google-login";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/**
 * ลิงก์ยืนยันอีเมลจาก Supabase (สมัครใช้งาน / ลืมรหัสผ่าน → next=/reset-password) พามาที่นี่
 * รองรับทั้งแบบ token_hash (แม่แบบอีเมลแบบใหม่) และ code (ค่าตั้งต้น) แล้วเข้าสู่ระบบให้เลย
 * จากนั้นไปหน้าที่ระบุใน next (ค่าตั้งต้น = ขั้นตั้งค่ากิจการ)
 * via=google: กลับมาจาก Google · คนใหม่ยังไม่มีกิจการ ไปกรอกชื่อก่อน
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const google = url.searchParams.get("via") === "google";
  const next = safeNext(url.searchParams.get("next"), google ? "/" : "/start");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const supabase = await createClient();

  let ok = false;
  if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  if (google) {
    if (!ok) {
      const cancelled = url.searchParams.get("error") === "access_denied";
      if (!cancelled) console.error("[google]", url.searchParams.get("error_description") ?? "exchange failed");
      return NextResponse.redirect(new URL(cancelled ? "/enter" : "/enter?google=failed", request.url));
    }
    return NextResponse.redirect(new URL((await pendingGoogleUser(supabase)) ? GOOGLE_NAME_PATH : next, request.url));
  }
  if (ok) return NextResponse.redirect(new URL(next, request.url));
  // ลิงก์ลืมรหัสผ่านหมดอายุ/ใช้ไปแล้ว: กลับไปขอลิงก์ใหม่ (เข้าสู่ระบบไม่ได้เพราะลืมรหัสอยู่)
  if (next === "/reset-password" || type === "recovery") {
    return NextResponse.redirect(new URL("/forgot-password?link=expired", request.url));
  }
  // ลิงก์หมดอายุ/ใช้ไปแล้ว/เปิดคนละเบราว์เซอร์: ให้เข้าสู่ระบบเอง (บัญชียืนยันแล้วก็เข้าได้เลย)
  return NextResponse.redirect(new URL(`/login?link=expired&next=${encodeURIComponent(next)}`, request.url));
}
