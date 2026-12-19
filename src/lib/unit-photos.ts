import { createClient } from "@/lib/supabase/server";

/**
 * รูปของให้เช่า (0036_unit_photos.sql): units.photos = ไฟล์ใน bucket "unit-photos" (รูปแรก = รูปหลักบนการ์ด)
 * ยังไม่รัน 0036 = ไม่มีคอลัมน์ photos → ถือว่ายังไม่มีรูป หน้าเว็บแสดงไอคอนแทน
 */
export const UNIT_PHOTO_BUCKET = "unit-photos";
export const MAX_UNIT_PHOTOS = 8;
export const UNIT_PHOTO_SQL_TEXT = "ยังเพิ่มรูปไม่ได้ กรุณารันไฟล์ 0036_unit_photos.sql ใน Supabase > SQL Editor ก่อน";

export type UnitPhoto = { path: string; url: string };

/** ลิงก์ชั่วคราว (1 ชม.) ของรูปแต่ละชิ้น · ระบุสาขา (ทุกชิ้นที่มีรูป) หรือ id ที่ต้องการ */
export async function getUnitPhotos(by: { branchId: string } | { ids: string[] }): Promise<Map<string, UnitPhoto[]>> {
  const out = new Map<string, UnitPhoto[]>();
  if ("ids" in by && by.ids.length === 0) return out;
  const supabase = await createClient();
  let q = supabase.from("units").select("id, photos").neq("photos", "{}");
  q = "ids" in by ? q.in("id", by.ids) : q.eq("branch_id", by.branchId);
  const { data, error } = await q;
  if (error || !data) return out;
  const rows = (data as { id: string; photos?: string[] | null }[]).filter((r) => r.photos?.length);
  const paths = rows.flatMap((r) => r.photos!);
  if (!paths.length) return out;
  const { data: signed } = await supabase.storage.from(UNIT_PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  const urlOf = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  for (const r of rows) {
    const list = r.photos!.flatMap((path) => (urlOf.has(path) ? [{ path, url: urlOf.get(path)! }] : []));
    if (list.length) out.set(r.id, list);
  }
  return out;
}

/** รูปหลักของสิ่งของในประเภทที่ระบุ (ไม่เกิน limit ชิ้น) สำหรับภาพปกหมวด · ไม่มี/ยังไม่รัน 0036 = [] */
export async function getCoverPhotos(typeCodes: string[], branchId: string | null, limit = 3): Promise<string[]> {
  if (!typeCodes.length) return [];
  const supabase = await createClient();
  let q = supabase.from("units").select("id, photos").in("unit_type_code", typeCodes).neq("photos", "{}");
  if (branchId) q = q.eq("branch_id", branchId);
  const { data, error } = await q.order("code").limit(limit);
  if (error || !data) return [];
  const paths = (data as { photos?: string[] | null }[]).flatMap((r) => (r.photos?.[0] ? [r.photos[0]] : []));
  if (!paths.length) return [];
  const { data: signed } = await supabase.storage.from(UNIT_PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  return (signed ?? []).flatMap((s) => (s.signedUrl ? [s.signedUrl] : []));
}
