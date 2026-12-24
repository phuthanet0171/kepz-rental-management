import "server-only";
import { isOwner } from "@/lib/auth";
import { DEMO_SAVE_ERROR, isDemo } from "@/lib/demo/mode";
import { isDate, str } from "@/lib/form";
import { thDate } from "@/lib/format";
import { docLabel, docsOf, docStatus, type DocKind } from "@/lib/rental-docs";
import { createClient } from "@/lib/supabase/server";
import type { Tenant } from "@/lib/types";

/**
 * รูปบัตรของผู้เช่า: บัตรประชาชน (0039) และใบขับขี่ (0040) · bucket ส่วนตัว "tenant-ids" ไฟล์ {org_id}/...
 * เปิดดูได้เฉพาะเจ้าของ: ดูบนหน้าเว็บผ่านลิงก์ที่หมดอายุเร็ว หรือแนบท้ายสัญญาตอนเปิดหน้าพิมพ์
 */
const BUCKET = "tenant-ids";

type Db = Awaited<ReturnType<typeof createClient>>;

/** แต่ละบัตรเก็บที่คอลัมน์ไหน มาจากช่องไหนในฟอร์ม และต้องรัน SQL ไฟล์ไหน */
export const CARD = {
  id: { column: "id_card_path", field: "id_card", sql: "0039_tenant_id_card.sql" },
  license: { column: "license_path", field: "license_photo", sql: "0040_tenant_license.sql" },
} as const;

export const readKind = (v: unknown): DocKind => (v === "license" ? "license" : "id");
export const cardSqlText = (kind: DocKind) => `ยังเก็บรูปนี้ไม่ได้ กรุณารันไฟล์ ${CARD[kind].sql} ใน Supabase > SQL Editor ก่อน`;

/** รัน SQL ของบัตรนี้แล้วหรือยัง (ยังไม่รัน = ไม่มีคอลัมน์ → ฟอร์มซ่อนช่องแนบรูป) */
export async function cardReady(kind: DocKind): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("tenants").select(CARD[kind].column).limit(1);
  return !(error && (error.code === "42703" || error.code === "PGRST204"));
}

/** ไฟล์รูปบัตรจากฟอร์ม (ฝั่งหน้าเว็บย่อเป็น jpg แล้ว) · null = ไม่ได้แนบ */
export function readCard(fd: FormData, kind: DocKind): { file: File | null; error?: string } {
  const f = fd.get(CARD[kind].field);
  if (!(f instanceof File) || f.size === 0) return { file: null };
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return { file: null, error: "รูปบัตรใช้ได้เฉพาะ .jpg .png หรือ .webp" };
  if (f.size > 2.5 * 1024 * 1024) return { file: null, error: "รูปบัตรใหญ่เกิน 2.5 MB ลองถ่ายใหม่อีกครั้ง" };
  return { file: f };
}

/** ค่าที่บันทึกลงแถวผู้เช่าเมื่อแนบบัตรนี้ (ใบขับขี่มีวันหมดอายุด้วย) */
export function cardValues(fd: FormData, kind: DocKind, path: string): { values: Record<string, string | null> } | { error: string } {
  if (kind === "id") return { values: { id_card_path: path } };
  const expires = str(fd, "license_expires_on");
  if (expires && !isDate(expires)) return { error: "วันหมดอายุใบขับขี่ไม่ถูกต้อง" };
  return { values: { license_path: path, license_expires_on: expires } };
}

