import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createDemoClient } from "../demo/client";
import { isDemo } from "../demo/mode";
import { supabaseUrl } from "./env";

/**
 * Supabase client สิทธิ์ผู้ดูแล ใช้เฉพาะฝั่งเซิร์ฟเวอร์ (จัดการบัญชีผู้ใช้)
 * ข้าม RLS ทั้งหมด — ทุกที่ที่เรียกต้องตรวจว่าเป็น Owner ก่อนเสมอ
 */
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const isAdminConfigured = isDemo || Boolean(supabaseUrl && secretKey);

const realClient = () =>
  createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

export function createAdminClient(): ReturnType<typeof realClient> {
  if (isDemo) return createDemoClient() as unknown as ReturnType<typeof realClient>;
  if (!isAdminConfigured) throw new Error("ยังไม่ได้ตั้งค่า SUPABASE_SECRET_KEY");
  return realClient();
}
