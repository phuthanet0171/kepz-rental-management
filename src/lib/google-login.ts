import "server-only";
import { isDemo } from "./demo/mode";
import { SIGNUP_OPEN } from "./features";
import { supabaseKey, supabaseUrl } from "./supabase/env";
import type { createClient } from "./supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** หน้ากรอกชื่อของคนที่เข้าด้วย Google ครั้งแรก */
export const GOOGLE_NAME_PATH = "/enter/name";

/**
 * เปิด Google ใน Supabase แล้วหรือยัง (ถามจากค่าสาธารณะของโปรเจกต์)
 * เจ้าของตั้งค่าเสร็จเมื่อไร ปุ่มใช้ได้ทันที ไม่ต้องแก้โค้ด · ถามไม่ได้ (เน็ตสะดุด) = ลองไปต่อ
 */
export async function googleReady(): Promise<boolean> {
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseKey },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return true;
    const body = (await res.json()) as { external?: { google?: boolean } };
    return body.external?.google !== false;
  } catch {
    return true;
  }
}

/**
 * คนที่ล็อกอินด้วย Google แล้วแต่ยังไม่มีกิจการ (ยังไม่ได้กรอกชื่อ) · คืน null ถ้าไม่ใช่
 * name = ชื่อจาก Google ใช้เติมในช่องให้เท่านั้น (ผู้ใช้แก้ค่านี้เองได้ ห้ามใช้ตัดสินสิทธิ์)
 */
export async function pendingGoogleUser(supabase: Client): Promise<{ name: string; email: string } | null> {
  if (isDemo || !SIGNUP_OPEN) return null;
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const providers = claims.app_metadata?.providers;
  if (!Array.isArray(providers) || !providers.includes("google")) return null;
  const { data: row, error } = await supabase.from("app_users").select("user_id").eq("user_id", claims.sub).maybeSingle();
  if (error || row) return null;
  const meta = claims.user_metadata ?? {};
  const name = [meta.full_name, meta.name].find((v): v is string => typeof v === "string" && v.trim() !== "") ?? "";
  return { name: name.trim().slice(0, 60), email: claims.email ?? "" };
}