export async function uploadCard(supabase: Db, file: File): Promise<{ path: string } | { error: string }> {
  const { data: org, error: orgErr } = await supabase.rpc("current_org_id");
  if (orgErr?.message === DEMO_SAVE_ERROR) return { error: DEMO_SAVE_ERROR };
  if (orgErr || typeof org !== "string") return { error: "ไม่พบกิจการของบัญชีนี้ กรุณาเข้าสู่ระบบใหม่" };
  const path = `${org}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (!error) return { path };
  if (/bucket not found/i.test(error.message)) return { error: cardSqlText("id") };
  return { error: "อัปโหลดรูปบัตรไม่สำเร็จ ลองใหม่อีกครั้ง" };
}

/** ลบไฟล์ (ไม่สำเร็จก็ไม่เป็นไร ไฟล์ยังเป็นส่วนตัวอยู่) */
export async function removeCard(supabase: Db, path: string | null | undefined) {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}

/**
 * บัตรที่ต้องใช้กับการเช่านี้ (ตอนจองหรือทำสัญญา): มีแล้วใช้ใบเดิม · ยังไม่มีหรือหมดอายุ = ต้องแนบมากับฟอร์ม
 * พนักงานแนบใบที่ขาดหรือใบแทนใบหมดอายุได้ · เปลี่ยนรูปที่ยังใช้ได้อยู่ ทำได้เฉพาะเจ้าของ
 * คืน null = ผ่าน · ข้อความ = เช่าไม่ได้เพราะอะไร
 */
export async function requireCard(supabase: Db, tenantId: string, kind: DocKind, on: string, fd: FormData): Promise<string | null> {
  const card = readCard(fd, kind);
  if (card.error) return card.error;
  // select * : ยังไม่รัน SQL (ไม่มีคอลัมน์) ก็อ่านได้
  const { data } = await supabase.from("tenants").select("*").eq("id", tenantId).maybeSingle();
  if (!data) return "ไม่พบผู้เช่ารายนี้ อาจถูกลบไปแล้ว";
  const t = data as Tenant;
  const old = t[CARD[kind].column];
  if (old === undefined) return card.file ? cardSqlText(kind) : null;

  const docs = docsOf(t);
  const status = docStatus(kind, docs, on);
  const label = docLabel(kind, docs);
  if (!card.file) {
    if (status === "missing") return kind === "license" ? "เช่ารถต้องแนบรูปใบขับขี่ของผู้เช่า" : `กรุณาแนบรูป${label}ของผู้เช่า`;
    if (status === "expired") return `ใบขับขี่ของผู้เช่าหมดอายุ ${thDate(docs.expires)} ก่อนวันรับรถ กรุณาแนบใบใหม่`;
    return null;
  }
  if (status === "ok" && !(await isOwner())) return `เปลี่ยนรูป${label}ได้เฉพาะเจ้าของกิจการ`;

  const expires = str(fd, "license_expires_on");
  if (kind === "license" && expires && expires < on.slice(0, 10)) return "ใบขับขี่ที่แนบหมดอายุก่อนวันรับรถ";
  const up = await uploadCard(supabase, card.file);
  if ("error" in up) return up.error;
  const row = cardValues(fd, kind, up.path);
  const { error } = "error" in row ? { error: row.error } : await supabase.from("tenants").update(row.values).eq("id", tenantId);
  if (error) {
    await removeCard(supabase, up.path);
    return typeof error === "string" ? error : `บันทึกรูป${label}ไม่สำเร็จ ลองใหม่อีกครั้ง`;
  }
  await removeCard(supabase, old);
  return null;
}

/** รูปบัตรในโหมดทดลอง: ภาพวาดที่เขียนชัดว่าเป็นตัวอย่าง ไม่ใช่หน้าตาบัตรจริง */
const demoCard = (kind: DocKind) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="404" viewBox="0 0 640 404"><rect width="640" height="404" rx="24" fill="#f6f5f1"/><circle cx="130" cy="180" r="62" fill="#ffd21f"/><rect x="230" y="128" width="320" height="26" rx="13" fill="#d8d5cc"/><rect x="230" y="178" width="240" height="26" rx="13" fill="#d8d5cc"/><rect x="230" y="228" width="280" height="26" rx="13" fill="#d8d5cc"/><text x="320" y="350" text-anchor="middle" font-family="sans-serif" font-size="32" font-weight="700" fill="#6b6b6b">รูปตัวอย่าง ไม่ใช่${kind === "license" ? "ใบขับขี่" : "บัตร"}จริง</text></svg>`,
  )}`;

/** ลิงก์ดูรูป หมดอายุใน 2 นาที */
export async function signCard(supabase: Db, path: string, kind: DocKind): Promise<string | null> {
  if (isDemo) return demoCard(kind);
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 120);
  return data?.signedUrl ?? null;
}

/**
 * รูปที่ฝังในหน้าสัญญา (data URL): พิมพ์ บันทึกเป็นรูป และเปิดหน้าทิ้งไว้ได้โดยลิงก์ไม่หมดอายุ
 * ใช้สิทธิ์ของคนที่ล็อกอิน: ไม่ใช่เจ้าของ = อ่านไฟล์ไม่ได้ = null
 */
export async function embedCard(supabase: Db, path: string, kind: DocKind): Promise<string | null> {
  if (isDemo) return demoCard(kind);
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  const type = /^image\/(jpeg|png|webp)$/.test(data.type) ? data.type : "image/jpeg";
  return `data:${type};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
}
