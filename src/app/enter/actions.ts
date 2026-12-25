"use server";

import { redirect } from "next/navigation";
import { DEMO_SAVE_ERROR, isDemo } from "@/lib/demo/mode";
import { SIGNUP_OPEN } from "@/lib/features";
import { googleReady, pendingGoogleUser } from "@/lib/google-login";
import { PRIVACY_VERSION } from "@/lib/legal";
import { safeNext } from "@/lib/safe-next";
import { siteOrigin } from "@/lib/site-url";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const NOT_READY = "ยังไม่เปิดให้เข้าด้วย Google กรุณาสมัครหรือเข้าสู่ระบบด้วยอีเมล";

/** กดปุ่ม Google: พาไปเลือกบัญชีที่ Google แล้วกลับมาที่ /auth/confirm?via=google */
export async function startGoogle(_: ActionState, fd: FormData): Promise<ActionState> {
  if (isDemo) return { error: DEMO_SAVE_ERROR };
  if (!isSupabaseConfigured || !SIGNUP_OPEN || !(await googleReady())) return { error: NOT_READY };
  const next = safeNext(fd.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await siteOrigin()}/auth/confirm?via=google&next=${encodeURIComponent(next)}`,
      // ให้เลือกบัญชีทุกครั้ง (เครื่องที่ใช้ร่วมกันหลายคน)
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("[google]", error?.message);
    return { error: "เปิดหน้า Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" };
  }
  redirect(data.url);
}

/** เข้าด้วย Google ครั้งแรก: บันทึกชื่อและการยอมรับนโยบาย สร้างกิจการ (0044) แล้วไปตั้งค่ากิจการ */
export async function finishGoogle(_: ActionState, fd: FormData): Promise<ActionState> {
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return { error: "กรุณาใส่ชื่อของคุณ" };
  if (name.length > 60) return { error: "ชื่อยาวได้ไม่เกิน 60 ตัวอักษร" };
  if (fd.get("accept_privacy") !== "on") return { error: "กรุณาอ่านและยอมรับนโยบายความเป็นส่วนตัวก่อน" };
  if (isDemo) return { error: DEMO_SAVE_ERROR };

  const supabase = await createClient();
  // กดซ้ำหรือเปิดค้างไว้หลายแท็บ: มีกิจการแล้วไปต่อได้เลย
  if (!(await pendingGoogleUser(supabase))) redirect("/");

  // หลักฐานตาม PDPA: ยอมรับนโยบายฉบับไหน เมื่อไร (เก็บแบบเดียวกับสมัครด้วยอีเมล) ต้องเก็บได้ก่อนจึงสร้างกิจการ
  const { error: metaError } = await supabase.auth.updateUser({
    data: { display_name: name, privacy_version: PRIVACY_VERSION, privacy_accepted_at: new Date().toISOString() },
  });
  if (metaError) {
    console.error("[google signup]", metaError.message);
    return { error: "บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" };
  }

  const { error } = await supabase.rpc("kepz_google_signup", { p_display_name: name });
  if (error) {
    // เห็นแถวของตัวเองไม่ได้แต่มีบัญชีอยู่ = บัญชีถูกปิด
    if (error.message.includes("KEPZ_HAS_ACCOUNT")) return { error: "บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" };
    console.error("[google signup]", error.code, error.message);
    if (error.code === "PGRST202") return { error: "ระบบยังไม่พร้อมรับสมัครด้วย Google กรุณาสมัครด้วยอีเมลไปก่อน" };
    return { error: "สร้างกิจการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" };
  }
  redirect("/start");
}

/** หน้ากรอกชื่อ: เลือกบัญชี Google ผิด กลับไปเลือกใหม่ */
export async function leaveGoogle() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/enter");
}
