import { isSupabaseConfigured } from "../supabase/env";

/**
 * โหมดทดลอง: ใช้ข้อมูลสมมติแทนฐานข้อมูล ไม่ต้องเข้าสู่ระบบ บันทึกอะไรไม่ได้
 * - เปิดเองเมื่อยังไม่ได้ต่อ Supabase (เช่น Vercel ที่ยังไม่ใส่ค่า)
 * - หรือตั้ง NEXT_PUBLIC_KEPZ_DEMO=1 เพื่อทดลองบนเครื่อง (ไม่แตะฐานข้อมูลจริงเลย แม้จะมีค่า Supabase อยู่)
 */
export const isDemo = process.env.NEXT_PUBLIC_KEPZ_DEMO === "1" || !isSupabaseConfigured;

export const DEMO_USER = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "owner@demo.kepz",
  display_name: "เจ้าของ (ทดลอง)",
};

export const DEMO_SAVE_ERROR = "โหมดทดลอง: บันทึกหรือแก้ไขข้อมูลไม่ได้ (ข้อมูลทั้งหมดเป็นตัวอย่าง)";
