import type { createClient } from "./supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/** มัดจำและค่าปรับคืนช้า (ต่อวัน) เฉพาะชิ้น · null = ใช้ของแบบ */
export type ItemTerms = { deposit: number | null; late_fee: number | null };

export const ITEM_TERMS_SQL_TEXT = "ยังตั้งมัดจำและค่าปรับรายชิ้นไม่ได้ กรุณารันไฟล์ 0045_item_terms.sql ใน Supabase > SQL Editor ก่อน";

/** ยังไม่มีคอลัมน์ของ 0045 */
export const missingTerms = (e: { code?: string } | null | undefined) => e?.code === "PGRST204" || e?.code === "42703";

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** ค่าเฉพาะชิ้นของของเหล่านี้ (อ่านจากตาราง units ตรงๆ ไม่แตะ v_units) · null = ยังไม่ได้รัน 0045 */
export async function getItemTerms(supabase: Db, ids: string[]): Promise<Map<string, ItemTerms> | null> {
  const out = new Map<string, ItemTerms>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from("units").select("id, deposit, late_fee").in("id", ids.slice(i, i + 150));
    if (error) return null;
    for (const r of (data ?? []) as { id: string; deposit: unknown; late_fee: unknown }[]) out.set(r.id, { deposit: n(r.deposit), late_fee: n(r.late_fee) });
  }
  return out;
}

/** ค่าที่ใช้จริง: ของชิ้นนี้ ไม่งั้นของแบบ */
export function termsOf(own: ItemTerms | null | undefined, type: { default_deposit?: number | null; late_fee?: number | null } | null | undefined) {
  return {
    deposit: own?.deposit ?? (Number(type?.default_deposit) || 0),
    late_fee: own?.late_fee ?? (Number(type?.late_fee) || 0),
  };
}
