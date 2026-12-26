import { roundMoney } from "./money";
import type { createClient } from "./supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/** ส่วนลดที่กรอก: เป็นบาท หรือเป็น % ของยอด */
export type Discount = { unit: "baht" | "percent"; text: string };
export const NO_DISCOUNT: Discount = { unit: "baht", text: "" };

/** ลดกี่บาท จากยอด base */
export function discountAmount(d: Discount | null | undefined, base: number) {
  const n = Number(d?.text) || 0;
  if (!d || n <= 0) return 0;
  return d.unit === "percent" ? roundMoney((base * Math.min(n, 100)) / 100) : roundMoney(n);
}

/** ข้อความในบิล เช่น "ส่วนลด 10%" */
export const discountLabel = (d: Discount) => (d.unit === "percent" && Number(d.text) > 0 ? `ส่วนลด ${Math.min(Number(d.text), 100)}%` : "ส่วนลด");

/** ข้อความที่ระบบตั้งให้ (ผู้ใช้ยังไม่ได้พิมพ์ชื่อโปรเอง) */
export const isAutoLabel = (s: string) => /^ส่วนลด( [\d.]+%)?$/.test(s.trim());

export const DISCOUNT_SQL_TEXT = "ยังใส่ส่วนลดไม่ได้ กรุณารันไฟล์ 0045_item_terms.sql ใน Supabase > SQL Editor ก่อน";
/** ยังไม่มีคอลัมน์หรือคำสั่งของ 0045 */
export const missingDiscount = (e: { code?: string } | null | undefined) => ["PGRST204", "PGRST202", "42703", "42883"].includes(e?.code ?? "");

/** ส่วนลดของการจอง (อ่านจากตาราง bookings ตรงๆ เพราะ v_bookings ไม่มีช่องนี้) · ยังไม่ได้รัน 0045 = 0 */
export async function bookingDiscount(supabase: Db, id: string): Promise<number> {
  const { data, error } = await supabase.from("bookings").select("discount").eq("id", id).maybeSingle();
  return error ? 0 : Number((data as { discount: unknown } | null)?.discount) || 0;
}
