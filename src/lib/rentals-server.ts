import "server-only";
import { categorySql } from "./categories";
import { hasBookingTerms, type RentalEntry } from "./rental-entries";
import { thaiError } from "./errors";
import type { createClient } from "./supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * สร้างแบบใหม่ (unit_types) ของรายการที่ยังไม่มีในกิจการ · คืนรหัสแบบของทุกรายการตามลำดับ
 * undo = ลบแบบที่เพิ่งสร้าง (ใช้เมื่อขั้นถัดไปไม่สำเร็จ จะได้ไม่มีแบบว่างค้างอยู่)
 */
export async function ensureTypes(supabase: Db, entries: RentalEntry[]): Promise<{ codes: string[]; undo: () => Promise<void> } | { error: string }> {
  const { data, error } = await supabase.from("unit_types").select("code, name, code_prefix, sort_order");
  if (error) return { error: thaiError(error, "โหลดรายการเดิมไม่สำเร็จ") };
  const have = (data ?? []) as { code: string; name: string; code_prefix: string; sort_order: number }[];
  const missing = entries.find((e) => e.typeCode && !have.some((t) => t.code === e.typeCode));
  if (missing) return { error: `ไม่พบ "${missing.name}" แล้ว กรุณารีเฟรชหน้านี้` };

  const fresh = entries.filter((e) => !e.typeCode);
  for (const e of fresh) {
    if (have.some((t) => t.name.trim() === e.name)) return { error: `มี "${e.name}" อยู่แล้ว เลือกจากแบบที่มี หรือตั้งชื่ออื่น` };
    if (have.some((t) => t.code.toUpperCase() === e.prefix || t.code_prefix.toUpperCase() === e.prefix))
      return { error: `อักษรหน้ารหัส ${e.prefix} ใช้กับแบบอื่นอยู่แล้ว กรุณาเปลี่ยน` };
  }
  if (fresh.length) {
    const last = Math.max(0, ...have.map((t) => t.sort_order));
    const { error: insErr } = await supabase.from("unit_types").insert(
      fresh.map((e, i) => ({
        code: e.prefix,
        name: e.name,
        kind: e.category === "parking" ? "parking" : "storage",
        category: e.category,
        size_label: e.size || null,
        code_prefix: e.prefix,
        // รายวัน: คอลัมน์นี้เก็บราคาต่อวัน
        default_monthly_price: e.price,
        rate_period: e.period,
        default_deposit: hasBookingTerms(e) ? (e.deposit ?? 0) : 0,
        late_fee: hasBookingTerms(e) ? (e.lateFee ?? 0) : 0,
        sort_order: last + i + 1,
      })),
    );
    if (insErr) {
      if (/unit_types_category_check|category/.test(insErr.message ?? "") && insErr.code !== "42501")
        return { error: `ฐานข้อมูลยังไม่รองรับหมวดนี้ กรุณารันไฟล์ ${categorySql(fresh.map((e) => e.category))} ใน Supabase > SQL Editor ก่อน` };
      return { error: thaiError(insErr, "สร้างรายการใหม่ไม่สำเร็จ") };
    }
  }
  return {
    codes: entries.map((e) => e.typeCode ?? e.prefix),
    undo: async () => {
      if (fresh.length) await supabase.from("unit_types").delete().in("code", fresh.map((e) => e.prefix));
    },
  };
}
