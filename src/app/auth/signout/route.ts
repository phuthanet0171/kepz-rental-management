import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_NAME_PATH, pendingGoogleUser } from "@/lib/google-login";
import { createClient } from "@/lib/supabase/server";

/** ออกจากระบบแล้วพากลับหน้าเข้าสู่ระบบ — ใช้เมื่อบัญชีถูกปิดการใช้งานหรือไม่มีสิทธิ์แล้ว */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  // เข้าด้วย Google แล้วยังไม่ได้กรอกชื่อ (ปิดหน้าไปก่อน): พากลับไปกรอกต่อ ไม่ใช่บัญชีที่ถูกปิด
  if (await pendingGoogleUser(supabase)) return NextResponse.redirect(new URL(GOOGLE_NAME_PATH, request.url));
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login?inactive=1", request.url));
}
