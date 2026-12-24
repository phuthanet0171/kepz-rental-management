import "server-only";
import { DEMO_SAVE_ERROR, isDemo } from "@/lib/demo/mode";
import { createClient } from "@/lib/supabase/server";

/**
 * รูปบัตรประชาชนของผู้เช่า (0039_tenant_id_card.sql) · bucket ส่วนตัว "tenant-ids" ไฟล์ {org_id}/...
 * เปิดดูได้เฉพาะเจ้าของ ผ่านลิงก์ที่หมดอายุเร็ว และขอลิงก์ตอนกดดูเท่านั้น (ไม่ฝังไว้ในหน้า)
 */
const BUCKET = "tenant-ids";
export const ID_CARD_SQL_TEXT = "ยังเก็บรูปบัตรไม่ได้ กรุณารันไฟล์ 0039_tenant_id_card.sql ใน Supabase > SQL Editor ก่อน";

type Db = Awaited<ReturnType<typeof createClient>>;

/** รัน 0039 แล้วหรือยัง (ยังไม่รัน = ไม่มีคอลัมน์ → ฟอร์มซ่อนช่องแนบรูป) */
export async function idCardReady(): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("tenants").select("id_card_path").limit(1);
  return !(error && (error.code === "42703" || error.code === "PGRST204"));
}

/** ไฟล์รูปบัตรจากฟอร์ม (ฝั่งหน้าเว็บย่อเป็น jpg แล้ว) · null = ไม่ได้แนบ */
export function readIdCard(fd: FormData): { file: File | null; error?: string } {
  const f = fd.get("id_card");
  if (!(f instanceof File) || f.size === 0) return { file: null };
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return { file: null, error: "รูปบัตรใช้ได้เฉพาะ .jpg .png หรือ .webp" };
  if (f.size > 2.5 * 1024 * 1024) return { file: null, error: "รูปบัตรใหญ่เกิน 2.5 MB ลองถ่ายใหม่อีกครั้ง" };
  return { file: f };
}

export async function uploadIdCard(supabase: Db, file: File): Promise<{ path: string } | { error: string }> {
  const { data: org, error: orgErr } = await supabase.rpc("current_org_id");
  if (orgErr?.message === DEMO_SAVE_ERROR) return { error: DEMO_SAVE_ERROR };
  if (orgErr || typeof org !== "string") return { error: "ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่" };
  const path = `${org}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (!error) return { path };
  if (/bucket not found/i.test(error.message)) return { error: ID_CARD_SQL_TEXT };
  return { error: "อัปโหลดรูปบัตรไม่สำเร็จ ลองใหม่อีกครั้ง" };
}

/** ลบไฟล์ (ไม่สำเร็จก็ไม่เป็นไร ไฟล์ยังเป็นส่วนตัวอยู่) */
export async function removeIdCard(supabase: Db, path: string | null | undefined) {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}

/** รูปบัตรในโหมดทดลอง: ภาพวาดที่เขียนชัดว่าเป็นตัวอย่าง ไม่ใช่หน้าตาบัตรจริง */
const DEMO_CARD = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 404"><rect width="640" height="404" rx="24" fill="#f6f5f1"/><circle cx="130" cy="180" r="62" fill="#ffd21f"/><rect x="230" y="128" width="320" height="26" rx="13" fill="#d8d5cc"/><rect x="230" y="178" width="240" height="26" rx="13" fill="#d8d5cc"/><rect x="230" y="228" width="280" height="26" rx="13" fill="#d8d5cc"/><text x="320" y="350" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="700" fill="#6b6b6b">รูปตัวอย่าง ไม่ใช่บัตรจริง</text></svg>',
)}`;

/** ลิงก์ดูรูป หมดอายุใน 2 นาที */
export async function signIdCard(supabase: Db, path: string): Promise<string | null> {
  if (isDemo) return DEMO_CARD;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 120);
  return data?.signedUrl ?? null;
}
